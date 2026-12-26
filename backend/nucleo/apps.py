from django.apps import AppConfig


class NucleoConfig(AppConfig):
    name = "nucleo"

    def ready(self):
        from . import arquivos
        from .busca import registrar
        from .models import Local, Pessoa

        arquivos.registrar(
            "pessoa", Pessoa, pasta="Pessoas", papeis=("perfil",), foto_unica=("perfil",)
        )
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
            textos=lambda l: [l.categoria, l.endereco, l.bairro, l.cidade, l.pais, l.cozinha, l.observacoes],
            detalhe=lambda l: ", ".join(filter(None, [l.bairro, l.cidade])),
        )
