import re
from decimal import Decimal


class NumeroAmbiguo(ValueError):
    pass


def ler_numero(texto):
    """Lê um número escrito à brasileira; devolve None se for um texto.

    “1.234” pode ser mil ou um vírgula dois. Num laudo o erro seria grave, então
    esse formato é recusado em vez de adivinhado.
    """
    texto = texto.strip().replace(" ", "")
    if re.fullmatch(r"-?\d{1,3}\.\d{3}", texto):
        raise NumeroAmbiguo(
            f"“{texto}” é ambíguo. Use vírgula para decimais (1,234) ou escreva sem ponto (1234)."
        )
    if re.fullmatch(r"-?\d{1,3}(\.\d{3})+(,\d+)?", texto):
        texto = texto.replace(".", "")
    texto = texto.replace(",", ".")
    return Decimal(texto) if re.fullmatch(r"-?\d{1,12}(\.\d{1,6})?", texto) else None
