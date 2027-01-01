import json

from django.conf import settings
from rest_framework import serializers
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from nucleo.arquivos import tipo_do_arquivo

from . import claude
from .formulario import CAMPOS, contexto, para_formulario, para_ia
from .obras import completar

ARQUIVOS = 10
# A API aceita até 32 MB por pedido, e o base64 aumenta um terço.
TAMANHO_TOTAL = 60 * 1024 * 1024
TAMANHO_DOCUMENTOS = 20 * 1024 * 1024


class Rascunho(serializers.Serializer):
    tipo = serializers.ChoiceField(choices=list(CAMPOS))
    dados = serializers.DictField()
    anexar = serializers.ListField(child=serializers.IntegerField(), default=list)


class EmJson(serializers.JSONField):
    """Dentro de um formulário com arquivos, o JSON chega como texto."""

    def to_internal_value(self, dados):
        if not isinstance(dados, str) or len(dados) > 100_000:
            self.fail("invalid")
        try:
            return json.loads(dados)
        except ValueError:
            self.fail("invalid")


class Pedido(serializers.Serializer):
    texto = serializers.CharField(required=False, allow_blank=True, default="", max_length=20_000)
    arquivos = serializers.ListField(
        child=serializers.FileField(max_length=500), required=False, default=list, max_length=ARQUIVOS
    )
    rascunho = EmJson(required=False, default=None)
    pedidos = EmJson(required=False, default=list)

    def validate_arquivos(self, arquivos):
        if sum(a.size for a in arquivos) > TAMANHO_TOTAL:
            raise serializers.ValidationError("Os arquivos somam mais de 60 MB. Envie menos de cada vez.")
        documentos = (a for a in arquivos if not (a.content_type or "").startswith("image/"))
        if sum(a.size for a in documentos) > TAMANHO_DOCUMENTOS:
            raise serializers.ValidationError("Os documentos somam mais de 20 MB, o máximo que a IA lê.")
        return arquivos

    def validate_rascunho(self, rascunho):
        if rascunho is None:
            return None
        entrada = Rascunho(data=rascunho)
        entrada.is_valid(raise_exception=True)
        return entrada.validated_data

    def validate_pedidos(self, pedidos):
        lista = serializers.ListField(child=serializers.CharField(max_length=2000), max_length=30)
        return lista.run_validation(pedidos)

    def validate(self, dados):
        if not dados["texto"].strip() and not dados["arquivos"]:
            raise serializers.ValidationError("Escreva algo ou envie um arquivo.")
        return dados


class Sugerir(APIView):
    """Lê o que a pessoa enviou e sugere um registro. Não salva nada."""

    parser_classes = [MultiPartParser]

    def post(self, request):
        if not settings.ASSISTENTE:
            return Response({"detail": "O preenchimento por IA está desligado."}, status=403)
        entrada = Pedido(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        arquivos = [(a.name, a.read()) for a in dados["arquivos"]]
        rascunho = dados["rascunho"]
        try:
            blocos = claude.montar_pedido(
                dados["texto"].strip(), arquivos, contexto(), rascunho and para_ia(rascunho), dados["pedidos"]
            )
            resposta = claude.perguntar(blocos)
        except claude.FalhaDaIA as erro:
            return Response({"detail": str(erro)}, status=503)
        sugestao = para_formulario(resposta, [bool(tipo_do_arquivo(c[:64])) for _, c in arquivos])
        if sugestao["tipo"] == "recordacao" and not self.mesma_obra(rascunho, sugestao["dados"]):
            sugestao["dados"] = completar(sugestao["dados"], resposta["registro"]["musica"])
        return Response(sugestao)

    @staticmethod
    def mesma_obra(rascunho, dados):
        """Em uma mudança sobre a mesma obra, vale o que já está no formulário."""
        if not rascunho or rascunho["tipo"] != "recordacao":
            return False
        return all(rascunho["dados"].get(campo) == dados[campo] for campo in ("titulo", "tipo"))
