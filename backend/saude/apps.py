from django.apps import AppConfig
from django.utils import timezone


def dia(momento):
    return f"{timezone.localtime(momento):%d/%m/%Y}"


def na_alimentacao(refeicao):
    return f"/saude/alimentacao?dia={timezone.localtime(refeicao.data_hora):%Y-%m-%d}"


class SaudeConfig(AppConfig):
    name = "saude"

    def ready(self):
        from nucleo import arquivos
        from nucleo.busca import registrar

        from .models import Atividade, Consulta, Exame, Peso, Refeicao

        arquivos.registrar(
            "exame",
            Exame,
            pasta="Saúde/Exames",
            papeis=("pedido", "laudo"),
            ano=lambda e: (e.data_realizacao or timezone.localdate()).year,
        )
        arquivos.registrar(
            "consulta",
            Consulta,
            pasta="Saúde/Consultas",
            papeis=("documento",),
            ano=lambda c: timezone.localtime(c.data_hora).year,
        )
        registrar(
            Refeicao,
            "Refeições",
            rota=na_alimentacao,
            textos=lambda r: [r.get_tipo_display(), r.observacao],
            detalhe=lambda r: dia(r.data_hora),
        )
        registrar(
            Atividade,
            "Atividades físicas",
            rota=lambda a: f"/saude/atividades?dia={a.data}",
            textos=lambda a: [a.observacao],
            detalhe=lambda a: f"{a.data:%d/%m/%Y}",
        )
        registrar(
            Peso,
            "Peso",
            rota=lambda p: f"/saude/alimentacao?dia={p.data}",
            textos=lambda p: ["peso"],
            detalhe=lambda p: f"{p.data:%d/%m/%Y}",
        )
        registrar(
            Consulta,
            "Consultas",
            rota=lambda c: f"/saude/consultas/{c.pk}",
            textos=lambda c: [
                c.profissional.especialidade,
                c.motivo,
                c.anotacoes,
                *(q["texto"] for q in c.perguntas),
            ],
            detalhe=lambda c: dia(c.data_hora),
            relacionados=("profissional__pessoa",),
        )
        registrar(
            Exame,
            "Exames",
            rota=lambda e: f"/saude/exames/{e.pk}",
            textos=lambda e: [e.especialidade, e.observacao],
            detalhe=lambda e: e.get_situacao_display().lower(),
        )
