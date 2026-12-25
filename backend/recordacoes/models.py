import calendar

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from nucleo.models import Local, ModeloBase, Pessoa

# Campos opcionais de cada tipo, guardados em `detalhes`.
DETALHES = {
    "show": ("artistas", "turne", "setor", "musicas"),
    "exposicao": ("artistas", "curadoria", "obras"),
    "evento": ("organizador", "categoria"),
    "viagem": ("motivo", "transporte", "hospedagem"),
}


class Precisao(models.TextChoices):
    DIA = "dia", "Dia"
    MES = "mes", "Mês"
    ANO = "ano", "Ano"


def primeiro_dia(data, precisao):
    if precisao == "ano":
        return data.replace(month=1, day=1)
    return data.replace(day=1) if precisao == "mes" else data


def ultimo_dia(data, precisao):
    if precisao == "ano":
        return data.replace(month=12, day=31)
    if precisao == "mes":
        return data.replace(day=calendar.monthrange(data.year, data.month)[1])
    return data


class Recordacao(ModeloBase):
    titulo = models.CharField(max_length=200)
    tipo = models.CharField(max_length=50, default="outro")
    # A data aproximada é guardada no primeiro dia do mês ou do ano.
    inicio = models.DateField(db_index=True)
    inicio_precisao = models.CharField(
        max_length=3, choices=Precisao.choices, default=Precisao.DIA
    )
    fim = models.DateField(null=True, blank=True)
    fim_precisao = models.CharField(max_length=3, choices=Precisao.choices, default=Precisao.DIA)
    locais = models.ManyToManyField(Local, blank=True, related_name="recordacoes")
    pessoas = models.ManyToManyField(Pessoa, blank=True, related_name="recordacoes")
    relato = models.TextField(blank=True)
    nota = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    detalhes = models.JSONField(default=dict, blank=True)
    parte_de = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="partes"
    )
    ocultar_no_painel = models.BooleanField(default=False)

    class Meta:
        ordering = ["-inicio", "-criado_em"]

    def __str__(self):
        return self.titulo

    def clean(self):
        if self.fim and ultimo_dia(self.fim, self.fim_precisao) < primeiro_dia(
            self.inicio, self.inicio_precisao
        ):
            raise ValidationError({"fim": "O fim não pode ser antes do início."})
        permitidos = DETALHES.get(self.tipo, ())
        if not isinstance(self.detalhes, dict) or any(
            campo not in permitidos or not isinstance(valor, str)
            for campo, valor in self.detalhes.items()
        ):
            raise ValidationError({"detalhes": "Há um detalhe que não pertence a este tipo."})
        acima = self.parte_de
        while acima is not None:
            if acima.pk == self.pk:
                raise ValidationError(
                    {"parte_de": "Uma recordação não pode fazer parte dela mesma."}
                )
            acima = acima.parte_de

    def save(self, *args, **kwargs):
        self.inicio = primeiro_dia(self.inicio, self.inicio_precisao)
        if self.fim:
            self.fim = primeiro_dia(self.fim, self.fim_precisao)
        super().save(*args, **kwargs)
