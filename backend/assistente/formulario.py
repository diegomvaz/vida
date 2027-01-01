"""Traduz entre a resposta da IA e os campos dos formulários.

Os nomes de pessoas e locais são procurados aqui, e não pela IA: o cadastro não sai do servidor.
"""

import unicodedata
from datetime import date, datetime

from django.core.exceptions import ValidationError

from estudos.models import Curso
from nucleo.models import Local, Pessoa
from recordacoes.models import (
    DETALHES,
    MAXIMO_DE_LINKS,
    TAGS,
    Recordacao,
    conferir_links,
    detalhe_valido,
)
from tarefas.models import Tarefa

AREAS = ("limpeza", "roupa", "manutencao", "outras")


def contexto():
    usadas = Tarefa.objects.order_by("area").values_list("area", flat=True).distinct()

    def ja_usados(tipo, campo):
        detalhes = Recordacao.objects.filter(tipo=tipo).values_list("detalhes", flat=True)
        return sorted({v for d in detalhes for v in d.get(campo, [])})

    return {
        "sentimentos": ja_usados("diario", "sentimento"),
        "formatos": ja_usados("musica", "formato"),
        "areas": sorted({*AREAS, *usadas}),
        "cursos": list(Curso.objects.order_by("nome").values_list("nome", flat=True)),
    }


def simples(texto):
    sem_acento = unicodedata.normalize("NFD", texto or "")
    return " ".join("".join(c for c in sem_acento if not unicodedata.combining(c)).lower().split())


def achar(nome, cadastro, minimo=1):
    """O id de quem tem esse nome, ou `{"novo": nome}`, como os formulários esperam.

    Parte do nome também serve, se tiver ao menos `minimo` palavras e couber em um só.
    """
    procurado = simples(nome)
    iguais = [chave for chave, nomes in cadastro if procurado in map(simples, nomes)]
    if len(iguais) == 1:
        return iguais[0]
    palavras = set(procurado.split())
    if not iguais and len(palavras) >= minimo:
        parecidos = [chave for chave, nomes in cadastro if palavras <= set(simples(nomes[0]).split())]
        if len(parecidos) == 1:
            return parecidos[0]
    return {"novo": nome.strip()[:200]}


def _referencias(nomes, cadastro, minimo=1):
    achados = []
    for nome in nomes:
        if nome.strip() and (achado := achar(nome, cadastro, minimo)) not in achados:
            achados.append(achado)
    return achados


def _pessoas():
    return [
        (str(pk), [nome, *([apelido] if apelido else [])])
        for pk, nome, apelido in Pessoa.objects.values_list("pk", "nome", "apelido")
    ]


def _locais():
    return [(str(pk), [nome]) for pk, nome in Local.objects.values_list("pk", "nome")]


def _dia(texto):
    try:
        return date.fromisoformat((texto or "")[:10]).isoformat()
    except ValueError:
        return None


def _momento(texto):
    try:
        return datetime.fromisoformat(texto or "").strftime("%Y-%m-%dT%H:%M")
    except ValueError:
        return None


def _entre(valor, minimo, maximo):
    return valor if valor is not None and minimo <= valor <= maximo else None


def _sem_vazios(**campos):
    """Obrigatórios que a IA não soube ficam de fora, e vale o padrão do formulário."""
    return {nome: valor for nome, valor in campos.items() if valor is not None}


def _repeticao(r):
    intervalo = _entre(r["intervalo"], 1, 999) or 1
    if r["modo"] == "apos_conclusao":
        return "apos_conclusao", {"intervalo": intervalo, "unidade": r["unidade"]}
    semanal = r["modo"] == "semanal"
    faixa = (0, 6) if semanal else (1, 31)
    dias = sorted({d for d in r["dias"] if faixa[0] <= d <= faixa[1]})
    if r["modo"] == "nenhuma" or not dias:
        return "nenhuma", {}
    campo = "dias_semana" if semanal else "dias_mes"
    return "calendario", {"frequencia": r["modo"], "intervalo": intervalo, campo: dias}


def _tarefa(r):
    repeticao, regra = _repeticao(r["repeticao"])
    return {
        "titulo": r["titulo"][:200],
        "detalhes": r["detalhes"],
        "itens": [{"texto": i.strip()[:200], "feito": False} for i in r["itens"][:200] if i.strip()],
        "proximo_prazo": _dia(r["proximo_prazo"]),
        "prioridade": r["prioridade"],
        "area": r["area"].strip()[:50] or "outras",
        "pessoas": _referencias(r["pessoas"], _pessoas()),
        "repeticao": repeticao,
        "regra_repeticao": regra,
    }


def _refeicao(r):
    return {
        "descricao": r["descricao"],
        "tipo": r["refeicao"],
        "calorias": _entre(r["calorias"], 0, 20000),
        "observacao": r["observacao"],
        **_sem_vazios(data_hora=_momento(r["data_hora"])),
    }


