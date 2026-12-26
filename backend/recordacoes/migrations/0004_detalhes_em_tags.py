import re

from django.db import migrations

TAGS = ("artistas", "autoria", "genero", "pedido", "ocasiao")
FICAM = {
    "show": ("artistas",),
    "exposicao": ("artistas",),
    "filme": ("autoria", "ano", "genero"),
    "serie": ("ano", "genero", "temporada"),
    "livro": ("autoria", "ano", "genero"),
    "restaurante": ("pedido", "ocasiao"),
    "compra": ("valor", "loja", "marca"),
}
NOMES = {
    "autoria": "Criação",
    "organizador": "Organizador", "categoria": "Categoria", "turne": "Turnê", "setor": "Setor",
    "musicas": "Músicas marcantes", "motivo": "Motivo", "transporte": "Transporte",
    "hospedagem": "Hospedagem", "curadoria": "Curadoria", "obras": "Obras marcantes",
    "onde_assisti": "Onde assisti", "editora": "Editora", "imovel": "Tipo de imóvel",
    "por_que_mudei": "Por que me mudei", "valor": "Valor",
}  # fmt: skip


def converter(tipo, detalhes, relato):
    """Devolve (detalhes, relato). O que deixou de existir vai para o relato, sem se perder."""
    novos, sobras = {}, []
    for campo, valor in detalhes.items():
        if not valor:
            continue
        if campo in FICAM.get(tipo, ()):
            if campo in TAGS and isinstance(valor, str):
                valor = [t.strip()[:100] for t in valor.split(",") if t.strip()]
            elif campo == "valor" and not re.match(r"^\d{1,9}(\.\d{1,2})?$", valor):
                numero = re.sub(r"[^\d,]", "", valor).replace(",", ".")
                if not re.match(r"^\d{1,9}(\.\d{1,2})?$", numero):
                    sobras.append((campo, valor))
                    continue
                valor = numero
            novos[campo] = valor
        else:
            sobras.append((campo, valor))
    linhas = [f"{NOMES.get(c, c)}: {v if isinstance(v, str) else ', '.join(v)}" for c, v in sobras]
    return novos, "\n\n".join(filter(None, [relato, *linhas]))


def aplicar(apps, schema_editor):
    for r in apps.get_model("recordacoes", "Recordacao").objects.exclude(detalhes={}):
        r.detalhes, r.relato = converter(r.tipo, r.detalhes, r.relato)
        r.save(update_fields=["detalhes", "relato"])


class Migration(migrations.Migration):
    dependencies = [("recordacoes", "0003_resumo_e_fonte")]

    operations = [migrations.RunPython(aplicar, migrations.RunPython.noop)]
