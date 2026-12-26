"""Fotos e documentos de todos os módulos.

Para um módulo aceitar arquivos, basta registrar o modelo no `apps.py`:

    registrar("exame", Exame, pasta="Saúde/Exames", papeis=("pedido", "laudo"))
"""

import logging
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from io import BytesIO
from typing import Callable

from django.db.models import Q
from django.db.models.signals import post_delete
from django.utils import timezone
from PIL import Image, ImageOps

from . import drive
from .models import Arquivo

TAMANHO_MAXIMO = 25 * 1024 * 1024
MINIATURA = 900
registro = logging.getLogger(__name__)


@dataclass
class Dono:
    modelo: type
    pasta: str
    papeis: tuple
    ano: Callable
    foto_unica: tuple = ()


DONOS: dict[str, Dono] = {}


def registrar(
    tipo, modelo, pasta, papeis, ano=lambda objeto: timezone.localdate().year, foto_unica=()
):
    """Os papéis em `foto_unica` só aceitam foto, e cada uma substitui a anterior."""
    DONOS[tipo] = Dono(modelo, pasta, papeis, ano, foto_unica)

    def excluir_junto(instance, **_):
        for arquivo in visiveis().filter(dono_tipo=tipo, dono_id=instance.pk):
            excluir(arquivo)

    post_delete.connect(excluir_junto, sender=modelo, weak=False, dispatch_uid=f"arquivos-{tipo}")


def tipo_do_arquivo(inicio):
    """Reconhece o tipo pelos primeiros bytes; nome e tipo enviados podem mentir."""
    if inicio.startswith(b"%PDF-"):
        return "application/pdf"
    if inicio.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if inicio.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if inicio[:4] == b"RIFF" and inicio[8:12] == b"WEBP":
        return "image/webp"
    return None


def _ler_imagem(conteudo):
    """Miniatura já na posição certa e, se a foto informar, quando foi tirada."""
    with Image.open(BytesIO(conteudo)) as imagem:
        momento = imagem.getexif().get_ifd(0x8769).get(0x9003)
        imagem.draft("RGB", (MINIATURA * 2, MINIATURA * 2))
        pequena = ImageOps.exif_transpose(imagem).convert("RGB")
        pequena.thumbnail((MINIATURA, MINIATURA))
        saida = BytesIO()
        pequena.save(saida, "JPEG", quality=80)
    try:
        tirada_em = timezone.make_aware(datetime.strptime(momento, "%Y:%m:%d %H:%M:%S"))
    except (TypeError, ValueError):
        tirada_em = None
    return saida.getvalue(), tirada_em


def guardar(dono_tipo, objeto, papel, nome, conteudo):
    dono = DONOS[dono_tipo]
    tipo_mime = tipo_do_arquivo(conteudo[:16])
    miniatura = data_original = None
    if tipo_mime.startswith("image/"):
        try:
            miniatura, data_original = _ler_imagem(conteudo)
        except Exception as erro:  # O Pillow levanta tipos variados em fotos danificadas.
            registro.info("Foto sem miniatura (%s)", type(erro).__name__)
    novo = Arquivo.objects.create(
        dono_tipo=dono_tipo,
        dono_id=objeto.pk,
        papel=papel,
        nome=nome[-200:],
        tipo_mime=tipo_mime,
        tamanho=len(conteudo),
        pasta=f"{drive.RAIZ}/{dono.pasta}/{dono.ano(objeto)}",
        miniatura=miniatura,
        data_original=data_original,
        conteudo=conteudo,
    )
    if papel in dono.foto_unica:
        anteriores = visiveis().filter(dono_tipo=dono_tipo, dono_id=objeto.pk, papel=papel)
        for anterior in anteriores.exclude(pk=novo.pk):
            excluir(anterior)
    return novo


def visiveis():
    """Sem os bytes, que só são lidos quando alguém abre o arquivo."""
    return Arquivo.objects.exclude(situacao="excluindo").defer("conteudo", "miniatura")


def por_dono(dono_tipo, contexto):
    """Arquivos de um tipo, agrupados por dono e buscados uma vez por resposta."""
    chave = f"arquivos-{dono_tipo}"
    if chave not in contexto:
        grupos = defaultdict(list)
        for arquivo in visiveis().filter(dono_tipo=dono_tipo):
            grupos[arquivo.dono_id].append(arquivo)
        contexto[chave] = grupos
    return contexto[chave]


def conteudo_de(arquivo):
    if arquivo.conteudo is not None:
        return bytes(arquivo.conteudo)
    servico = drive.atual()
    if servico is None:
        raise drive.ErroDrive("Conecte o Google Drive em Configurações para abrir este arquivo.")
    try:
        return servico.baixar(arquivo.drive_id)
    except drive.NaoEncontrado:
        Arquivo.objects.filter(pk=arquivo.pk).update(situacao="ausente")
        raise


def excluir(arquivo):
    if arquivo.situacao == "no_drive":
        # A rotina manda para a lixeira do Drive, onde dá para recuperar por 30 dias.
        Arquivo.objects.filter(pk=arquivo.pk).update(
            situacao="excluindo", tentativas=0, proxima_tentativa=None
        )
    else:
        arquivo.delete()


def sincronizar(servico):
    """Envia o que está só no app e conclui as exclusões. Devolve quantos deram certo."""
    prontos = Arquivo.objects.filter(
        Q(proxima_tentativa=None) | Q(proxima_tentativa__lte=timezone.now()),
        situacao__in=("local", "excluindo"),
    ).values_list("pk", flat=True)
    feitos = 0
    for pk in list(prontos):
        arquivo = Arquivo.objects.filter(pk=pk).first()
        if arquivo is None:
            continue
        try:
            if arquivo.situacao == "excluindo":
                try:
                    servico.mover_para_lixeira(arquivo.drive_id)
                except drive.NaoEncontrado:
                    pass
                arquivo.delete()
            else:
                _enviar(servico, arquivo)
            feitos += 1
        except drive.AcessoRevogado:
            raise
        except drive.ErroDrive as erro:
            espera = min(2**arquivo.tentativas, 360)
            Arquivo.objects.filter(pk=pk).update(
                tentativas=arquivo.tentativas + 1,
                proxima_tentativa=timezone.now() + timedelta(minutes=espera),
            )
            registro.warning("Arquivo %s: %s", pk, erro)
    return feitos


def _enviar(servico, arquivo):
    conteudo = bytes(arquivo.conteudo)
    drive_id = servico.enviar(
        arquivo.pasta,
        arquivo.nome,
        arquivo.tipo_mime,
        BytesIO(conteudo),
        len(conteudo),
        marca=str(arquivo.pk),
        conferir=arquivo.tentativas > 0,
    )
    # Se foi excluído durante o envio, a cópia do Drive também sai.
    mudou = Arquivo.objects.filter(pk=arquivo.pk, situacao="local").update(
        situacao="no_drive", drive_id=drive_id, conteudo=None, tentativas=0, proxima_tentativa=None
    )
    if not mudou:
        servico.mover_para_lixeira(drive_id)
