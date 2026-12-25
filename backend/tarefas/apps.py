from django.apps import AppConfig


class TarefasConfig(AppConfig):
    name = "tarefas"

    def ready(self):
        from nucleo.busca import registrar

        from .models import Tarefa

        registrar(
            Tarefa,
            "Tarefas",
            rota=lambda t: f"/tarefas/{t.pk}",
            textos=lambda t: [t.area, t.comodo, t.detalhes],
            detalhe=lambda t: t.get_situacao_display().lower(),
        )
