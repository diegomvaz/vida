from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from nucleo.models import Local, ModeloBase, Pessoa

from .numeros import NumeroAmbiguo, ler_numero


def tipo_pelo_horario():
    hora = timezone.localtime().hour
    for limite, tipo in ((4, "outro"), (11, "cafe"), (15, "almoco"), (18, "lanche"), (23, "jantar")):
        if hora < limite:
            return tipo
    return "outro"


class Refeicao(ModeloBase):
    class Tipo(models.TextChoices):
        CAFE = "cafe", "Café da manhã"
        ALMOCO = "almoco", "Almoço"
        LANCHE = "lanche", "Lanche"
        JANTAR = "jantar", "Jantar"
        OUTRO = "outro", "Outro"

    data_hora = models.DateTimeField(default=timezone.now, db_index=True)
    tipo = models.CharField(max_length=10, choices=Tipo.choices, default=tipo_pelo_horario)
    descricao = models.TextField()
    calorias = models.PositiveIntegerField(
        null=True, blank=True, validators=[MaxValueValidator(20000)]
    )
    observacao = models.TextField(blank=True)
    favorita = models.BooleanField(default=False)

    class Meta:
        ordering = ["-data_hora"]

    def __str__(self):
        return self.descricao


class Peso(ModeloBase):
    """Um peso por dia."""

    data = models.DateField(default=timezone.localdate, unique=True)
    peso_kg = models.DecimalField(
        max_digits=5, decimal_places=2, validators=[MinValueValidator(20), MaxValueValidator(500)]
    )

    class Meta:
        ordering = ["-data"]

    def __str__(self):
        return f"{self.peso_kg.normalize():f} kg".replace(".", ",")


class Atividade(ModeloBase):
    """O acompanhamento é por dia: conta em quantos dias houve exercício."""

    data = models.DateField(default=timezone.localdate, db_index=True)
    modalidade = models.CharField(max_length=80)
    distancia_km = models.DecimalField(
        max_digits=7, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    esforco = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    observacao = models.TextField(blank=True)

    class Meta:
        ordering = ["-data", "-criado_em"]

    def __str__(self):
        return self.modalidade


class Serie(ModeloBase):
    atividade = models.ForeignKey(Atividade, on_delete=models.CASCADE, related_name="series")
    ordem = models.PositiveSmallIntegerField()
    exercicio = models.CharField(max_length=120)
    repeticoes = models.PositiveSmallIntegerField(null=True, blank=True)
    carga_kg = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )

    class Meta:
        ordering = ["ordem"]


class Profissional(ModeloBase):
    pessoa = models.OneToOneField(Pessoa, on_delete=models.CASCADE, related_name="profissional")
    especialidade = models.CharField(max_length=120, blank=True)
    registro = models.CharField(max_length=60, blank=True)
    local = models.ForeignKey(Local, null=True, blank=True, on_delete=models.SET_NULL)
    ativo = models.BooleanField(default=True)

    class Meta:
        ordering = ["pessoa__nome"]

    def __str__(self):
        return self.pessoa.nome


class Consulta(ModeloBase):
    class Situacao(models.TextChoices):
        AGENDADA = "agendada", "Agendada"
        REALIZADA = "realizada", "Realizada"
        CANCELADA = "cancelada", "Cancelada"
        FALTOU = "faltou", "Faltou"

    profissional = models.ForeignKey(Profissional, on_delete=models.PROTECT, related_name="consultas")
    data_hora = models.DateTimeField(db_index=True)
    local = models.ForeignKey(Local, null=True, blank=True, on_delete=models.SET_NULL)
    situacao = models.CharField(max_length=10, choices=Situacao.choices, default=Situacao.AGENDADA)
    motivo = models.CharField(max_length=300, blank=True)
    # Lista de {"texto": str, "respondida": bool}
    perguntas = models.JSONField(default=list, blank=True)
    anotacoes = models.TextField(blank=True)
    retorno_previsto = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["-data_hora"]

    def __str__(self):
        return f"Consulta com {self.profissional}"


