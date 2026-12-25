"""Histórico médico em PDF, para levar a uma consulta. Não interpreta nada."""

from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

import reportlab
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .models import Consulta, Exame

FONTES = Path(reportlab.__file__).parent / "fonts"
pdfmetrics.registerFont(TTFont("Vera", FONTES / "Vera.ttf"))
pdfmetrics.registerFont(TTFont("VeraBd", FONTES / "VeraBd.ttf"))

TEXTO = ParagraphStyle("texto", fontName="Vera", fontSize=9, leading=13)
APOIO = ParagraphStyle("apoio", parent=TEXTO, textColor=colors.HexColor("#56645d"))
ITEM = ParagraphStyle("item", parent=TEXTO, fontName="VeraBd", spaceBefore=10, keepWithNext=True)
SECAO = ParagraphStyle("secao", parent=ITEM, fontSize=13, leading=18, spaceBefore=16)
TITULO = ParagraphStyle("titulo", parent=ITEM, fontSize=17, leading=23)


def p(texto, estilo=TEXTO):
    return Paragraph(escape(str(texto)).replace("\n", "<br/>"), estilo)


def numero(valor):
    return f"{valor.normalize():f}".replace(".", ",")


def faixa(r):
    minimo, maximo = r.referencia_min, r.referencia_max
    if minimo is not None and maximo is not None:
        texto = f"{numero(minimo)} a {numero(maximo)}"
    elif minimo is not None:
        texto = f"a partir de {numero(minimo)}"
    elif maximo is not None:
        texto = f"até {numero(maximo)}"
    else:
        texto = ""
    return " ".join(filter(None, [texto, r.referencia_texto]))


def tabela(resultados):
    linhas = [[p(t, APOIO) for t in ("Marcador", "Valor", "Faixa do laudo", "")]]
    for r in resultados:
        situacao = {True: "dentro", False: "fora", None: ""}[r.dentro_da_faixa]
        linhas.append([p(r.marcador), p(f"{r.valor} {r.unidade}"), p(faixa(r)), p(situacao)])
    t = Table(linhas, colWidths=[5.5 * cm, 4 * cm, 5 * cm, 2 * cm], repeatRows=1, hAlign="LEFT")
    t.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor("#d5ddd7")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (0, -1), 0),
            ]
        )
    )
    return t


def gerar_pdf(de, ate):
    blocos = [
        p("Histórico médico", TITULO),
        p(f"De {de:%d/%m/%Y} a {ate:%d/%m/%Y}. Gerado em {timezone.localdate():%d/%m/%Y}.", APOIO),
        p("Consultas", SECAO),
    ]
    consultas = Consulta.objects.filter(
        situacao="realizada", data_hora__date__range=(de, ate)
    ).select_related("profissional__pessoa", "local")
    for c in consultas:
        especialidade = c.profissional.especialidade
        quem = f"{c.profissional}, {especialidade}" if especialidade else c.profissional
        blocos.append(p(f"{timezone.localtime(c.data_hora):%d/%m/%Y}  {quem}", ITEM))
        if c.local:
            blocos.append(p(c.local, APOIO))
        blocos += [p(t) for t in (c.motivo, c.anotacoes) if t]
    if not consultas:
        blocos.append(p("Nenhuma consulta realizada no período.", APOIO))

    blocos.append(p("Exames", SECAO))
    exames = Exame.objects.filter(data_realizacao__range=(de, ate)).prefetch_related("resultados")
    for e in exames:
        blocos.append(p(f"{e.data_realizacao:%d/%m/%Y}  {e.nome}", ITEM))
        if e.observacao:
            blocos.append(p(e.observacao))
        if e.resultados.all():
            blocos += [Spacer(1, 4), tabela(e.resultados.all())]
    if not exames:
        blocos.append(p("Nenhum exame realizado no período.", APOIO))

    saida = BytesIO()
    margens = dict.fromkeys(("leftMargin", "rightMargin", "topMargin", "bottomMargin"), 2 * cm)
    SimpleDocTemplate(saida, pagesize=A4, title="Histórico médico", **margens).build(blocos)
    return saida.getvalue()
