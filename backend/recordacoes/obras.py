"""Filmes, séries e livros na Wikipédia e no Wikidata.

O pedido parte do servidor e leva só o que foi digitado no campo de busca.
"""

import logging
import re
from functools import lru_cache
from urllib.parse import urlsplit

import requests
from django.http import HttpResponse
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from nucleo import arquivos

WIKIPEDIA = "https://pt.wikipedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
CABECALHOS = {"User-Agent": "vida-app/1.0 (uso pessoal)"}
IMAGENS = "upload.wikimedia.org"
IMAGEM_MAXIMA = 10 * 1024 * 1024
registro = logging.getLogger(__name__)

PALAVRA = {"filme": "filme", "serie": "série", "livro": "livro"}
GENERO_DA_OBRA = {
    "filme": r"filmes?|longa-metragem|curta-metragem|telefilme|document[aá]rio",
    "serie": r"s[eé]rie|miniss[eé]rie|telenovela|novela|seriado|sitcom|anime|webs[eé]rie|programa",
    "livro": r"livro|romance|obra|novela|conto|mang[aá]|colet[aâ]nea|antologia|poema|biografia|trilogia",
}
# “X é um ator…”, “personagem do filme…”: o assunto não é a obra.
OUTRO_ASSUNTO = re.compile(
    r"\b(personagem|ator|atriz|cineasta|diretora?|escritora?|autora?|m[uú]sico|cantora?|banda|"
    r"lista|artigo|jogos?|videojogos?|quilombo|franquia|s[eé]rie de (filmes|livros|jogos|videojogos))\b",
    re.I,
)


class ServicoFora(Exception):
    pass


def _pedir(url, **params):
    try:
        resposta = requests.get(
            url,
            params={**params, "format": "json", "formatversion": 2},
            headers=CABECALHOS,
            timeout=(3, 8),
        )
        resposta.raise_for_status()
        return resposta.json()
    except (requests.RequestException, ValueError):
        raise ServicoFora from None


def _valores(dados, propriedade):
    for afirmacao in dados.get("claims", {}).get(propriedade, []):
        valor = afirmacao["mainsnak"].get("datavalue", {}).get("value")
        if valor is not None and afirmacao.get("rank") != "deprecated":
            yield valor


def _ids(dados, propriedade, limite=3):
    return [v["id"] for v in _valores(dados, propriedade) if isinstance(v, dict) and "id" in v][:limite]


def _ano(dados, *propriedades):
    for propriedade in propriedades:
        anos = [int(v["time"][1:5]) for v in _valores(dados, propriedade) if v["time"][0] == "+"]
        if anos:
            return str(min(anos))
    return ""


def _e_do_tipo(pagina, tipo):
    """Pela descrição curta ou pela primeira frase: “Matrix é um filme…”."""
    palavras = GENERO_DA_OBRA[tipo]
    descricao = pagina.get("description") or ""
    if descricao:
        inicio = " ".join(descricao.split()[:4])
        if OUTRO_ASSUNTO.search(inicio):
            return False
        if re.search(rf"\b({palavras})\b", inicio, re.I):
            return True
        if any(re.search(rf"\b({p})\b", inicio, re.I) for t, p in GENERO_DA_OBRA.items() if t != tipo):
            return False
    frase = re.search(
        rf"\b(?:é|foi|são)\s+(?:uma?|o|a|os|as)\s+((?:[\w-]+\s+){{0,4}}?)({palavras})\b",
        pagina.get("extract", "")[:400],
        re.I,
    )
    return bool(frase) and not OUTRO_ASSUNTO.search(frase[1])


def _nomes(ids, so_portugues=()):
    if not ids:
        return {}
    entidades = _pedir(
        WIKIDATA,
        action="wbgetentities",
        ids="|".join(sorted(ids)[:50]),
        props="labels",
        languages="pt-br|pt|mul|en",
    )["entities"]
    nomes = {}
    for ident, entidade in entidades.items():
        rotulos = entidade.get("labels", {})
        rotulo = rotulos.get("pt-br") or rotulos.get("pt")
        # Nome de gente vale em qualquer língua; gênero em inglês só atrapalha.
        if rotulo is None and ident not in so_portugues:
            rotulo = rotulos.get("mul") or rotulos.get("en")
        if rotulo:
            nomes[ident] = rotulo["value"]
    return nomes


def _pistas(pagina):
    """Ano e autoria a partir de “filme de 2024 dirigido por Walter Salles”."""
    descricao = pagina.get("description") or ""
    ano = re.search(r"\b(1[5-9]|20)\d\d\b", descricao)
    quem = re.search(
        r"(?:dirigid[oa]|escrit[oa]|criad[oa]) (?:por|pel[oa]s?) ([^,(]+)|(?:romance|livro) (?:brasileiro )?"
        r"(?:de \d{4} )?(?:por|de) ([A-ZÀ-Ý][^,(]+)",
        descricao,
    )
    return {"ano": ano[0] if ano else "", "autoria": [(quem[1] or quem[2]).strip()] if quem else []}


