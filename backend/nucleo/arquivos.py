"""Fotos e documentos de todos os módulos.

Para um módulo aceitar arquivos, basta registrar o modelo no `apps.py`:

    registrar("exame", Exame, pasta="Saúde/Exames", papeis=("pedido", "laudo"))
"""

import logging
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from io import BytesIO
from pathlib import Path
from typing import Callable

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone
from PIL import Image, ImageOps

from . import drive
from .models import Arquivo, Envio

# Só do envio em um pedido único, que passa pela memória; em partes não há limite.
TAMANHO_MAXIMO = 25 * 1024 * 1024
FOTO_MAXIMA = 100 * 1024 * 1024
INICIO = 64
BLOCO = 256 * 1024
VALIDADE_DO_ENVIO = timedelta(days=2)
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
    if inicio[:4] == b"RIFF" and inicio[8:12] == b"AVI ":
        return "video/x-msvideo"
    if inicio[:4] == b"RIFF" and inicio[8:12] == b"WAVE":
        return "audio/wav"
    if inicio.startswith(b"fLaC"):
        return "audio/flac"
    if inicio.startswith(b"OggS"):
        return "video/ogg" if b"theora" in inicio else "audio/ogg"
    if inicio.startswith(b"ID3"):
        return "audio/mpeg"
    if len(inicio) > 1 and inicio[0] == 0xFF:
        # Sem etiqueta no começo, o arquivo já abre com um quadro de som.
        if inicio[1] in (0xF1, 0xF9):
            return "audio/aac"
        if inicio[1] in (0xFB, 0xFA, 0xF3, 0xF2, 0xE3, 0xE2):
            return "audio/mpeg"
    if inicio.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm" if b"webm" in inicio else "video/x-matroska"
    if inicio[4:8] == b"ftyp":
        marca = inicio[8:12]
        if marca == b"qt  ":
            return "video/quicktime"
        if marca[:3] in (b"3gp", b"3g2"):
            return "video/3gpp"
        if marca[:3] in (b"M4A", b"M4B"):
            return "audio/mp4"
        # A mesma estrutura guarda fotos HEIC e AVIF, que não são aceitas.
        if marca[:3] in (b"hei", b"hev", b"mif", b"msf", b"avi"):
            return None
        return "video/mp4"
    if inicio[4:8] in (b"moov", b"mdat", b"wide", b"free", b"skip"):
        return "video/quicktime"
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


def _registrar(dono_tipo, objeto, papel, tipo_mime, imagem, **campos):
    """`imagem` é a própria foto ou, em um vídeo, o quadro escolhido como capa."""
    dono = DONOS[dono_tipo]
    miniatura = data_original = None
    if imagem:
        try:
            miniatura, data_original = _ler_imagem(imagem)
        except Exception as erro:  # O Pillow levanta tipos variados em fotos danificadas.
            registro.info("Foto sem miniatura (%s)", type(erro).__name__)
    novo = Arquivo.objects.create(
        dono_tipo=dono_tipo,
        dono_id=objeto.pk,
        papel=papel,
        tipo_mime=tipo_mime,
        pasta=f"{drive.RAIZ}/{dono.pasta}/{dono.ano(objeto)}",
        miniatura=miniatura,
        data_original=data_original,
        **campos,
    )
    if papel in dono.foto_unica:
        anteriores = visiveis().filter(dono_tipo=dono_tipo, dono_id=objeto.pk, papel=papel)
        for anterior in anteriores.exclude(pk=novo.pk):
            excluir(anterior)
    return novo


def guardar(dono_tipo, objeto, papel, nome, conteudo, capa=None):
    tipo_mime = tipo_do_arquivo(conteudo[:INICIO])
    imagem = conteudo if tipo_mime.startswith("image/") else capa
    return _registrar(
        dono_tipo, objeto, papel, tipo_mime, imagem,
        nome=nome[-200:], tamanho=len(conteudo), conteudo=conteudo,
    )  # fmt: skip


def pasta_dos_envios():
    pasta = Path(settings.PASTA_ENVIOS)
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def no_disco(pk):
    return pasta_dos_envios() / str(pk)


