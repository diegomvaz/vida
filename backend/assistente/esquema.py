"""O formato em que a IA responde. Cada tipo espelha um formulário do app."""

from recordacoes.models import DETALHES

TEXTO = {"type": "string"}
LISTA = {"type": "array", "items": TEXTO}
INTEIROS = {"type": "array", "items": {"type": "integer"}}


def opcoes(*valores):
    return {"type": "string", "enum": list(valores)}


def ou_nada(tipo):
    return {"type": [tipo, "null"]}


def objeto(**campos):
    return {
        "type": "object",
        "properties": campos,
        "required": list(campos),
        "additionalProperties": False,
    }


TIPOS_DE_RECORDACAO = (
    "evento", "comemorativa", "show", "teatro", "viagem", "passeio", "encontro", "exposicao", "restaurante",
    "filme", "serie", "livro", "musica", "podcast", "compra", "moradia", "midia", "diario", "outro",
)
CAMPOS_DE_DETALHE = sorted({campo for campos in DETALHES.values() for campo in campos})
PRECISAO = opcoes("dia", "mes", "ano")

REGISTROS = {
    "tarefa": dict(
        titulo=TEXTO,
        detalhes=TEXTO,
        itens=LISTA,
        proximo_prazo=ou_nada("string"),
        prioridade=opcoes("baixa", "normal", "alta"),
        area=TEXTO,
        pessoas=LISTA,
        repeticao=objeto(
            modo=opcoes("nenhuma", "semanal", "mensal", "apos_conclusao"),
            intervalo={"type": "integer"},
            dias=INTEIROS,
            unidade=opcoes("dias", "semanas", "meses"),
        ),
    ),
    "refeicao": dict(
        descricao=TEXTO,
        refeicao=opcoes("cafe", "almoco", "lanche", "jantar", "outro"),
        data_hora=ou_nada("string"),
        calorias=ou_nada("integer"),
        observacao=TEXTO,
    ),
    "atividade": dict(
        modalidade=TEXTO,
        data=ou_nada("string"),
        distancia_km=ou_nada("number"),
        esforco=ou_nada("integer"),
        observacao=TEXTO,
        series={
            "type": "array",
            "items": objeto(
                exercicio=TEXTO, repeticoes=ou_nada("integer"), carga_kg=ou_nada("number")
            ),
        },
    ),
    "peso": dict(peso_kg=ou_nada("number"), data=ou_nada("string")),
    "recordacao": dict(
        titulo=TEXTO,
        grupo=opcoes(*TIPOS_DE_RECORDACAO),
        # Só ajuda a achar a capa certa; o formulário não tem este campo.
        musica=opcoes("", "faixa", "album"),
        inicio=ou_nada("string"),
        inicio_precisao=PRECISAO,
        fim=ou_nada("string"),
        fim_precisao=PRECISAO,
        pessoas=LISTA,
        locais=LISTA,
        relato=TEXTO,
        classificacao=opcoes("", "ruim", "medio", "bom"),
        links=LISTA,
        detalhes={
            "type": "array",
            "items": objeto(campo=opcoes(*CAMPOS_DE_DETALHE), valores=LISTA),
        },
    ),
    "estudo": dict(
        curso=TEXTO,
        duracao_min=ou_nada("integer"),
        data_hora=ou_nada("string"),
        observacao=TEXTO,
    ),
    # Quando não dá para montar nada; a mensagem explica.
    "nenhum": {},
}

ESQUEMA = objeto(
    mensagem=TEXTO,
    registro={
        "anyOf": [objeto(tipo=opcoes(tipo), **campos) for tipo, campos in REGISTROS.items()]
    },
    anexar=INTEIROS,
)
