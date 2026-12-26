from django.apps import AppConfig


def textos_dos_detalhes(recordacao):
    for valor in recordacao.detalhes.values():
        yield from valor if isinstance(valor, list) else [valor]


class RecordacoesConfig(AppConfig):
    name = "recordacoes"

    def ready(self):
        from nucleo import arquivos
        from nucleo.busca import registrar

        from .models import Recordacao

        arquivos.registrar(
            "recordacao",
            Recordacao,
            pasta="Recordações",
            papeis=("arquivo",),
            ano=lambda r: r.inicio.year,
        )
        registrar(
            Recordacao,
            "Recordações",
            rota=lambda r: f"/recordacoes/{r.pk}",
            textos=lambda r: [r.tipo, r.relato, r.resumo, *textos_dos_detalhes(r)],
            detalhe=lambda r: str(r.inicio.year),
        )
