from django.apps import AppConfig
from django.utils import timezone


def dia(momento):
    return f"{timezone.localtime(momento):%d/%m/%Y}"


def na_semana(registro):
    return f"/saude?dia={timezone.localtime(registro.data_hora):%Y-%m-%d}"


class SaudeConfig(AppConfig):
    name = "saude"

    def ready(self):
        from nucleo.busca import registrar

        from .models import Atividade, Consulta, Exame, Refeicao

        registrar(
            Refeicao,
            "Refeições",
            rota=na_semana,
            textos=lambda r: [r.get_tipo_display(), r.observacao],
            detalhe=lambda r: dia(r.data_hora),
        )
        registrar(
            Atividade,
            "Atividades físicas",
            rota=na_semana,
            textos=lambda a: [a.observacao],
            detalhe=lambda a: dia(a.data_hora),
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
            textos=lambda e: [e.observacao],
            detalhe=lambda e: e.get_situacao_display().lower(),
        )
