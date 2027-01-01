"""Imagens e títulos do YouTube e do Spotify guardados como link.

Quem busca é o servidor: abrir a recordação não avisa esses sites, só tocar avisa.
"""

import html
import json
import re
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from io import BytesIO
from urllib.parse import parse_qs, urlsplit

import requests
from django.http import HttpResponse
from PIL import Image
from rest_framework.response import Response
from rest_framework.views import APIView

from nucleo.arquivos import tipo_do_arquivo

from .obras import CABECALHOS, CAPAS_SPOTIFY, baixar_imagem

MINIATURAS = r"i\.ytimg\.com"
OEMBED = "https://www.youtube.com/oembed"
OEMBED_SPOTIFY = "https://open.spotify.com/oembed"


class SemMiniatura(Exception):
    pass


class SemTitulo(Exception):
    pass


def sem_faixas(conteudo):
    """A versão 4:3 de um vídeo largo traz faixas pretas em cima e embaixo; tira as duas."""
    try:
        with Image.open(BytesIO(conteudo)) as imagem:
            largura, altura = imagem.size
            faixa = (altura - largura * 9 // 16) // 2
            if faixa <= 0:
                return conteudo
            cinza = imagem.convert("L")
            # Uma folga na borda, onde a compressão mistura a faixa com a cena.
            for topo in (0, altura - faixa + 8):
                if cinza.crop((0, topo, largura, topo + faixa - 8)).getextrema()[1] > 40:
                    return conteudo
            saida = BytesIO()
            cena = imagem.convert("RGB").crop((0, faixa, largura, altura - faixa))
            cena.save(saida, "JPEG", quality=88)
            return saida.getvalue()
    except (OSError, ValueError, Image.DecompressionBombError):
        return conteudo


# Uma falha levanta erro, e não None, para não ficar guardada como resposta.
# A galeria pede todas a cada visita; são uns 30 MB no pior caso.
@lru_cache(maxsize=256)
def miniatura(video):
    # A grande não existe para todo vídeo; a outra, sim.
    for tamanho in ("maxresdefault", "hqdefault"):
        conteudo = baixar_imagem(f"https://i.ytimg.com/vi/{video}/{tamanho}.jpg", MINIATURAS)
        if conteudo:
            return sem_faixas(conteudo)
    raise SemMiniatura


@lru_cache(maxsize=512)
def titulo(video):
    endereco = f"https://www.youtube.com/watch?v={video}"
    try:
        resposta = requests.get(
            OEMBED, params={"url": endereco, "format": "json"}, headers=CABECALHOS, timeout=(3, 6)
        )
        resposta.raise_for_status()
        return str(resposta.json()["title"])[:200]
    except (requests.RequestException, ValueError, KeyError, TypeError):
        raise SemTitulo from None


class TituloVideo(APIView):
    def get(self, request, video):
        try:
            return Response({"titulo": titulo(video)})
        except SemTitulo:
            # É um agrado: vídeo privado ou apagado só fica sem o nome.
            return Response({"titulo": ""})


class MiniaturaVideo(APIView):
    def get(self, request, video):
        try:
            return HttpResponse(miniatura(video), content_type="image/jpeg")
        except SemMiniatura:
            return Response({"detail": "Miniatura indisponível."}, status=404)


@lru_cache(maxsize=512)
def do_spotify(tipo, ident):
    """Só o nome e a capa: artista, ano e gênero o Spotify não informa sem cadastro."""
    try:
        resposta = requests.get(
            OEMBED_SPOTIFY,
            params={"url": f"https://open.spotify.com/{tipo}/{ident}"},
            headers=CABECALHOS,
            timeout=(3, 6),
        )
        resposta.raise_for_status()
        dados = resposta.json()
        return str(dados["title"])[:200], str(dados.get("thumbnail_url") or "")
    except (requests.RequestException, ValueError, KeyError, TypeError):
        raise SemTitulo from None


def endereco_da_capa(tipo, ident):
    """O endereço informado é o de 300 px; o de 640 px muda só este trecho."""
    return do_spotify(tipo, ident)[1].replace("ab67616d00001e02", "ab67616d0000b273")


@lru_cache(maxsize=256)
def capa_spotify(tipo, ident):
    _, capa = do_spotify(tipo, ident)
    for url in dict.fromkeys((endereco_da_capa(tipo, ident), capa)):
        conteudo = baixar_imagem(url, CAPAS_SPOTIFY)
        if conteudo:
            return conteudo
    raise SemMiniatura


class TituloSpotify(APIView):
    def get(self, request, tipo, ident):
        try:
            return Response({"titulo": do_spotify(tipo, ident)[0]})
        except SemTitulo:
            return Response({"titulo": ""})


class CapaSpotify(APIView):
    def get(self, request, tipo, ident):
        try:
            conteudo = capa_spotify(tipo, ident)
        except (SemTitulo, SemMiniatura):
            return Response({"detail": "Capa indisponível."}, status=404)
        return HttpResponse(conteudo, content_type=tipo_do_arquivo(conteudo[:16]))


PAGINA_MAXIMA = 4 * 1024 * 1024
LINK = re.compile(r"https?://[^\s<>\"']+")


def _pagina(endereco):
    try:
        with requests.get(
            endereco,
            headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "pt-BR"},
            timeout=(3, 6),
            stream=True,
        ) as resposta:
            resposta.raise_for_status()
            return resposta.raw.read(PAGINA_MAXIMA, decode_content=True).decode("utf-8", "replace")
    except (requests.RequestException, OSError):
        return ""


