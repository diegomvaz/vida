from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from nucleo.api import ModuloViewSet, SerializadorBase, SerializadorComItens, data_valida
from nucleo.api_sistema import SerializadorArquivo
from nucleo.arquivos import por_dono
from tarefas.api import GeraTarefa
from tarefas.servicos import OperacaoInvalida

from .historico import gerar_pdf
from .models import (
    Atividade,
    Consulta,
    Exame,
    Peso,
    Profissional,
    Refeicao,
    Resultado,
    Serie,
    tipo_pelo_horario,
)

ANTECEDENCIA_RETORNO = timedelta(days=14)


class SerializadorRefeicao(SerializadorBase):
    class Meta:
        model = Refeicao
        fields = "__all__"


class SerializadorPeso(SerializadorBase):
    class Meta:
        model = Peso
        fields = "__all__"
        # A unicidade por dia é tratada abaixo, com substituição.
        extra_kwargs = {"data": {"validators": []}}

    def create(self, dados):
        """Informar o peso de novo no mesmo dia corrige o anterior."""
        data = dados.pop("data", None) or timezone.localdate()
        return Peso.objects.update_or_create(data=data, defaults=dados)[0]

    def update(self, peso, dados):
        data = dados.get("data", peso.data)
        if Peso.objects.filter(data=data).exclude(pk=peso.pk).exists():
            raise serializers.ValidationError({"data": "Já há um peso registrado nesse dia."})
        return super().update(peso, dados)


class SerializadorSerie(SerializadorBase):
    class Meta:
        model = Serie
        exclude = ["atividade", "ordem"]


class SerializadorAtividade(SerializadorComItens):
    itens = "series"
    series = SerializadorSerie(many=True, required=False)

    class Meta:
        model = Atividade
        fields = "__all__"


class SerializadorProfissional(SerializadorBase):
    nome = serializers.CharField(source="pessoa.nome", read_only=True)

    class Meta:
        model = Profissional
        fields = "__all__"


class SerializadorPergunta(serializers.Serializer):
    texto = serializers.CharField(max_length=500)
    respondida = serializers.BooleanField(default=False)


class SerializadorConsulta(SerializadorBase):
    perguntas = serializers.JSONField(required=False)
    profissional_nome = serializers.CharField(source="profissional.pessoa.nome", read_only=True)
    profissional_pessoa = serializers.UUIDField(source="profissional.pessoa_id", read_only=True)
    especialidade = serializers.CharField(source="profissional.especialidade", read_only=True)
    local_nome = serializers.CharField(source="local.nome", read_only=True, default=None)

    class Meta:
        model = Consulta
        fields = "__all__"

    def validate_perguntas(self, valor):
        lista = SerializadorPergunta(data=valor, many=True)
        lista.is_valid(raise_exception=True)
        return [dict(p) for p in lista.validated_data]

    def create(self, dados):
        if dados.get("local") is None:
            dados["local"] = dados["profissional"].local
        return super().create(dados)


class SerializadorResultado(SerializadorBase):
    dentro_da_faixa = serializers.BooleanField(read_only=True, allow_null=True)

    class Meta:
        model = Resultado
        exclude = ["exame", "ordem"]


class SerializadorExame(SerializadorComItens):
    itens = "resultados"
    resultados = SerializadorResultado(many=True, required=False)
    anexos = serializers.SerializerMethodField()
    # Todas em que o exame aparece: as das consultas ligadas ou, sem consulta, a própria.
    especialidades = serializers.SerializerMethodField()
    local_nome = serializers.CharField(source="local.nome", read_only=True, default=None)

    class Meta:
        model = Exame
        fields = "__all__"

    def get_anexos(self, exame):
        return SerializadorArquivo(por_dono("exame", self.context)[exame.pk], many=True).data

    def get_especialidades(self, exame):
        consultas = exame.consultas.all()
        if consultas:
            return sorted({c.profissional.especialidade for c in consultas})
        return [exame.especialidade] if exame.especialidade else []


