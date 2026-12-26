"""Envio em partes, para vídeos e outros arquivos grandes.

Cada parte é gravada na posição informada, então repetir uma que já tinha chegado
não estraga nada: é o que o aparelho faz quando a conexão cai no meio.
"""

import shutil

from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import arquivos
from .api_sistema import SerializadorArquivo, conferir_papel, conferir_tipo
from .models import Arquivo, Envio

# Espaço que sempre fica livre no servidor, para o banco e o sistema.
FOLGA = 1024**3
PARTE_MAXIMA = 32 * 1024 * 1024


class DadosEnvio(serializers.Serializer):
    dono_tipo = serializers.ChoiceField(choices=[])
    dono_id = serializers.UUIDField()
    papel = serializers.CharField(max_length=20)
    nome = serializers.CharField(max_length=500)
    tamanho = serializers.IntegerField(min_value=1, max_value=2**50)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["dono_tipo"].choices = list(arquivos.DONOS)

    def validate_nome(self, nome):
        return nome[-200:]

    def validate(self, dados):
        conferir_papel(dados["dono_tipo"], dados["papel"])
        pasta = arquivos.pasta_dos_envios()
        if shutil.disk_usage(pasta).free < dados["tamanho"] + FOLGA:
            raise serializers.ValidationError(
                {"tamanho": "Não há espaço no servidor para este arquivo agora."}
            )
        return dados


class DadosParte(serializers.Serializer):
    inicio = serializers.IntegerField(min_value=0)
    parte = serializers.FileField()

    def validate_parte(self, parte):
        if parte.size > PARTE_MAXIMA:
            raise serializers.ValidationError("Esta parte é grande demais.")
        return parte


class Envios(APIView):
    def post(self, request):
        entrada = DadosEnvio(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        get_object_or_404(arquivos.DONOS[dados["dono_tipo"]].modelo, pk=dados["dono_id"])
        envio = Envio.objects.create(**dados)
        arquivos.no_disco(envio.pk).touch()
        return Response({"id": envio.pk}, status=201)


class UmEnvio(APIView):
    parser_classes = [MultiPartParser]

    def put(self, request, pk):
        envio = get_object_or_404(Envio, pk=pk)
        entrada = DadosParte(data=request.data)
        entrada.is_valid(raise_exception=True)
        inicio, parte = entrada.validated_data["inicio"], entrada.validated_data["parte"]
        caminho = arquivos.no_disco(envio.pk)
        # Uma parte adiantada deixaria um buraco: o aparelho volta para onde parou.
        if inicio > caminho.stat().st_size:
            return Response({"recebido": caminho.stat().st_size})
        if inicio + parte.size > envio.tamanho:
            raise serializers.ValidationError({"parte": "O arquivo mudou durante o envio."})
        if inicio == 0:
            conferir_tipo(envio.dono_tipo, envio.papel, parte.read(arquivos.INICIO))
            parte.seek(0)
        with caminho.open("r+b") as destino:
            destino.seek(inicio)
            for bloco in parte.chunks():
                destino.write(bloco)
            destino.truncate()
        return Response({"recebido": inicio + parte.size})

    def delete(self, request, pk):
        envio = get_object_or_404(Envio, pk=pk)
        envio.delete()
        arquivos.apagar_do_disco(pk)
        return Response(status=204)


class ConcluirEnvio(APIView):
    parser_classes = [MultiPartParser]

    def post(self, request, pk):
        # A resposta anterior pode ter se perdido depois de tudo dar certo.
        pronto = Arquivo.objects.filter(pk=pk).first()
        if pronto is None:
            envio = get_object_or_404(Envio, pk=pk)
            if arquivos.no_disco(pk).stat().st_size != envio.tamanho:
                raise serializers.ValidationError("O arquivo não chegou inteiro. Envie de novo.")
            dono = get_object_or_404(arquivos.DONOS[envio.dono_tipo].modelo, pk=envio.dono_id)
            capa = request.data.get("capa")
            pronto = arquivos.concluir_envio(envio, dono, capa.read() if capa else None)
        return Response(SerializadorArquivo(pronto).data, status=201)
