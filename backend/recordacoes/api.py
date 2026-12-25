from rest_framework import serializers

from nucleo.api import ModuloViewSet, SerializadorBase

from .models import Recordacao


class SerializadorRecordacao(SerializadorBase):
    parte_de_titulo = serializers.CharField(source="parte_de.titulo", read_only=True, default=None)

    class Meta:
        model = Recordacao
        fields = "__all__"


class Recordacoes(ModuloViewSet):
    queryset = Recordacao.objects.select_related("parte_de").prefetch_related("locais", "pessoas")
    serializer_class = SerializadorRecordacao
    filtros = {"pessoa": "pessoas", "local": "locais", "parte_de": "parte_de"}
