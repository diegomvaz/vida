"""Miniaturas e títulos dos vídeos guardados como link.

Quem busca é o servidor: abrir a recordação não avisa o YouTube, só tocar o vídeo avisa.
"""

from functools import lru_cache
from io import BytesIO

import requests
from django.http import HttpResponse
from PIL import Image
from rest_framework.response import Response
from rest_framework.views import APIView

from .obras import CABECALHOS, baixar_imagem

MINIATURAS = "i.ytimg.com"
OEMBED = "https://www.youtube.com/oembed"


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
        conteudo = baixar_imagem(f"https://{MINIATURAS}/vi/{video}/{tamanho}.jpg", MINIATURAS)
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
