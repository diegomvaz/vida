"""Trabalho em segundo plano: arquivos para o Drive e backup diário."""

import logging
import time

from django.core.management.base import BaseCommand
from django.db import DatabaseError, close_old_connections

from nucleo import arquivos, copia, drive

registro = logging.getLogger(__name__)
INTERVALO = 20


def rodada():
    arquivos.limpar_disco()
    servico = drive.atual()
    if servico is None:
        return
    try:
        enviados = arquivos.sincronizar(servico)
        if enviados:
            registro.info("%s arquivo(s) sincronizado(s)", enviados)
        if copia.esta_na_hora():
            registro.info("Backup: %s", copia.executar(servico).situacao)
    except drive.AcessoRevogado as erro:
        registro.warning("%s", erro)


class Command(BaseCommand):
    help = "Envia arquivos ao Google Drive e faz o backup diário, sem parar."

    def add_arguments(self, parser):
        parser.add_argument("--uma-vez", action="store_true")

    def handle(self, uma_vez=False, **opcoes):
        while True:
            close_old_connections()
            try:
                rodada()
            except DatabaseError as erro:
                # Durante uma publicação, o banco pode estar fora ou sem as migrações.
                registro.warning("Banco indisponível (%s)", type(erro).__name__)
            if uma_vez:
                return
            time.sleep(INTERVALO)
