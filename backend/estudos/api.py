from datetime import timedelta

from django.db.models import Sum
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from nucleo.api import ModuloViewSet, SerializadorBase
from nucleo.api_sistema import SerializadorArquivo
from nucleo.arquivos import por_dono
from tarefas.api import GeraTarefa, SerializadorTarefa
from tarefas.servicos import OperacaoInvalida, gerar_da_origem

from .calculos import media_parcial, progresso
from .models import Avaliacao, Certificado, Curso, Disciplina, Material, Sessao, Topico

ANTECEDENCIA_RENOVACAO = timedelta(days=90)


class SerializadorComAnexos(SerializadorBase):
    arquivos = serializers.SerializerMethodField()

    def get_arquivos(self, objeto):
        # O tipo do dono, registrado no `apps.py`, é o nome do modelo.
        do_dono = por_dono(objeto._meta.model_name, self.context)[objeto.pk]
        return SerializadorArquivo(do_dono, many=True).data


class SerializadorCurso(SerializadorBase):
    progresso = serializers.SerializerMethodField()
    minutos_semana = serializers.SerializerMethodField()
    detalhes = serializers.DictField(
        child=serializers.CharField(max_length=200, allow_blank=True), required=False
    )

    class Meta:
        model = Curso
        fields = "__all__"

    def get_progresso(self, curso):
        return progresso(list(curso.topicos.all()))

    def get_minutos_semana(self, curso):
        hoje = timezone.localdate()
        segunda = hoje - timedelta(days=hoje.weekday())
        semana = curso.sessoes.filter(data_hora__date__gte=segunda, data_hora__date__lte=hoje)
        return semana.aggregate(total=Sum("duracao_min"))["total"] or 0


class SerializadorDisciplina(SerializadorComAnexos):
    media_parcial = serializers.SerializerMethodField()
    professor_nome = serializers.CharField(source="professor.nome", read_only=True, default=None)

    class Meta:
        model = Disciplina
        fields = "__all__"

    def get_media_parcial(self, disciplina):
        return media_parcial(disciplina.avaliacoes.all())


class SerializadorAvaliacao(SerializadorComAnexos):
    curso_nome = serializers.CharField(source="curso.nome", read_only=True)
    disciplina_nome = serializers.CharField(source="disciplina.nome", read_only=True, default=None)
    local_nome = serializers.CharField(source="local.nome", read_only=True, default=None)

    class Meta:
        model = Avaliacao
        fields = "__all__"


class SerializadorTopico(SerializadorComAnexos):
    class Meta:
        model = Topico
        fields = "__all__"


class SerializadorMaterial(SerializadorComAnexos):
    class Meta:
        model = Material
        fields = "__all__"


class SerializadorSessao(SerializadorBase):
    curso_nome = serializers.CharField(source="curso.nome", read_only=True)

    class Meta:
        model = Sessao
        fields = "__all__"

    def validate(self, dados):
        dados = super().validate(dados)
        curso = dados.get("curso") or self.instance.curso
        topicos = dados.get("topicos")
        if topicos is None:
            topicos = self.instance.topicos.all() if self.instance else []
        if any(t.curso_id != curso.pk for t in topicos):
            raise serializers.ValidationError({"topicos": "Há um tópico de outro curso."})
        return dados


class SerializadorCertificado(SerializadorComAnexos):
    class Meta:
        model = Certificado
        fields = "__all__"


class Cursos(ModuloViewSet):
    queryset = Curso.objects.prefetch_related("topicos")
    serializer_class = SerializadorCurso


class Disciplinas(ModuloViewSet):
    queryset = Disciplina.objects.select_related("professor").prefetch_related("avaliacoes")
    serializer_class = SerializadorDisciplina
    filtros = {"curso": "curso"}


class DadosPreparacao(serializers.Serializer):
    titulo = serializers.CharField(max_length=200)
    prazo = serializers.DateField(required=False, allow_null=True)


class Avaliacoes(ModuloViewSet):
    queryset = Avaliacao.objects.select_related("curso", "disciplina", "local")
    serializer_class = SerializadorAvaliacao
    filtros = {"curso": "curso"}
    campo_data = "data_hora"

    @action(detail=True, methods=["post"], url_path="gerar-tarefa")
    def gerar_tarefa(self, request, pk=None):
        """Uma avaliação pode ter várias tarefas de preparação."""
        avaliacao = self.get_object()
        entrada = DadosPreparacao(data=request.data)
        entrada.is_valid(raise_exception=True)
        prazo = entrada.validated_data.get("prazo") or timezone.localdate(avaliacao.data_hora)
        tarefa = gerar_da_origem(avaliacao, entrada.validated_data["titulo"], prazo, repetir=True)
        return Response(SerializadorTarefa(tarefa).data, status=201)


class Topicos(ModuloViewSet):
    queryset = Topico.objects.all()
    serializer_class = SerializadorTopico
    filtros = {"curso": "curso"}


class Materiais(ModuloViewSet):
    queryset = Material.objects.all()
    serializer_class = SerializadorMaterial
    filtros = {"curso": "curso"}


class Sessoes(ModuloViewSet):
    queryset = Sessao.objects.select_related("curso").prefetch_related("topicos")
    serializer_class = SerializadorSessao
    filtros = {"curso": "curso"}
    campo_data = "data_hora"


class Certificados(GeraTarefa, ModuloViewSet):
    queryset = Certificado.objects.select_related("curso")
    serializer_class = SerializadorCertificado
    filtros = {"curso": "curso"}

    def dados_da_tarefa(self, certificado):
        if not certificado.validade:
            raise OperacaoInvalida("Este certificado não tem validade.")
        return (
            f"Renovar certificado: {certificado.curso}",
            certificado.validade - ANTECEDENCIA_RENOVACAO,
        )