def _meta(pagina, nome):
    achado = re.search(rf'<meta (?:property|name)="{re.escape(nome)}" content="([^"]*)"', pagina)
    return html.unescape(achado[1]).strip() if achado else ""


def _no_json(pagina, nome):
    """Um texto dos dados que o YouTube embute na página."""
    achado = re.search(rf'"{nome}":("(?:[^"\\]|\\.)*")', pagina)
    try:
        return json.loads(achado[1]).strip() if achado else ""
    except ValueError:
        return ""


def identificar(link):
    """(site, tipo, id) de um link do YouTube ou do Spotify; None para os outros."""
    try:
        url = urlsplit(link)
        site = re.sub(r"^(www|m|music)\.", "", url.hostname or "")
    except ValueError:
        return None
    partes = [p for p in url.path.split("/") if p]
    if site == "open.spotify.com":
        if partes and partes[0].startswith("intl-"):
            partes = partes[1:]
        if len(partes) > 1 and re.fullmatch(r"track|album|playlist|artist|episode|show", partes[0]):
            achado = ("spotify", partes[0], partes[1])
        else:
            return None
    elif site == "youtu.be" and partes:
        achado = ("youtube", "video", partes[0])
    elif site == "youtube.com" and partes and partes[0] == "watch":
        achado = ("youtube", "video", parse_qs(url.query).get("v", [""])[0])
    elif site == "youtube.com" and len(partes) > 1 and partes[0] in ("shorts", "live", "embed"):
        achado = ("youtube", "video", partes[1])
    else:
        return None
    return achado if re.fullmatch(r"[\w-]{6,40}", achado[2]) else None


@lru_cache(maxsize=256)
def _dados(site, tipo, ident):
    if site == "youtube":
        pagina = _pagina(f"https://www.youtube.com/watch?v={ident}")
        dados = {
            "titulo": _meta(pagina, "og:title") or titulo(ident),
            "canal": _no_json(pagina, "ownerChannelName"),
            "publicado_em": _no_json(pagina, "publishDate")[:10],
            "descricao": _no_json(pagina, "shortDescription")[:1500],
        }
    else:
        pagina = _pagina(f"https://open.spotify.com/{tipo}/{ident}")
        dados = {
            "titulo": _meta(pagina, "og:title") or do_spotify(tipo, ident)[0],
            "descricao": _meta(pagina, "og:description")[:1500],
            "lancado_em": _meta(pagina, "music:release_date"),
        }
    return {"site": site, "tipo": tipo, **{k: v for k, v in dados.items() if v}}


def sobre(link):
    """O que o site diz do vídeo ou da música. Os endereços são montados aqui: só vão aos dois sites."""
    achado = identificar(link)
    if not achado:
        return None
    try:
        return _dados(*achado)
    except SemTitulo:
        return None


def links_do_texto(texto, maximo=5):
    """Cada link do texto, na ordem, com o que se sabe dele."""
    links = list(dict.fromkeys(link.rstrip(".,;:!?)]}") for link in LINK.findall(texto)))[:maximo]
    if not links:
        return []
    with ThreadPoolExecutor(maximo) as executor:
        return list(zip(links, executor.map(sobre, links), strict=True))
