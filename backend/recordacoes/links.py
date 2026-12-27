"""Miniaturas e títulos dos vídeos guardados como link.

Quem busca é o servidor: abrir a recordação não avisa o YouTube, só tocar o vídeo avisa.
"""

from functools import lru_cache

import requests
from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from .obras import CABECALHOS, baixar_imagem

MINIATURAS = "i.ytimg.com"
OEMBED = "https://www.youtube.com/oembed"


class SemMiniatura(Exception):
    pass


class SemTitulo(Exception):
    pass


# Uma falha levanta erro, e não None, para não ficar guardada como resposta.
@lru_cache(maxsize=64)
def miniatura(video):
    # A grande não existe para todo vídeo; a outra, sim.
    for tamanho in ("maxresdefault", "hqdefault"):
        conteudo = baixar_imagem(f"https://{MINIATURAS}/vi/{video}/{tamanho}.jpg", MINIATURAS)
        if conteudo:
            return conteudo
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
