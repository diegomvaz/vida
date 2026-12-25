"""Cálculo de prazos. Funções puras, sem banco.

Formatos de `regra_repeticao`:

calendario:
  {"frequencia": "semanal", "intervalo": 1, "dias_semana": [5], "ancora": "2027-01-02"}
  {"frequencia": "mensal", "intervalo": 1, "dias_mes": [31], "ancora": "2027-01-31"}
apos_conclusao:
  {"intervalo": 90, "unidade": "dias"}   (dias, semanas ou meses)

`dias_semana` vai de 0 (segunda) a 6 (domingo). `ancora` define de qual semana
ou mês se conta quando o intervalo é maior que 1.
"""

import calendar
from datetime import date, timedelta


class RegraInvalida(ValueError):
    pass


def _inteiro(valor, minimo, maximo, mensagem):
    if type(valor) is not int or not minimo <= valor <= maximo:
        raise RegraInvalida(mensagem)
    return valor


def _dias(valor, minimo, maximo, mensagem):
    if not isinstance(valor, list) or not valor:
        raise RegraInvalida(mensagem)
    return sorted({_inteiro(d, minimo, maximo, mensagem) for d in valor})


def normalizar(tipo, regra):
    """Valida a regra e devolve só os campos conhecidos (sem a âncora)."""
    if tipo == "nenhuma":
        return {}
    if not isinstance(regra, dict):
        raise RegraInvalida("Informe a regra de repetição.")
    intervalo = _inteiro(regra.get("intervalo", 1), 1, 999, "O intervalo deve ir de 1 a 999.")
    if tipo == "apos_conclusao":
        if regra.get("unidade") not in ("dias", "semanas", "meses"):
            raise RegraInvalida("A unidade deve ser dias, semanas ou meses.")
        return {"intervalo": intervalo, "unidade": regra["unidade"]}
    if regra.get("frequencia") == "semanal":
        dias = _dias(regra.get("dias_semana"), 0, 6, "Escolha ao menos um dia da semana.")
        return {"frequencia": "semanal", "intervalo": intervalo, "dias_semana": dias}
    if regra.get("frequencia") == "mensal":
        dias = _dias(regra.get("dias_mes"), 1, 31, "Escolha ao menos um dia do mês, de 1 a 31.")
        return {"frequencia": "mensal", "intervalo": intervalo, "dias_mes": dias}
    raise RegraInvalida("A frequência deve ser semanal ou mensal.")


def dia_do_mes(ano, mes, dia):
    """Se o mês não tem o dia, vale o último dia do mês."""
    return date(ano, mes, min(dia, calendar.monthrange(ano, mes)[1]))


def somar_meses(data, meses):
    total = data.year * 12 + data.month - 1 + meses
    return dia_do_mes(total // 12, total % 12 + 1, data.day)


def proxima_do_calendario(regra, depois_de):
    """Primeira data da regra estritamente posterior a `depois_de`."""
    intervalo = regra["intervalo"]
    ancora = date.fromisoformat(regra["ancora"])

    if regra["frequencia"] == "semanal":
        segunda_ancora = ancora - timedelta(days=ancora.weekday())
        segunda = depois_de - timedelta(days=depois_de.weekday())
        # Recua até uma semana válida e avança de intervalo em intervalo.
        segunda -= timedelta(weeks=((segunda - segunda_ancora).days // 7) % intervalo)
        while True:
            for dia in regra["dias_semana"]:
                candidata = segunda + timedelta(days=dia)
                if candidata > depois_de:
                    return candidata
            segunda += timedelta(weeks=intervalo)

    mes_ancora = ancora.year * 12 + ancora.month - 1
    mes = depois_de.year * 12 + depois_de.month - 1
    mes -= (mes - mes_ancora) % intervalo
    while True:
        for dia in regra["dias_mes"]:
            candidata = dia_do_mes(mes // 12, mes % 12 + 1, dia)
            if candidata > depois_de:
                return candidata
        mes += intervalo


def proximo_prazo(tipo, regra, prazo_atual, feita_em):
    if tipo == "calendario":
        return proxima_do_calendario(regra, max(prazo_atual or feita_em, feita_em))
    if tipo == "apos_conclusao":
        if regra["unidade"] == "meses":
            return somar_meses(feita_em, regra["intervalo"])
        dias = regra["intervalo"] * (7 if regra["unidade"] == "semanas" else 1)
        return feita_em + timedelta(days=dias)
    return prazo_atual