def apagar_do_disco(pk):
    try:
        no_disco(pk).unlink(missing_ok=True)
    except OSError as erro:
        # Aberto por outro programa, por exemplo; a limpeza diária tenta de novo.
        registro.warning("Arquivo %s não saiu do disco (%s)", pk, type(erro).__name__)


@transaction.atomic
def concluir_envio(envio, objeto, capa=None):
    caminho = no_disco(envio.pk)
    with caminho.open("rb") as fluxo:
        tipo_mime = tipo_do_arquivo(fluxo.read(INICIO))
    imagem = capa
    if tipo_mime.startswith("image/"):
        imagem = caminho.read_bytes() if envio.tamanho <= FOTO_MAXIMA else None
    novo = _registrar(
        envio.dono_tipo, objeto, envio.papel, tipo_mime, imagem,
        id=envio.pk, nome=envio.nome, tamanho=envio.tamanho, em_disco=True,
    )  # fmt: skip
    envio.delete()
    return novo


def limpar_disco():
    """Descarta envios abandonados e o que sobrou de uma queda no meio do caminho."""
    limite = timezone.now() - VALIDADE_DO_ENVIO
    Envio.objects.filter(criado_em__lt=limite).delete()
    antigos = {
        c.name for c in pasta_dos_envios().iterdir() if c.stat().st_mtime < limite.timestamp()
    }
    if antigos:
        em_uso = Arquivo.objects.filter(em_disco=True).values_list("pk", flat=True)
        chegando = Envio.objects.values_list("pk", flat=True)
        for nome in antigos - {str(pk) for pk in (*em_uso, *chegando)}:
            apagar_do_disco(nome)


@receiver(post_delete, sender=Arquivo)
def _apagar_junto(instance, **_):
    if instance.em_disco:
        apagar_do_disco(instance.pk)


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


def _ler_trecho(fluxo, falta):
    with fluxo:
        while falta > 0 and (bloco := fluxo.read(min(BLOCO, falta))):
            falta -= len(bloco)
            yield bloco


def trecho(arquivo, inicio, fim):
    """Blocos de `inicio` até `fim`, inclusive, sem carregar o arquivo inteiro."""
    if arquivo.em_disco:
        fluxo = no_disco(arquivo.pk).open("rb")
        fluxo.seek(inicio)
        return _ler_trecho(fluxo, fim - inicio + 1)
    if arquivo.conteudo is not None:
        return iter([bytes(arquivo.conteudo)[inicio : fim + 1]])
    servico = drive.atual()
    if servico is None:
        raise drive.ErroDrive("Conecte o Google Drive em Configurações para abrir este arquivo.")
    try:
        inteiro = inicio == 0 and fim == arquivo.tamanho - 1
        return servico.baixar(arquivo.drive_id, None if inteiro else (inicio, fim))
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
        except (drive.ErroDrive, OSError) as erro:
            espera = min(2**arquivo.tentativas, 360)
            Arquivo.objects.filter(pk=pk).update(
                tentativas=arquivo.tentativas + 1,
                proxima_tentativa=timezone.now() + timedelta(minutes=espera),
            )
            registro.warning("Arquivo %s: %s", pk, erro)
    return feitos


def _enviar(servico, arquivo):
    fluxo = no_disco(arquivo.pk).open("rb") if arquivo.em_disco else BytesIO(arquivo.conteudo)
    with fluxo:
        drive_id = servico.enviar(
            arquivo.pasta,
            arquivo.nome,
            arquivo.tipo_mime,
            fluxo,
            arquivo.tamanho,
            marca=str(arquivo.pk),
            conferir=arquivo.tentativas > 0,
        )
    # Se foi excluído durante o envio, a cópia do Drive também sai.
    mudou = Arquivo.objects.filter(pk=arquivo.pk, situacao="local").update(
        situacao="no_drive",
        drive_id=drive_id,
        conteudo=None,
        em_disco=False,
        tentativas=0,
        proxima_tentativa=None,
    )
    if arquivo.em_disco:
        apagar_do_disco(arquivo.pk)
    if not mudou:
        servico.mover_para_lixeira(drive_id)
