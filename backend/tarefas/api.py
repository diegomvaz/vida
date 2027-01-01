from datetime import timedelta

from django.db.models import Max, Q
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from nucleo.api_sistema import SerializadorArquivo
from nucleo.arquivos import por_dono
from nucleo.busca import rota_de

from . import repeticao, servicos
from .models import Execucao, Tarefa


class SerializadorExecucao(serializers.ModelSerializer):
    profissional_nome = serializers.CharField(source="profissional.nome", default=None, read_only=True)

    class Meta:
        model = Execucao
        exclude = ["prazo_anterior", "marcados"]
        read_only_fields = ["tarefa"]
        extra_kwargs = {"data": {"required": False}}


class ItemDaLista(serializers.Serializer):
    texto = serializers.CharField(max_length=200)
    feito = serializers.BooleanField(default=False)


class SerializadorTarefa(serializers.ModelSerializer):
    itens = serializers.JSONField(required=False)
    ultima_vez = serializers.DateField(read_only=True, default=None)
    origem = serializers.SerializerMethodField()
    arquivos = serializers.SerializerMethodField()

    class Meta:
        model = Tarefa
        exclude = ["origem_tipo", "origem_id"]

    def validate_itens(self, itens):
        # Validada à parte: em um PATCH, os campos que faltam em cada item passariam em branco.
        lista = ItemDaLista(data=itens, many=True, max_length=200)
        lista.is_valid(raise_exception=True)
        return lista.validated_data

    def get_arquivos(self, tarefa):
        return SerializadorArquivo(por_dono("tarefa", self.context)[tarefa.pk], many=True).data

    def get_origem(self, tarefa):
        origem = tarefa.origem if tarefa.origem_id else None
        return origem and {"titulo": str(origem), "rota": rota_de(origem)}

    def validate(self, dados):
        atual = self.instance

        def valor(campo, padrao=None):
            return dados.get(campo, getattr(atual, campo) if atual else padrao)

        tipo = valor("repeticao", "nenhuma")
        prazo = valor("proximo_prazo")
        regra_atual = atual.regra_repeticao if atual else {}
        try:
            regra = repeticao.normalizar(tipo, valor("regra_repeticao", {}))
        except repeticao.RegraInvalida as erro:
            raise serializers.ValidationError({"regra_repeticao": str(erro)})

        if tipo == "calendario":
            sem_ancora = {k: v for k, v in regra_atual.items() if k != "ancora"}
            inalterada = atual and atual.repeticao == tipo and sem_ancora == regra
            if inalterada and prazo and prazo == atual.proximo_prazo:
                regra["ancora"] = regra_atual["ancora"]
            else:
                regra["ancora"] = (prazo or timezone.localdate()).isoformat()
            if prazo is None:
                ontem = timezone.localdate() - timedelta(days=1)
                dados["proximo_prazo"] = repeticao.proxima_do_calendario(regra, ontem)
        dados["regra_repeticao"] = regra
        return dados

    def update(self, tarefa, dados):
        # Grava só o que veio: os detalhes e a lista se salvam sozinhos, às vezes ao mesmo tempo.
        pessoas = dados.pop("pessoas", None)
        for campo, valor in dados.items():
            setattr(tarefa, campo, valor)
        tarefa.save(update_fields=[*dados, "atualizado_em"])
        if pessoas is not None:
            tarefa.pessoas.set(pessoas)
        return tarefa


class DadosAdiamento(serializers.Serializer):
    data = serializers.DateField()


class GeraTarefa:
    """Ação `gerar-tarefa` para os ViewSets de outros módulos."""

    def dados_da_tarefa(self, objeto):
        """Devolve título e prazo, ou levanta OperacaoInvalida."""
        raise NotImplementedError

    @action(detail=True, methods=["post"], url_path="gerar-tarefa")
    def gerar_tarefa(self, request, pk=None):
        objeto = self.get_object()
        try:
            tarefa = servicos.gerar_da_origem(objeto, *self.dados_da_tarefa(objeto))
        except servicos.OperacaoInvalida as erro:
            raise serializers.ValidationError({"detail": str(erro)})
        return Response(SerializadorTarefa(tarefa).data, status=201)


def tarefas_com_ultima_vez():
    return Tarefa.objects.prefetch_related("origem", "pessoas").annotate(
        ultima_vez=Max("execucoes__data", filter=Q(execucoes__resultado="feita"))
    ).order_by(*Tarefa._meta.ordering)  # O Django descarta a ordem padrão ao agrupar.


class Tarefas(viewsets.ModelViewSet):
    serializer_class = SerializadorTarefa

    def get_queryset(self):
        consulta = tarefas_com_ultima_vez()
        origem = self.request.query_params.get("origem")
        if origem:
            consulta = consulta.filter(origem_id=origem)
        pessoa = self.request.query_params.get("pessoa")
        if pessoa:
            consulta = consulta.filter(pessoas=pessoa)
        situacao = self.request.query_params.get("situacao")
        return consulta.filter(situacao=situacao) if situacao else consulta

    def _responder(self):
        return Response(self.get_serializer(self.get_object()).data)

    def _executar(self, operacao, *args, **kwargs):
        try:
            operacao(self.get_object(), *args, **kwargs)
        except servicos.OperacaoInvalida as erro:
            raise serializers.ValidationError({"detail": str(erro)})
        return self._responder()

    @action(detail=True, methods=["get", "post"])
    def execucoes(self, request, pk=None):
        if request.method == "GET":
            historico = self.get_object().execucoes.select_related("profissional")
            return Response(SerializadorExecucao(historico, many=True).data)
        entrada = SerializadorExecucao(data=request.data)
        entrada.is_valid(raise_exception=True)
        return self._executar(servicos.registrar, **entrada.validated_data)

    @action(detail=True, methods=["post"])
    def desfazer(self, request, pk=None):
        return self._executar(servicos.desfazer)

    @action(detail=True, methods=["post"])
    def adiar(self, request, pk=None):
        entrada = DadosAdiamento(data=request.data)
        entrada.is_valid(raise_exception=True)
        return self._executar(servicos.adiar, **entrada.validated_data)
