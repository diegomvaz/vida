"""Busca geral. Cada módulo registra suas fontes; o núcleo não os importa.

O volume é de uma pessoa só, então a comparação sem acentos é feita em Python e
funciona igual em qualquer banco.
"""

import unicodedata
from dataclasses import dataclass
from typing import Callable

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

MAXIMO_POR_FONTE = 20


@dataclass
class Fonte:
    modelo: type
    nome: str
    rota: Callable
    textos: Callable
    detalhe: Callable
    relacionados: tuple


FONTES: dict[type, Fonte] = {}


def registrar(modelo, nome, rota, textos, detalhe=lambda o: "", relacionados=()):
    FONTES[modelo] = Fonte(modelo, nome, rota, textos, detalhe, relacionados)


def rota_de(objeto):
    fonte = FONTES.get(type(objeto))
    return fonte.rota(objeto) if fonte else None


def sem_acento(texto):
    decomposto = unicodedata.normalize("NFD", texto)
    return "".join(c for c in decomposto if not unicodedata.combining(c)).casefold()


def buscar(termo):
    palavras = sem_acento(termo).split()
    grupos = []
    for fonte in FONTES.values():
        achados = []
        for objeto in fonte.modelo.objects.select_related(*fonte.relacionados):
            texto = sem_acento(" ".join([str(objeto), *map(str, filter(None, fonte.textos(objeto)))]))
            if all(p in texto for p in palavras):
                achados.append(
                    {
                        "id": objeto.pk,
                        "titulo": str(objeto),
                        "detalhe": fonte.detalhe(objeto),
                        "rota": fonte.rota(objeto),
                    }
                )
        if achados:
            grupos.append(
                {"nome": fonte.nome, "total": len(achados), "itens": achados[:MAXIMO_POR_FONTE]}
            )
    return grupos


class DadosBusca(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=100)


class Busca(APIView):
    def post(self, request):
        # POST para o termo, que pode ser de saúde, não ficar no log de acesso.
        entrada = DadosBusca(data=request.data)
        entrada.is_valid(raise_exception=True)
        return Response(buscar(entrada.validated_data["q"]))
