from rest_framework import serializers

from nucleo.api import ModuloViewSet, SerializadorBase

from nucleo.api_sistema import SerializadorArquivo
from nucleo.arquivos import por_dono

from .models import Recordacao


class SerializadorRecordacao(SerializadorBase):
    arquivos = serializers.SerializerMethodField()
    parte_de_titulo = serializers.CharField(source="parte_de.titulo", read_only=True, default=None)

    class Meta:
        model = Recordacao
        fields = "__all__"

    def get_arquivos(self, recordacao):
        do_dono = por_dono("recordacao", self.context)[recordacao.pk]
        return SerializadorArquivo(do_dono, many=True).data


class Recordacoes(ModuloViewSet):
    queryset = Recordacao.objects.select_related("parte_de").prefetch_related("locais", "pessoas")
    serializer_class = SerializadorRecordacao
    filtros = {"pessoa": "pessoas", "local": "locais", "parte_de": "parte_de"}
