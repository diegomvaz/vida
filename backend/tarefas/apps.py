from django.apps import AppConfig


class TarefasConfig(AppConfig):
    name = "tarefas"

    def ready(self):
        from nucleo import arquivos
        from nucleo.busca import registrar

        from .models import Tarefa

        arquivos.registrar("tarefa", Tarefa, pasta="Tarefas", papeis=("documento",))
        registrar(
            Tarefa,
            "Tarefas",
            rota=lambda t: f"/tarefas/{t.pk}",
            textos=lambda t: [t.area, t.detalhes, *(i["texto"] for i in t.itens)],
            detalhe=lambda t: t.get_situacao_display().lower(),
        )
