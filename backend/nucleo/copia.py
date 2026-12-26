"""Backup do banco: pg_dump, criptografia (formato age) e envio ao Google Drive.

O servidor só conhece a chave pública. Sem a privada, que fica com a pessoa,
nem o servidor nem o Google conseguem abrir uma cópia.
"""

import os
import re
import subprocess
import tempfile
from datetime import datetime, time, timedelta
from pathlib import Path

import pyrage
from django.db import connection
from django.utils import timezone

from . import drive
from .models import Backup, ChaveBackup

PASTA = f"{drive.RAIZ}/Backups"
NOME = re.compile(r"^vida-(\d{4}-\d{2}-\d{2}-\d{6})\.dump\.age$")
DIARIAS, SEMANAIS, MENSAIS = 7, 4, 12
HORARIO = time(3)
ESPERA_APOS_FALHA = timedelta(minutes=30)


class ErroBackup(Exception):
    pass


def suportado():
    return connection.vendor == "postgresql"


def criar_chave():
    """Troca a chave e devolve a privada, que não fica guardada em lugar nenhum."""
    identidade = pyrage.x25519.Identity.generate()
    ChaveBackup.objects.all().delete()
    ChaveBackup.objects.create(publica=str(identidade.to_public()))
    return str(identidade)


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


def exportar_banco(destino):
    if not suportado():
        raise ErroBackup("O backup só funciona com PostgreSQL.")
    banco = connection.settings_dict
    ambiente = {
        **os.environ,
        "PGHOST": banco["HOST"],
        "PGPORT": str(banco["PORT"] or 5432),
        "PGUSER": banco["USER"],
        "PGPASSWORD": banco["PASSWORD"],
        "PGDATABASE": banco["NAME"],
    }
    try:
        subprocess.run(
            ["pg_dump", "--format=custom", "--no-owner", "--no-acl", "-f", str(destino)],
            check=True,
            capture_output=True,
            text=True,
            env=ambiente,
        )
    except FileNotFoundError:
        raise ErroBackup("O pg_dump não está instalado.")
    except subprocess.CalledProcessError as erro:
        raise ErroBackup(f"Falha no pg_dump: {erro.stderr.strip()[:200]}")


def fazer(servico):
    """Faz uma cópia, envia e apaga as antigas. Devolve (nome, tamanho)."""
    chave = ChaveBackup.objects.first()
    if chave is None:
        raise ErroBackup("Crie a chave de backup em Configurações.")
    nome = f"vida-{timezone.localtime():%Y-%m-%d-%H%M%S}.dump.age"
    with tempfile.TemporaryDirectory() as pasta:
        copia, cifrada = Path(pasta) / "banco.dump", Path(pasta) / nome
        exportar_banco(copia)
        pyrage.encrypt_file(
            str(copia), str(cifrada), [pyrage.x25519.Recipient.from_str(chave.publica)]
        )
        copia.unlink()
        tamanho = cifrada.stat().st_size
        with cifrada.open("rb") as fluxo:
            servico.enviar(PASTA, nome, "application/octet-stream", fluxo, tamanho, marca=nome)

    guardadas = servico.listar(PASTA)
    if nome not in guardadas:
        raise drive.ErroDrive("A cópia enviada não apareceu no Google Drive.")
    manter = copias_a_manter(guardadas)
    for antiga, drive_id in guardadas.items():
        if data_do_nome(antiga) and antiga not in manter:
            servico.apagar(drive_id)
    return nome, tamanho


def agora_local():
    return timezone.localtime()


def esta_na_hora():
    if Backup.objects.filter(situacao="pedido").exists():
        return True
    if not suportado() or not ChaveBackup.objects.exists():
        return False
    agora = agora_local()
    if agora.time() < HORARIO:
        return False
    ultimo = Backup.objects.first()
    if ultimo and ultimo.situacao == "falhou" and ultimo.criado_em > agora - ESPERA_APOS_FALHA:
        return False
    return not Backup.objects.filter(situacao="concluido", criado_em__date=agora.date()).exists()


def executar(servico):
    """Faz a cópia e registra o resultado, bom ou ruim."""
    pedido = Backup.objects.filter(situacao="pedido").first() or Backup()
    try:
        pedido.nome, pedido.tamanho = fazer(servico)
        pedido.situacao, pedido.erro = "concluido", ""
    except (ErroBackup, drive.ErroDrive) as erro:
        pedido.situacao, pedido.erro = "falhou", str(erro)[:300]
    pedido.save()
    Backup.objects.exclude(situacao="pedido").exclude(
        pk__in=Backup.objects.values("pk")[:60]
    ).delete()
    return pedido
