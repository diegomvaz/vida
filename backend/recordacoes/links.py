"""Imagens e títulos do YouTube e do Spotify guardados como link.

Quem busca é o servidor: abrir a recordação não avisa esses sites, só tocar avisa.
"""

from functools import lru_cache
from io import BytesIO

import requests
from django.http import HttpResponse
from PIL import Image
from rest_framework.response import Response
from rest_framework.views import APIView

from nucleo.arquivos import tipo_do_arquivo

from .obras import CABECALHOS, baixar_imagem

MINIATURAS = r"i\.ytimg\.com"
CAPAS_SPOTIFY = r"i\.scdn\.co|[\w-]+\.spotifycdn\.com"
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


@lru_cache(maxsize=256)
def capa_spotify(tipo, ident):
    _, capa = do_spotify(tipo, ident)
    # O endereço informado é o de 300 px; o de 640 px muda só este trecho.
    grande = capa.replace("ab67616d00001e02", "ab67616d0000b273")
    for url in dict.fromkeys((grande, capa)):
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
