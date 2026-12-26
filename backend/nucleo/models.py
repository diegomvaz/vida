import calendar
import uuid

from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class ModeloBase(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Usuario(ModeloBase, AbstractUser):
    pass


class TentativaEntrada(ModeloBase):
    """Falhas de login, usadas para limitar tentativas por endereço."""

    endereco = models.GenericIPAddressField(db_index=True)


class Pessoa(ModeloBase):
    class Vinculo(models.TextChoices):
        FAMILIA = "familia", "Família"
        RELACIONAMENTO = "relacionamento", "Relacionamento"
        AMIZADE = "amizade", "Amizade"
        TRABALHO = "trabalho", "Trabalho"
        PROFISSIONAL = "profissional", "Profissional"
        OUTRO = "outro", "Outro"

    nome = models.CharField(max_length=200)
    apelido = models.CharField(max_length=100, blank=True)
    # Quem é criado dentro de outro formulário informa só o nome.
    vinculo = models.CharField(max_length=20, choices=Vinculo.choices, default=Vinculo.OUTRO)
    aniversario_dia = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(31)]
    )
    aniversario_mes = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(12)]
    )
    aniversario_ano = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1900), MaxValueValidator(2200)]
    )
    telefone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    como_conheci = models.TextField(blank=True)
    observacoes = models.TextField(blank=True)
    ocultar_no_painel = models.BooleanField(default=False)

    class Meta:
        ordering = ["nome"]

    def __str__(self):
        return self.apelido or self.nome

    def clean(self):
        dia, mes, ano = self.aniversario_dia, self.aniversario_mes, self.aniversario_ano
        if (dia is None) != (mes is None) or (ano is not None and dia is None):
            raise ValidationError({"aniversario_dia": "Informe o dia e o mês do aniversário."})
        # Sem o ano, 29 de fevereiro é aceito.
        if dia is not None and dia > calendar.monthrange(ano or 2000, mes)[1]:
            raise ValidationError({"aniversario_dia": "Esse dia não existe no mês escolhido."})


class Local(ModeloBase):
    """Os campos de `telefone` a `instagram` costumam vir da busca pública."""

    nome = models.CharField(max_length=200)
    categoria = models.CharField(max_length=100, blank=True)
    endereco = models.CharField(max_length=300, blank=True)
    bairro = models.CharField(max_length=120, blank=True)
    cidade = models.CharField(max_length=120, blank=True)
    pais = models.CharField(max_length=120, blank=True)
    telefone = models.CharField(max_length=60, blank=True)
    site = models.URLField(max_length=500, blank=True)
    cardapio = models.URLField(max_length=500, blank=True)
    instagram = models.URLField(max_length=300, blank=True)
    horario = models.CharField(max_length=300, blank=True)
    cozinha = models.CharField(max_length=200, blank=True)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[MinValueValidator(-90), MaxValueValidator(90)],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[MinValueValidator(-180), MaxValueValidator(180)],
    )
    observacoes = models.TextField(blank=True)

    class Meta:
        ordering = ["nome"]
        verbose_name_plural = "locais"

    def __str__(self):
        return self.nome

    def clean(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValidationError({"latitude": "Informe a latitude e a longitude."})


class ConexaoGoogle(ModeloBase):
    """A autorização do Google Drive. Existe no máximo uma."""

    class Situacao(models.TextChoices):
        CONECTADO = "conectado", "Conectado"
        REVOGADO = "revogado", "Autorização vencida ou retirada"

    email = models.EmailField(blank=True)
    # Criptografado com uma chave derivada de SECRET_KEY.
    token = models.TextField()
    situacao = models.CharField(
        max_length=10, choices=Situacao.choices, default=Situacao.CONECTADO
    )


class PastaDrive(ModeloBase):
    caminho = models.CharField(max_length=300, unique=True)
    drive_id = models.CharField(max_length=200)


class Arquivo(ModeloBase):
    """Foto ou documento de qualquer módulo.

    O conteúdo fica no banco até o Drive confirmar o recebimento, então uma queda
    de conexão não perde nada. Sem Drive conectado, ele simplesmente continua aqui.
    """

    class Situacao(models.TextChoices):
        LOCAL = "local", "Guardado no app"
        NO_DRIVE = "no_drive", "No Google Drive"
        AUSENTE = "ausente", "Apagado no Google Drive"
        EXCLUINDO = "excluindo", "Sendo excluído"

    # O tipo é o nome registrado pelo módulo em `arquivos.registrar`.
    dono_tipo = models.CharField(max_length=40)
    dono_id = models.UUIDField()
    papel = models.CharField(max_length=20)
    nome = models.CharField(max_length=200)
    tipo_mime = models.CharField(max_length=50)
    tamanho = models.PositiveBigIntegerField()
    pasta = models.CharField(max_length=300)
    data_original = models.DateTimeField(null=True, blank=True)
    miniatura = models.BinaryField(null=True, blank=True)
    conteudo = models.BinaryField(null=True, blank=True)
    # Arquivos grandes esperam o Drive no disco, e não no banco.
    em_disco = models.BooleanField(default=False)
    drive_id = models.CharField(max_length=200, blank=True)
    situacao = models.CharField(max_length=10, choices=Situacao.choices, default=Situacao.LOCAL)
    tentativas = models.PositiveIntegerField(default=0)
    proxima_tentativa = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["criado_em"]
        indexes = [models.Index(fields=["dono_tipo", "dono_id"])]


class Envio(ModeloBase):
    """Arquivo grande que ainda está chegando, em partes. Pronto, vira um Arquivo com o mesmo id."""

    dono_tipo = models.CharField(max_length=40)
    dono_id = models.UUIDField()
    papel = models.CharField(max_length=20)
    nome = models.CharField(max_length=200)
    tamanho = models.PositiveBigIntegerField()


class ChaveBackup(ModeloBase):
    """Só a chave pública. A privada é mostrada uma vez e nunca é guardada."""

    publica = models.CharField(max_length=200)


class Backup(ModeloBase):
    class Situacao(models.TextChoices):
        PEDIDO = "pedido", "Na fila"
        CONCLUIDO = "concluido", "Concluído"
        FALHOU = "falhou", "Falhou"

    situacao = models.CharField(max_length=10, choices=Situacao.choices)
    nome = models.CharField(max_length=100, blank=True)
    tamanho = models.PositiveBigIntegerField(null=True, blank=True)
    erro = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-criado_em"]
