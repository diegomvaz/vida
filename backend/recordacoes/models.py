import calendar
import re

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator
from django.db import models

from nucleo.models import Local, ModeloBase, Pessoa

# Campos opcionais de cada tipo, guardados em `detalhes`. Todos servem de filtro.
DETALHES = {
    "show": ("artistas",),
    "teatro": ("elenco", "autoria", "genero"),
    "exposicao": ("artistas",),
    "filme": ("autoria", "elenco", "ano", "genero"),
    "serie": ("ano", "genero", "temporada"),
    "livro": ("autoria", "ano", "genero"),
    "restaurante": ("pedido", "ocasiao"),
    "compra": ("valor", "loja", "marca"),
    "comemorativa": ("comemoracao",),
    "musica": ("formato", "artistas", "ano", "genero"),
    "podcast": ("podcast", "convidados"),
    "diario": ("sentimento",),
}
# Guardados como lista de tags; os outros são um texto só.
TAGS = ("artistas", "autoria", "elenco", "genero", "pedido", "ocasiao", "convidados", "sentimento", "formato")
MAXIMO_DE_LINKS = 10
MAXIMO_DE_EMOJIS = 5
VALOR = re.compile(r"^\d{1,9}(\.\d{1,2})?$")


def detalhe_valido(campo, valor):
    if campo in TAGS:
        return (
            isinstance(valor, list)
            and len(valor) <= 40
            and all(isinstance(tag, str) and 0 < len(tag.strip()) <= 100 for tag in valor)
        )
    if not isinstance(valor, str) or len(valor) > 200:
        return False
    return campo != "valor" or bool(VALOR.match(valor))


def conferir_links(links):
    """Só http e https: um `javascript:` viraria código ao ser tocado."""
    if not isinstance(links, list) or len(links) > MAXIMO_DE_LINKS:
        raise ValidationError({"links": f"Guarde até {MAXIMO_DE_LINKS} links."})
    conferir = URLValidator(schemes=["http", "https"])
    for link in links:
        try:
            if not isinstance(link, str) or len(link) > 500:
                raise ValidationError("")
            conferir(link)
        except ValidationError:
            raise ValidationError({"links": "Um dos links não é um endereço válido."}) from None


def conferir_emojis(emojis):
    if (
        not isinstance(emojis, list)
        or len(emojis) > MAXIMO_DE_EMOJIS
        or not all(
            # Um emoji pode juntar vários símbolos, mas nunca tem letra, número ou espaço.
            isinstance(e, str) and 0 < len(e) <= 20 and all(ord(c) > 127 and not c.isalnum() and not c.isspace() for c in e)
            for e in emojis
        )
        or len(set(emojis)) != len(emojis)
    ):
        raise ValidationError({"emojis": f"Escolha até {MAXIMO_DE_EMOJIS} emojis diferentes."})


# Duram meses ou anos; não fazem sentido no destaque de cada um dos dias.
LONGOS = ("filme", "serie", "livro", "compra", "moradia")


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
    class FormatoCapa(models.TextChoices):
        INTEIRA = "inteira", "Inteira"
        CORTADA = "cortada", "Cortada"
        LARGA = "larga", "Larga"

    class Classificacao(models.TextChoices):
        RUIM = "ruim", "Ruim"
        MEDIO = "medio", "Médio"
        BOM = "bom", "Bom"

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
    # Texto e endereço da Wikipédia, separados do relato, que é da pessoa.
    resumo = models.TextField(blank=True)
    fonte = models.URLField(max_length=500, blank=True)
    detalhes = models.JSONField(default=dict, blank=True)
    # Vídeos, músicas e episódios de outros sites, na ordem escolhida.
    links = models.JSONField(default=list, blank=True)
    # A reação da pessoa, na ordem em que escolheu.
    emojis = models.JSONField(default=list, blank=True)
    # Em branco quando a pessoa prefere não classificar.
    classificacao = models.CharField(max_length=5, choices=Classificacao.choices, blank=True)
    # O arquivo escolhido como capa. Sem escolha, ou se ele for excluído, vale a primeira foto.
    capa = models.UUIDField(null=True, blank=True)
    # Na galeria, a imagem aparece inteira, cortada para preencher o quadro ou num quadro de duas colunas.
    capa_formato = models.CharField(max_length=10, choices=FormatoCapa.choices, default=FormatoCapa.INTEIRA)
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
            campo not in permitidos for campo in self.detalhes
        ):
            raise ValidationError({"detalhes": "Há um detalhe que não pertence a este tipo."})
        if not all(detalhe_valido(campo, valor) for campo, valor in self.detalhes.items()):
            raise ValidationError({"detalhes": "Um dos detalhes está em um formato inválido."})
        conferir_links(self.links)
        conferir_emojis(self.emojis)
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
