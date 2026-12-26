from rest_framework import serializers

from nucleo.api import ModuloViewSet, SerializadorBase

from nucleo.api_sistema import SerializadorArquivo
from nucleo.arquivos import por_dono

from .models import Recordacao
from .obras import guardar_capa, imagem_permitida


class SerializadorRecordacao(SerializadorBase):
    arquivos = serializers.SerializerMethodField()
    capa_url = serializers.CharField(write_only=True, required=False, allow_blank=True)
    parte_de_titulo = serializers.CharField(source="parte_de.titulo", read_only=True, default=None)

    class Meta:
        model = Recordacao
        fields = "__all__"

    def validate_capa_url(self, url):
        if url and not imagem_permitida(url):
            raise serializers.ValidationError("A capa precisa vir da Wikipédia.")
        return url

    def create(self, dados):
        capa = dados.pop("capa_url", "")
        recordacao = super().create(dados)
        if capa:
            guardar_capa(recordacao, capa)
        return recordacao

    def update(self, recordacao, dados):
        capa = dados.pop("capa_url", "")
        # Buscar de novo a mesma obra, para completar os detalhes, não repete a capa.
        if dados.get("fonte") == recordacao.fonte and any(
            a.nome == "capa.jpg" for a in por_dono("recordacao", self.context)[recordacao.pk]
        ):
            capa = ""
        recordacao = super().update(recordacao, dados)
        if capa:
            guardar_capa(recordacao, capa)
        return recordacao

    def get_arquivos(self, recordacao):
        do_dono = por_dono("recordacao", self.context)[recordacao.pk]
        return SerializadorArquivo(do_dono, many=True).data


class Recordacoes(ModuloViewSet):
    queryset = Recordacao.objects.select_related("parte_de").prefetch_related("locais", "pessoas")
    serializer_class = SerializadorRecordacao
    filtros = {"pessoa": "pessoas", "local": "locais", "parte_de": "parte_de"}
