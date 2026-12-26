from django.core.exceptions import ValidationError as ErroDjango
from django.db import models, transaction
from django.utils.dateparse import parse_date
from rest_framework import serializers, viewsets

from .arquivos import por_dono
from .models import Local, Pessoa


class SerializadorBase(serializers.ModelSerializer):
    """Aplica o `clean()` do modelo também na API."""

    def validate(self, dados):
        campos = {c.name for c in self.Meta.model._meta.concrete_fields}
        atuais = {}
        if self.instance is not None:
            atuais = {c: getattr(self.instance, c) for c in campos}
        candidato = self.Meta.model(
            **{**atuais, **{k: v for k, v in dados.items() if k in campos}}
        )
        try:
            candidato.clean()
        except ErroDjango as erro:
            raise serializers.ValidationError(serializers.as_serializer_error(erro))
        return dados


class SerializadorComItens(SerializadorBase):
    """Grava junto uma lista de filhos, como as séries de um treino.

    A lista enviada substitui a anterior, na ordem em que chegou.
    """

    itens = ""  # nome do campo, igual ao related_name

    def _gravar_itens(self, pai, itens):
        relacao = getattr(pai, self.itens)
        relacao.all().delete()
        for ordem, dados in enumerate(itens):
            relacao.create(ordem=ordem, **dados)

    @transaction.atomic
    def create(self, dados):
        itens = dados.pop(self.itens, [])
        pai = super().create(dados)
        self._gravar_itens(pai, itens)
        return pai

    @transaction.atomic
    def update(self, pai, dados):
        itens = dados.pop(self.itens, None)
        pai = super().update(pai, dados)
        if itens is not None:
            self._gravar_itens(pai, itens)
            # Descarta a lista antiga guardada pelo prefetch.
            getattr(pai, "_prefetched_objects_cache", {}).clear()
        return pai


class ModuloViewSet(viewsets.ModelViewSet):
    """CRUD com filtros por referência (`?curso=`) e por período (`?de=&ate=`)."""

    filtros: dict[str, str] = {}
    campo_data = ""

    def get_queryset(self):
        consulta = super().get_queryset()
        params = self.request.query_params
        for nome, campo in self.filtros.items():
            if params.get(nome):
                consulta = consulta.filter(**{campo: params[nome]})
        if self.campo_data:
            campo = self.campo_data
            if isinstance(consulta.model._meta.get_field(campo), models.DateTimeField):
                campo += "__date"
            for nome, operador in (("de", "gte"), ("ate", "lte")):
                if params.get(nome):
                    data = data_valida(params[nome])
                    consulta = consulta.filter(**{f"{campo}__{operador}": data})
        return consulta


def data_valida(texto):
    try:
        data = parse_date(texto or "")
    except ValueError:
        data = None
    if data is None:
        raise serializers.ValidationError({"detail": "Data inválida."})
    return data


class SerializadorPessoa(SerializadorBase):
    foto = serializers.SerializerMethodField()

    class Meta:
        model = Pessoa
        fields = "__all__"

    def get_foto(self, pessoa):
        fotos = por_dono("pessoa", self.context)[pessoa.pk]
        return fotos[-1].pk if fotos else None


class SerializadorLocal(SerializadorBase):
    class Meta:
        model = Local
        fields = "__all__"


class Pessoas(viewsets.ModelViewSet):
    queryset = Pessoa.objects.all()
    serializer_class = SerializadorPessoa


class Locais(viewsets.ModelViewSet):
    queryset = Local.objects.all()
    serializer_class = SerializadorLocal
