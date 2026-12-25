"""Cópia do banco: pg_dump, criptografia com age e envio com rclone.

A criptografia usa só a chave pública. A chave privada nunca fica no servidor.
"""

import os
import re
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import connection
from django.utils import timezone

NOME = re.compile(r"^vida-(\d{4}-\d{2}-\d{2}-\d{6})\.dump\.age$")
DIARIAS, SEMANAIS, MENSAIS = 7, 4, 12


def data_do_nome(nome):
    achado = NOME.match(nome)
    return datetime.strptime(achado[1], "%Y-%m-%d-%H%M%S") if achado else None


def copias_a_manter(nomes):
    """Guarda a cópia mais nova de cada um dos últimos 7 dias, 4 semanas e 12 meses."""
    copias = sorted(((data_do_nome(n), n) for n in nomes if data_do_nome(n)), reverse=True)
    manter = set()
    for quantidade, periodo in (
        (DIARIAS, lambda d: d.date()),
        (SEMANAIS, lambda d: d.isocalendar()[:2]),
        (MENSAIS, lambda d: (d.year, d.month)),
    ):
        vistos = set()
        for data, nome in copias:
            chave = periodo(data)
            if chave in vistos:
                continue
            if len(vistos) == quantidade:
                break
            vistos.add(chave)
            manter.add(nome)
    return manter


def executar(comando, **opcoes):
    try:
        return subprocess.run(comando, check=True, capture_output=True, text=True, **opcoes).stdout
    except FileNotFoundError:
        raise CommandError(f"Programa não encontrado: {comando[0]}")
    except subprocess.CalledProcessError as erro:
        raise CommandError(f"Falha em {comando[0]}: {erro.stderr.strip()}")


class Command(BaseCommand):
    help = "Faz a cópia criptografada do banco, envia para fora do servidor e apaga as antigas."

    def handle(self, **opcoes):
        chave = os.environ.get("BACKUP_CHAVE_PUBLICA")
        destino = os.environ.get("BACKUP_DESTINO", "").rstrip("/")
        if not chave or not destino:
            raise CommandError("Defina BACKUP_CHAVE_PUBLICA e BACKUP_DESTINO.")
        if connection.vendor != "postgresql":
            raise CommandError("O backup só funciona com PostgreSQL.")

        nome = f"vida-{timezone.localtime():%Y-%m-%d-%H%M%S}.dump.age"
        banco = connection.settings_dict
        ambiente = {
            **os.environ,
            "PGHOST": banco["HOST"],
            "PGPORT": str(banco["PORT"] or 5432),
            "PGUSER": banco["USER"],
            "PGPASSWORD": banco["PASSWORD"],
            "PGDATABASE": banco["NAME"],
        }
        with tempfile.TemporaryDirectory() as pasta:
            copia = Path(pasta) / "banco.dump"
            cifrada = Path(pasta) / nome
            executar(
                ["pg_dump", "--format=custom", "--no-owner", "--no-acl", "-f", str(copia)],
                env=ambiente,
            )
            executar(["age", "-r", chave, "-o", str(cifrada), str(copia)])
            # copyto confere tamanho e hash (quando o destino oferece) após o envio.
            executar(["rclone", "copyto", str(cifrada), f"{destino}/{nome}"])

        nomes = executar(["rclone", "lsf", "--files-only", destino]).splitlines()
        if nome not in nomes:
            raise CommandError("A cópia enviada não apareceu no destino.")
        manter = copias_a_manter(nomes)
        for antigo in nomes:
            if data_do_nome(antigo) and antigo not in manter:
                executar(["rclone", "deletefile", f"{destino}/{antigo}"])
        self.stdout.write(f"Backup concluído: {nome} ({len(manter)} cópias guardadas).")