class Exame(ModeloBase):
    class Situacao(models.TextChoices):
        PEDIDO = "pedido", "Pedido"
        AGENDADO = "agendado", "Agendado"
        REALIZADO = "realizado", "Realizado"
        COM_RESULTADO = "com_resultado", "Com resultado"

    nome = models.CharField(max_length=200)
    # Um exame pode ser avulso ou servir a várias consultas.
    consultas = models.ManyToManyField(Consulta, blank=True, related_name="exames")
    # Usada só quando não há consulta; havendo, vale a especialidade delas.
    especialidade = models.CharField(max_length=120, blank=True)
    situacao = models.CharField(max_length=15, choices=Situacao.choices, default=Situacao.PEDIDO)
    # Não está na especificação, mas a Agenda precisa saber para quando foi marcado.
    data_agendada = models.DateTimeField(null=True, blank=True)
    data_realizacao = models.DateField(null=True, blank=True)
    local = models.ForeignKey(Local, null=True, blank=True, on_delete=models.SET_NULL)
    observacao = models.TextField(blank=True)

    class Meta:
        ordering = [
            models.functions.Coalesce(
                "data_realizacao", models.functions.TruncDate("data_agendada")
            ).desc(nulls_first=True),
            "nome",
        ]

    def __str__(self):
        return self.nome

    def clean(self):
        if self.situacao in ("realizado", "com_resultado") and not self.data_realizacao:
            raise ValidationError({"data_realizacao": "Informe a data em que o exame foi feito."})
        if self.situacao == "agendado" and not self.data_agendada:
            raise ValidationError({"data_agendada": "Informe para quando o exame foi marcado."})


class AnexoExame(ModeloBase):
    """Pedido médico ou laudo, em foto ou PDF.

    O conteúdo fica no banco: assim entra no backup criptografado e não depende
    do disco do contêiner, que é apagado a cada publicação.
    """

    class Tipo(models.TextChoices):
        PEDIDO = "pedido", "Pedido"
        LAUDO = "laudo", "Laudo"

    exame = models.ForeignKey(Exame, on_delete=models.CASCADE, related_name="anexos")
    tipo = models.CharField(max_length=10, choices=Tipo.choices)
    nome = models.CharField(max_length=200)
    tipo_mime = models.CharField(max_length=50)
    tamanho = models.PositiveIntegerField()
    conteudo = models.BinaryField()

    class Meta:
        ordering = ["criado_em"]


class Resultado(ModeloBase):
    exame = models.ForeignKey(Exame, on_delete=models.CASCADE, related_name="resultados")
    ordem = models.PositiveSmallIntegerField()
    marcador = models.CharField(max_length=120)
    valor = models.CharField(max_length=120)
    valor_numero = models.DecimalField(
        max_digits=18, decimal_places=6, null=True, editable=False
    )
    unidade = models.CharField(max_length=40, blank=True)
    # Faixa impressa no laudo.
    referencia_min = models.DecimalField(max_digits=18, decimal_places=6, null=True, blank=True)
    referencia_max = models.DecimalField(max_digits=18, decimal_places=6, null=True, blank=True)
    referencia_texto = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["ordem"]

    def clean(self):
        try:
            ler_numero(self.valor)
        except NumeroAmbiguo as erro:
            raise ValidationError({"valor": str(erro)})
        minimo, maximo = self.referencia_min, self.referencia_max
        if minimo is not None and maximo is not None and minimo > maximo:
            raise ValidationError({"referencia_min": "O mínimo da faixa é maior que o máximo."})

    def save(self, *args, **kwargs):
        self.valor_numero = ler_numero(self.valor)
        super().save(*args, **kwargs)

    @property
    def dentro_da_faixa(self):
        """None quando não dá para comparar (valor em texto ou laudo sem faixa)."""
        minimo, maximo = self.referencia_min, self.referencia_max
        if self.valor_numero is None or (minimo is None and maximo is None):
            return None
        return (minimo is None or self.valor_numero >= minimo) and (
            maximo is None or self.valor_numero <= maximo
        )
