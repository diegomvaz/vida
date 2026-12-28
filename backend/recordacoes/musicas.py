"""Álbuns e músicas no catálogo da Apple, com o texto da Wikipédia quando existe.

O pedido parte do servidor e leva só o que foi digitado ou o nome do que foi escolhido.
"""

import re
import unicodedata
from functools import lru_cache

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .obras import WIKIPEDIA, ServicoFora, _pedir

CATALOGO = "https://itunes.apple.com/search"
LIMITE = 8
PALAVRAS = {
    "album": r"[aá]lbum|disco|EP|trilha sonora|colet[aâ]nea",
    "faixa": r"can[cç][aã]o|m[uú]sica|single|samba|composi[cç][aã]o",
}


def _simples(texto):
    """Sem acento, maiúscula nem pontuação, para comparar nomes."""
    texto = unicodedata.normalize("NFD", texto)
    texto = "".join(c for c in texto if not unicodedata.combining(c)).lower()
    return " ".join(re.findall(r"\w+", texto))


def _sem_complemento(titulo):
    """“Matita Perê (Remastered) [Ao Vivo]” → “Matita Perê”."""
    return re.sub(r"\s*[(\[][^)\]]*[)\]]", "", titulo).strip() or titulo


def _artistas(nome):
    """Separa “Elis Regina & Tom Jobim”, mas não “Chitãozinho & Xororó” nem “Bob Marley & The Wailers”.

    O catálogo manda tudo num nome só; na dúvida, fica junto, e a pessoa ajusta.
    """
    partes = re.split(r" & |, ", nome)
    if all(" " in p and not re.match(r"(the|os?|as?|seus?|suas?|his|her) ", p, re.I) for p in partes):
        return partes
    return [nome] if nome else []


def _genero(nome):
    # As tags dos filmes são minúsculas; uma sigla, como MPB, fica como está.
    return nome.lower() if nome[1:].islower() else nome


def _resultado(r):
    album = r.get("wrapperType") == "collection"
    titulo = r.get("collectionName" if album else "trackName") or ""
    capa = r.get("artworkUrl100") or ""
    return {
        "especie": "album" if album else "faixa",
        "titulo": re.sub(r" - (Single|EP)$", "", titulo)[:200],
        "artista": (r.get("artistName") or "")[:100],
        "artistas": _artistas((r.get("artistName") or "")[:100]),
        "album": "" if album else (r.get("collectionName") or ""),
        "ano": (r.get("releaseDate") or "")[:4],
        "genero": _genero(r.get("primaryGenreName") or ""),
        "fonte": (r.get("collectionViewUrl" if album else "trackViewUrl") or "").split("?uo=")[0],
        "miniatura": capa,
        "imagem": capa.replace("100x100bb", "600x600bb"),
    }


@lru_cache(maxsize=200)
def procurar(texto):
    dados = _pedir(
        CATALOGO, term=texto, country="BR", lang="pt_br", limit=LIMITE, media="music", entity="album,song"
    )
    achados, vistos = [], set()
    for r in dados.get("results", []):
        item = _resultado(r)
        # A mesma música volta em cada coletânea em que saiu.
        chave = (item["especie"], _simples(item["titulo"]), _simples(item["artista"]))
        if item["titulo"] and chave not in vistos:
            vistos.add(chave)
            achados.append(item)
    # Primeiro o que tem o nome digitado e, entre esses, os álbuns.
    digitado = f" {_simples(texto)} "
    achados.sort(
        key=lambda i: (
            f" {_simples(_sem_complemento(i['titulo']))} " not in digitado,
            i["especie"] != "album",
        )
    )
    return achados[:LIMITE]


def _e_o_disco(pagina, titulo, artista, especie):
    if _simples(_sem_complemento(pagina["title"])) != _simples(_sem_complemento(titulo)):
        return False
    texto = f"{pagina.get('description') or ''} {pagina.get('extract', '')}"
    if not re.search(rf"\b({PALAVRAS[especie]})\b", texto[:300], re.I):
        return False
    # Regravações e discos de mesmo nome: o artigo precisa citar quem canta.
    nomes = [p for p in _simples(artista).split() if len(p) > 2]
    citados = _simples(texto).split()
    return not nomes or any(p in citados for p in nomes)


@lru_cache(maxsize=300)
def detalhes(titulo, artista, especie):
    """O começo do artigo da Wikipédia, se houver um deste disco ou música."""
    palavra = "álbum" if especie == "album" else "canção"
    paginas = _pedir(
        WIKIPEDIA,
        action="query",
        generator="search",
        gsrsearch=f"{_sem_complemento(titulo)} {artista} {palavra}",
        gsrlimit=6,
        prop="extracts|info|description",
        inprop="url",
        exintro=1,
        explaintext=1,
        exsentences=3,
        exlimit="max",
    )
    paginas = sorted(paginas.get("query", {}).get("pages", []), key=lambda p: p["index"])
    pagina = next((p for p in paginas if _e_o_disco(p, titulo, artista, especie)), None)
    if pagina is None:
        return {"resumo": "", "fonte": ""}
    return {
        "resumo": re.sub(r"\s+", " ", pagina.get("extract", "")).strip(),
        "fonte": pagina.get("canonicalurl", ""),
    }


class DadosMusica(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=150)


class Musicas(APIView):
    def post(self, request):
        entrada = DadosMusica(data=request.data)
        entrada.is_valid(raise_exception=True)
        try:
            return Response(procurar(" ".join(entrada.validated_data["q"].split())))
        except ServicoFora:
            return Response(
                {"detail": "O catálogo não respondeu. Preencha à mão ou tente de novo."}, status=503
            )


class DadosDisco(serializers.Serializer):
    titulo = serializers.CharField(max_length=200)
    artista = serializers.CharField(max_length=100, allow_blank=True)
    especie = serializers.ChoiceField(choices=list(PALAVRAS))


class DetalhesMusica(APIView):
    def post(self, request):
        entrada = DadosDisco(data=request.data)
        entrada.is_valid(raise_exception=True)
        try:
            return Response(detalhes(**entrada.validated_data))
        except ServicoFora:
            return Response({"detail": "A Wikipédia não respondeu agora."}, status=503)
