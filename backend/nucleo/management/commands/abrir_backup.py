from pathlib import Path

import pyrage
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Descriptografa um backup baixado do Google Drive, usando a chave privada."
    requires_system_checks = []

    def add_arguments(self, parser):
        parser.add_argument("copia", type=Path, help="arquivo .dump.age")
        parser.add_argument("chave", type=Path, help="arquivo com a linha AGE-SECRET-KEY-...")
        parser.add_argument("destino", type=Path, help="onde salvar o .dump")

    def handle(self, copia, chave, destino, **opcoes):
        linhas = chave.read_text(encoding="utf-8").split()
        segredo = next((t for t in linhas if t.startswith("AGE-SECRET-KEY-")), None)
        if segredo is None:
            raise CommandError("O arquivo da chave não tem uma linha AGE-SECRET-KEY-.")
        try:
            identidade = pyrage.x25519.Identity.from_str(segredo)
            pyrage.decrypt_file(str(copia), str(destino), [identidade])
        except Exception as erro:
            raise CommandError(f"Não foi possível abrir a cópia: {erro}")
        self.stdout.write(f"Cópia aberta em {destino}. Apague esse arquivo depois de restaurar.")
