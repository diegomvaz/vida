from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from nucleo.models import Local, ModeloBase, Pessoa

POSITIVO = [MinValueValidator(0)]


def campo_nota():
    return models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True, validators=POSITIVO
    )


def exigir_mesmo_curso(objeto, campo):
    relacionado = getattr(objeto, campo)
    if relacionado is not None and relacionado.curso_id != objeto.curso_id:
        raise ValidationError({campo: "Este item é de outro curso."})


class Curso(ModeloBase):
    class Tipo(models.TextChoices):
        GRADUACAO = "graduacao", "Graduação"
        POS = "pos_graduacao", "Pós-graduação"
        CERTIFICACAO = "certificacao", "Certificação"
        LIVRE = "curso_livre", "Curso livre"

    class Situacao(models.TextChoices):
        PLANEJADO = "planejado", "Planejado"
        EM_ANDAMENTO = "em_andamento", "Em andamento"
        TRANCADO = "trancado", "Trancado"
        CONCLUIDO = "concluido", "Concluído"
        ABANDONADO = "abandonado", "Abandonado"

    nome = models.CharField(max_length=200)
    tipo = models.CharField(max_length=15, choices=Tipo.choices, default=Tipo.LIVRE)
    instituicao = models.CharField(max_length=200, blank=True)
    situacao = models.CharField(
        max_length=15, choices=Situacao.choices, default=Situacao.EM_ANDAMENTO
    )
    inicio = models.DateField(null=True, blank=True)
    fim_previsto = models.DateField(null=True, blank=True)
    fim = models.DateField(null=True, blank=True)
    meta_semanal_min = models.PositiveIntegerField(
        null=True, blank=True, validators=[MaxValueValidator(10080)]
    )
    link = models.URLField(max_length=500, blank=True)
    # Textos opcionais: matricula e carga_horaria, ou codigo_prova e versao_prova.
    detalhes = models.JSONField(default=dict, blank=True)
    observacoes = models.TextField(blank=True)

    class Meta:
        ordering = ["nome"]

    def __str__(self):
        return self.nome


class Disciplina(ModeloBase):
    class Situacao(models.TextChoices):
        PLANEJADA = "planejada", "Planejada"
        CURSANDO = "cursando", "Cursando"
        APROVADA = "aprovada", "Aprovada"
        REPROVADA = "reprovada", "Reprovada"
        TRANCADA = "trancada", "Trancada"
        DISPENSADA = "dispensada", "Dispensada"

    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="disciplinas")
    nome = models.CharField(max_length=200)
    periodo = models.CharField(max_length=20, blank=True)
    professor = models.ForeignKey(Pessoa, null=True, blank=True, on_delete=models.SET_NULL)
    carga_horaria = models.PositiveIntegerField(null=True, blank=True)
    creditos = models.PositiveIntegerField(null=True, blank=True)
    faltas = models.PositiveIntegerField(null=True, blank=True)
    limite_faltas = models.PositiveIntegerField(null=True, blank=True)
    media_minima = campo_nota()
    situacao = models.CharField(max_length=12, choices=Situacao.choices, default=Situacao.CURSANDO)
    nota_final = campo_nota()

    class Meta:
        ordering = ["-periodo", "nome"]

    def __str__(self):
        return self.nome


class Avaliacao(ModeloBase):
    class Tipo(models.TextChoices):
        PROVA = "prova", "Prova"
        TRABALHO = "trabalho", "Trabalho"
        SIMULADO = "simulado", "Simulado"
        CERTIFICACAO = "prova_certificacao", "Prova de certificação"

    class Situacao(models.TextChoices):
        PREVISTA = "prevista", "Prevista"
        REALIZADA = "realizada", "Realizada"
        CANCELADA = "cancelada", "Cancelada"

    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="avaliacoes")
    disciplina = models.ForeignKey(
        Disciplina, null=True, blank=True, on_delete=models.CASCADE, related_name="avaliacoes"
    )
    tipo = models.CharField(max_length=20, choices=Tipo.choices, default=Tipo.PROVA)
    titulo = models.CharField(max_length=200)
    data_hora = models.DateTimeField(db_index=True)
    local = models.ForeignKey(Local, null=True, blank=True, on_delete=models.SET_NULL)
    situacao = models.CharField(max_length=10, choices=Situacao.choices, default=Situacao.PREVISTA)
    nota = campo_nota()
    nota_maxima = models.DecimalField(
        max_digits=8, decimal_places=2, default=10, validators=[MinValueValidator(1)]
    )
    nota_minima = campo_nota()
    peso = campo_nota()

    class Meta:
        ordering = ["data_hora"]

    def __str__(self):
        return self.titulo

    def clean(self):
        exigir_mesmo_curso(self, "disciplina")
        if self.nota is not None and self.nota > self.nota_maxima:
            raise ValidationError({"nota": "A nota é maior que a nota máxima."})