@lru_cache(maxsize=200)
def procurar(texto, tipo):
    paginas = _pedir(
        WIKIPEDIA,
        action="query",
        generator="search",
        gsrsearch=f"{texto} {PALAVRA[tipo]}",
        gsrlimit=10,
        prop="pageimages|pageprops|extracts|info|description",
        inprop="url",
        piprop="thumbnail",
        pithumbsize=500,
        pilicense="any",
        exintro=1,
        explaintext=1,
        exsentences=3,
        exlimit="max",
    )
    paginas = paginas.get("query", {}).get("pages", [])
    paginas = [
        p
        for p in sorted(paginas, key=lambda p: p["index"])
        if "disambiguation" not in p.get("pageprops", {}) and _e_do_tipo(p, tipo)
    ]
    return [
        {
            # “Matrix (filme)” e “Dark (série)” são só para a Wikipédia não confundir.
            "titulo": re.sub(r"\s*\([^)]*\)$", "", p["title"]),
            "descricao": p.get("description") or "",
            **_pistas(p),
            "resumo": re.sub(r"\s+", " ", p.get("extract", "")).strip(),
            "fonte": p.get("canonicalurl", ""),
            "imagem": p.get("thumbnail", {}).get("source", "").split("?")[0],
            "item": p.get("pageprops", {}).get("wikibase_item", ""),
        }
        for p in paginas[:6]
    ]


def _sem_filme(genero):
    """“filme de drama” e “série de comédia” viram “drama” e “comédia”: tags que se repetem."""
    return re.sub(r"^(filme|série|cinema|romance) (de|sobre) ", "", genero, flags=re.I)


@lru_cache(maxsize=300)
def detalhes(item, tipo):
    """Ano, autoria e gênero da obra escolhida. O Wikidata limita pedidos seguidos."""
    dados = _pedir(WIKIDATA, action="wbgetentities", ids=item, props="claims")["entities"].get(item, {})
    # Direção no filme e autoria no livro; a série não guarda quem a criou.
    quem = {
        "filme": _ids(dados, "P57"),
        "serie": [],
        "livro": _ids(dados, "P50"),
    }[tipo]
    generos = _ids(dados, "P136")
    nomes = _nomes({*quem, *generos}, so_portugues=generos)
    return {
        "ano": _ano(dados, "P577", "P580", "P571"),
        "autoria": [nomes[i] for i in quem if i in nomes],
        "genero": [_sem_filme(nomes[i]) for i in generos if i in nomes],
    }


def imagem_permitida(url):
    """Só a Wikimedia: o servidor nunca busca um endereço qualquer vindo de fora."""
    partes = urlsplit(url)
    return partes.scheme == "https" and partes.netloc == IMAGENS


def baixar_imagem(url):
    """Devolve os bytes de uma foto da Wikimedia, ou None."""
    if not imagem_permitida(url):
        return None
    try:
        with requests.get(
            url, headers=CABECALHOS, timeout=(3, 10), stream=True, allow_redirects=False
        ) as resposta:
            if resposta.status_code != 200:
                return None
            conteudo = resposta.raw.read(IMAGEM_MAXIMA + 1, decode_content=True)
    except (requests.RequestException, OSError):
        return None
    tipo = arquivos.tipo_do_arquivo(conteudo[:16])
    if len(conteudo) > IMAGEM_MAXIMA or tipo is None or not tipo.startswith("image/"):
        return None
    return conteudo


def guardar_capa(recordacao, url):
    """A capa é um agrado: se falhar, a recordação fica salva do mesmo jeito."""
    conteudo = baixar_imagem(url)
    if conteudo is None:
        registro.info("Capa não encontrada para %s", recordacao.pk)
        return
    arquivos.guardar("recordacao", recordacao, "arquivo", "capa.jpg", conteudo)


class DadosObra(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=150)
    tipo = serializers.ChoiceField(choices=list(PALAVRA))


class Obras(APIView):
    def post(self, request):
        entrada = DadosObra(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        try:
            return Response(procurar(" ".join(dados["q"].split()), dados["tipo"]))
        except ServicoFora:
            return Response(
                {"detail": "A Wikipédia não respondeu. Preencha à mão ou tente de novo."}, status=503
            )


class DadosDetalhes(serializers.Serializer):
    item = serializers.RegexField(r"^Q\d{1,12}$")
    tipo = serializers.ChoiceField(choices=list(PALAVRA))


class DetalhesObra(APIView):
    def post(self, request):
        entrada = DadosDetalhes(data=request.data)
        entrada.is_valid(raise_exception=True)
        try:
            return Response(detalhes(**entrada.validated_data))
        except ServicoFora:
            return Response({"detail": "Os detalhes não puderam ser lidos agora."}, status=503)


class ImagemObra(APIView):
    """Mostra a capa nas sugestões sem o navegador falar direto com a Wikimedia."""

    def get(self, request):
        conteudo = baixar_imagem(request.query_params.get("url", ""))
        if conteudo is None:
            return Response({"detail": "Imagem indisponível."}, status=404)
        return HttpResponse(conteudo, content_type=arquivos.tipo_do_arquivo(conteudo[:16]))