def _atividade(r):
    return {
        "modalidade": r["modalidade"][:80],
        "distancia_km": _entre(r["distancia_km"], 0, 99999),
        "esforco": _entre(r["esforco"], 1, 5),
        "observacao": r["observacao"],
        "series": [
            {
                "exercicio": s["exercicio"].strip()[:120],
                "repeticoes": _entre(s["repeticoes"], 0, 9999),
                "carga_kg": _entre(s["carga_kg"], 0, 9999),
            }
            for s in r["series"]
            if s["exercicio"].strip()
        ],
        **_sem_vazios(data=_dia(r["data"])),
    }


def _peso(r):
    return {"peso_kg": _entre(r["peso_kg"], 20, 500), **_sem_vazios(data=_dia(r["data"]))}


def _detalhes(grupo, itens):
    detalhes = {}
    for item in itens:
        campo, valores = item["campo"], [v.strip() for v in item["valores"] if v.strip()]
        if campo not in DETALHES.get(grupo, ()) or not valores:
            continue
        valor = valores if campo in TAGS else ", ".join(valores)
        if detalhe_valido(campo, valor):
            detalhes[campo] = valor
    return detalhes


def _links(links):
    bons = []
    for link in links[:MAXIMO_DE_LINKS]:
        try:
            conferir_links([link])
            bons.append(link)
        except ValidationError:
            pass
    return bons


def _recordacao(r):
    return {
        "titulo": r["titulo"][:200],
        "tipo": r["grupo"],
        "inicio_precisao": r["inicio_precisao"],
        "fim": _dia(r["fim"]),
        "fim_precisao": r["fim_precisao"],
        "pessoas": _referencias(r["pessoas"], _pessoas()),
        # “Praia” sozinho não diz qual das praias cadastradas é.
        "locais": _referencias(r["locais"], _locais(), minimo=2),
        "relato": r["relato"],
        "classificacao": r["classificacao"],
        "links": _links(r["links"]),
        "detalhes": _detalhes(r["grupo"], r["detalhes"]),
        **_sem_vazios(inicio=_dia(r["inicio"])),
    }


def _estudo(r):
    cursos = [(str(pk), [nome]) for pk, nome in Curso.objects.values_list("pk", "nome")]
    curso = achar(r["curso"], cursos) if r["curso"].strip() else None
    return {
        "curso": curso if isinstance(curso, str) else None,
        "duracao_min": _entre(r["duracao_min"], 1, 1440),
        "observacao": r["observacao"],
        **_sem_vazios(data_hora=_momento(r["data_hora"])),
    }


LEITORES = {
    "tarefa": _tarefa,
    "refeicao": _refeicao,
    "atividade": _atividade,
    "peso": _peso,
    "recordacao": _recordacao,
    "estudo": _estudo,
}


def para_formulario(resposta, anexaveis):
    """`anexaveis` diz, para cada arquivo enviado, se o app consegue guardá-lo."""
    registro = resposta["registro"]
    tipo = registro["tipo"]
    leitor = LEITORES.get(tipo)
    anexar = [i for i, pode in enumerate(anexaveis) if pode and i + 1 in resposta["anexar"]]
    return {
        "tipo": tipo if leitor else None,
        "dados": leitor(registro) if leitor else {},
        "mensagem": resposta["mensagem"],
        "anexar": anexar if tipo in ("tarefa", "recordacao") else [],
    }


CAMPOS = {
    "tarefa": ("titulo", "detalhes", "itens", "proximo_prazo", "prioridade", "area", "pessoas", "repeticao", "regra_repeticao"),
    "refeicao": ("descricao", "tipo", "data_hora", "calorias", "observacao"),
    "atividade": ("modalidade", "data", "distancia_km", "esforco", "observacao", "series"),
    "peso": ("peso_kg", "data"),
    "recordacao": ("titulo", "tipo", "inicio", "inicio_precisao", "fim", "fim_precisao", "pessoas", "locais", "relato", "classificacao", "links", "detalhes"),
    "estudo": ("curso", "duracao_min", "data_hora", "observacao"),
}


def para_ia(rascunho):
    """O que está no formulário, com nomes no lugar dos ids."""
    tipo, dados = rascunho["tipo"], rascunho["dados"]
    campos = {nome: dados[nome] for nome in CAMPOS[tipo] if nome in dados}
    for campo, cadastro in (("pessoas", _pessoas), ("locais", _locais)):
        if campo in campos:
            nomes = {chave: nomes[0] for chave, nomes in cadastro()}
            campos[campo] = [
                r.get("novo", "") if isinstance(r, dict) else nomes.get(str(r), "")
                for r in campos[campo] or []
            ]
    if campos.get("curso"):
        cursos = {str(pk): nome for pk, nome in Curso.objects.values_list("pk", "nome")}
        campos["curso"] = cursos.get(str(campos["curso"]), "")
    return {"registro": tipo, "campos": campos, "anexar": [i + 1 for i in rascunho["anexar"]]}