class Refeicoes(ModuloViewSet):
    queryset = Refeicao.objects.all()
    serializer_class = SerializadorRefeicao
    campo_data = "data_hora"

    @action(detail=False)
    def favoritas(self, request):
        return Response(self.get_serializer(self.queryset.filter(favorita=True), many=True).data)

    @action(detail=True, methods=["post"])
    def repetir(self, request, pk=None):
        modelo = self.get_object()
        nova = Refeicao.objects.create(
            descricao=modelo.descricao, calorias=modelo.calorias, tipo=tipo_pelo_horario()
        )
        return Response(self.get_serializer(nova).data, status=201)

    @action(detail=False, url_path="por-dia")
    def por_dia(self, request):
        """Total de calorias de cada dia com refeição, mesmo em períodos longos."""
        dias = (
            self.get_queryset()
            .order_by()
            .annotate(data=TruncDate("data_hora"))
            .values("data")
            .annotate(
                refeicoes=Count("id"),
                # Antes do total, que passa a ocupar o nome `calorias`.
                sem_calorias=Count("id", filter=Q(calorias__isnull=True)),
                calorias=Sum("calorias"),
            )
            .order_by("data")
        )
        return Response(list(dias))


class Pesos(ModuloViewSet):
    queryset = Peso.objects.all()
    serializer_class = SerializadorPeso
    campo_data = "data"


class Atividades(ModuloViewSet):
    queryset = Atividade.objects.prefetch_related("series")
    serializer_class = SerializadorAtividade
    campo_data = "data"


class Profissionais(ModuloViewSet):
    queryset = Profissional.objects.select_related("pessoa")
    serializer_class = SerializadorProfissional


class Consultas(GeraTarefa, ModuloViewSet):
    queryset = Consulta.objects.select_related("profissional__pessoa", "local")
    serializer_class = SerializadorConsulta
    filtros = {"profissional": "profissional"}

    def dados_da_tarefa(self, consulta):
        if not consulta.retorno_previsto:
            raise OperacaoInvalida("Informe antes a data do retorno previsto.")
        return (
            f"Marcar retorno com {consulta.profissional}",
            consulta.retorno_previsto - ANTECEDENCIA_RETORNO,
        )


class Exames(GeraTarefa, ModuloViewSet):
    queryset = Exame.objects.select_related("local").prefetch_related(
        "resultados",
        "consultas__profissional",
    )
    serializer_class = SerializadorExame
    filtros = {"consulta": "consultas"}

    def dados_da_tarefa(self, exame):
        if exame.situacao != Exame.Situacao.PEDIDO:
            raise OperacaoInvalida("Só um exame pedido precisa ser agendado.")
        return f"Agendar exame: {exame.nome}", timezone.localdate()


class Marcadores(APIView):
    """Resultados numéricos por marcador e unidade. Unidades nunca se misturam."""

    def get(self, request):
        grupos = {}
        resultados = Resultado.objects.filter(
            valor_numero__isnull=False, exame__data_realizacao__isnull=False
        ).select_related("exame")
        for r in resultados.order_by("exame__data_realizacao", "exame__criado_em", "ordem"):
            chave = (r.marcador.strip().casefold(), r.unidade.strip())
            grupo = grupos.setdefault(chave, {"unidade": r.unidade.strip(), "pontos": []})
            grupo["marcador"] = r.marcador.strip()
            grupo["pontos"].append(
                {
                    "exame": r.exame_id,
                    "data": r.exame.data_realizacao,
                    "valor": float(r.valor_numero),
                    "minimo": None if r.referencia_min is None else float(r.referencia_min),
                    "maximo": None if r.referencia_max is None else float(r.referencia_max),
                    "dentro": r.dentro_da_faixa,
                }
            )
        return Response([grupos[c] for c in sorted(grupos)])


class Historico(APIView):
    def get(self, request):
        de = data_valida(request.query_params.get("de"))
        ate = data_valida(request.query_params.get("ate"))
        if de > ate:
            raise serializers.ValidationError({"detail": "O início é depois do fim."})
        resposta = HttpResponse(gerar_pdf(de, ate), content_type="application/pdf")
        resposta["Content-Disposition"] = f'attachment; filename="historico-{de}-a-{ate}.pdf"'
        return resposta
