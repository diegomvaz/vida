from django.apps import AppConfig


class NucleoConfig(AppConfig):
    name = "nucleo"

    def ready(self):
        from .busca import registrar
        from .models import Local, Pessoa

        registrar(
            Pessoa,
            "Pessoas",
            rota=lambda p: f"/pessoas/{p.pk}",
            textos=lambda p: [p.nome, p.como_conheci, p.observacoes],
        )
        registrar(
            Local,
            "Locais",
            rota=lambda l: f"/locais/{l.pk}",
            textos=lambda l: [l.categoria, l.endereco, l.cidade, l.pais, l.observacoes],
            detalhe=lambda l: l.cidade,
        )
