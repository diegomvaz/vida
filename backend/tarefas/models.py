from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.db import models

from nucleo.models import ModeloBase, Pessoa


class Tarefa(ModeloBase):
    class Prioridade(models.TextChoices):
        BAIXA = "baixa", "Baixa"
        NORMAL = "normal", "Normal"
        ALTA = "alta", "Alta"

    class Repeticao(models.TextChoices):
        NENHUMA = "nenhuma", "Não se repete"
        CALENDARIO = "calendario", "Em dias fixos"
        APOS_CONCLUSAO = "apos_conclusao", "Depois de feita"

    class Situacao(models.TextChoices):
        ATIVA = "ativa", "Ativa"
        PAUSADA = "pausada", "Pausada"
        CONCLUIDA = "concluida", "Concluída"
        CANCELADA = "cancelada", "Cancelada"

    titulo = models.CharField(max_length=200)
    # Texto livre: limpeza, roupa, manutencao e outras são as áreas iniciais.
    area = models.CharField(max_length=50, default="outras")
    # Com quem fazer, ou a quem a tarefa diz respeito.
    pessoas = models.ManyToManyField(Pessoa, blank=True, related_name="tarefas")
    detalhes = models.TextField(blank=True)
    # Coisas para marcar: [{"texto": "Leite", "feito": false}].
    itens = models.JSONField(default=list, blank=True)
    proximo_prazo = models.DateField(null=True, blank=True)
    prioridade = models.CharField(
        max_length=10, choices=Prioridade.choices, default=Prioridade.NORMAL
    )
    repeticao = models.CharField(
        max_length=20, choices=Repeticao.choices, default=Repeticao.NENHUMA
    )
    regra_repeticao = models.JSONField(default=dict, blank=True)
    situacao = models.CharField(max_length=10, choices=Situacao.choices, default=Situacao.ATIVA)
    # Referência genérica: outros módulos apontam para cá sem serem importados.
    origem_tipo = models.ForeignKey(ContentType, null=True, blank=True, on_delete=models.SET_NULL)
    origem_id = models.UUIDField(null=True, blank=True)
    origem = GenericForeignKey("origem_tipo", "origem_id")

    class Meta:
        ordering = [models.F("proximo_prazo").asc(nulls_last=True), "titulo"]
        indexes = [models.Index(fields=["situacao", "proximo_prazo"])]

    def __str__(self):
        return self.titulo


class Execucao(ModeloBase):
    class Resultado(models.TextChoices):
        FEITA = "feita", "Feita"
        PULADA = "pulada", "Pulada"

    tarefa = models.ForeignKey(Tarefa, on_delete=models.CASCADE, related_name="execucoes")
    data = models.DateField()
    resultado = models.CharField(max_length=10, choices=Resultado.choices)
    observacao = models.TextField(blank=True)
    profissional = models.ForeignKey(
        Pessoa, null=True, blank=True, on_delete=models.SET_NULL, related_name="servicos"
    )
    prazo_anterior = models.DateField(null=True, blank=True, editable=False)
    # Textos que estavam marcados na lista de uma tarefa recorrente, para poder desfazer.
    marcados = models.JSONField(default=list, blank=True, editable=False)

    class Meta:
        ordering = ["-data", "-criado_em"]
        verbose_name_plural = "execuções"