class Topico(ModeloBase):
    class Situacao(models.TextChoices):
        NAO_INICIADO = "nao_iniciado", "Não iniciado"
        ESTUDANDO = "estudando", "Estudando"
        REVISAR = "revisar", "Revisar"
        DOMINADO = "dominado", "Dominado"

    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="topicos")
    disciplina = models.ForeignKey(
        Disciplina, null=True, blank=True, on_delete=models.CASCADE, related_name="topicos"
    )
    nome = models.CharField(max_length=200)
    ordem = models.PositiveIntegerField(default=0)
    topico_pai = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.CASCADE, related_name="subtopicos"
    )
    peso = campo_nota()
    situacao = models.CharField(
        max_length=12, choices=Situacao.choices, default=Situacao.NAO_INICIADO
    )

    class Meta:
        ordering = ["ordem", "criado_em"]

    def __str__(self):
        return self.nome

    def clean(self):
        exigir_mesmo_curso(self, "disciplina")
        exigir_mesmo_curso(self, "topico_pai")
        acima = self.topico_pai
        while acima is not None:
            if acima.pk == self.pk:
                raise ValidationError({"topico_pai": "Um tópico não pode ficar dentro dele mesmo."})
            acima = acima.topico_pai


class Material(ModeloBase):
    class Tipo(models.TextChoices):
        LIVRO = "livro", "Livro"
        VIDEOAULA = "videoaula", "Videoaula"
        APOSTILA = "apostila", "Apostila"
        SITE = "site", "Site"

    class Situacao(models.TextChoices):
        A_VER = "a_ver", "A ver"
        EM_USO = "em_uso", "Em uso"
        CONCLUIDO = "concluido", "Concluído"

    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="materiais")
    titulo = models.CharField(max_length=200)
    tipo = models.CharField(max_length=10, choices=Tipo.choices, default=Tipo.LIVRO)
    autor = models.CharField(max_length=200, blank=True)
    link = models.URLField(max_length=500, blank=True)
    situacao = models.CharField(max_length=10, choices=Situacao.choices, default=Situacao.A_VER)

    class Meta:
        ordering = ["titulo"]

    def __str__(self):
        return self.titulo


class Sessao(ModeloBase):
    data_hora = models.DateTimeField(default=timezone.now, db_index=True)
    duracao_min = models.PositiveIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(1440)]
    )
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="sessoes")
    disciplina = models.ForeignKey(Disciplina, null=True, blank=True, on_delete=models.SET_NULL)
    topicos = models.ManyToManyField(Topico, blank=True)
    material = models.ForeignKey(Material, null=True, blank=True, on_delete=models.SET_NULL)
    observacao = models.TextField(blank=True)

    class Meta:
        ordering = ["-data_hora"]

    def __str__(self):
        return f"Estudo de {self.curso}"

    def clean(self):
        exigir_mesmo_curso(self, "disciplina")
        exigir_mesmo_curso(self, "material")


class Certificado(ModeloBase):
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="certificados")
    data_emissao = models.DateField()
    validade = models.DateField(null=True, blank=True)
    codigo = models.CharField(max_length=200, blank=True)
    link = models.URLField(max_length=500, blank=True)

    class Meta:
        ordering = ["-data_emissao"]

    def __str__(self):
        return f"Certificado de {self.curso}"

    def clean(self):
        if self.validade and self.validade < self.data_emissao:
            raise ValidationError({"validade": "A validade é anterior à emissão."})
