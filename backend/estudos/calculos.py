"""Progresso e média. Funções puras, sem banco."""

from decimal import Decimal


def progresso(topicos):
    """Percentual dominado, contando só tópicos sem subtópicos. None se não há tópicos."""
    pais = {t.topico_pai_id for t in topicos}
    folhas = [t for t in topicos if t.pk not in pais]
    if not folhas:
        return None
    pesos = [t.peso for t in folhas]
    if any(p is None for p in pesos) or sum(pesos) == 0:
        pesos = [1] * len(folhas)
    dominado = sum(p for t, p in zip(folhas, pesos) if t.situacao == "dominado")
    return round(float(dominado * 100 / sum(pesos)), 1)


def media_parcial(avaliacoes, escala=10):
    """Média ponderada na escala de 0 a 10. Sem peso informado, vale 1."""
    soma = total = Decimal(0)
    for a in avaliacoes:
        if a.nota is None or a.tipo == "simulado" or a.situacao == "cancelada":
            continue
        peso = Decimal(1) if a.peso is None else Decimal(a.peso)
        soma += Decimal(a.nota) / Decimal(a.nota_maxima) * escala * peso
        total += peso
    return round(float(soma / total), 2) if total else None
