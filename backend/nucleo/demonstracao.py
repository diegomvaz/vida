"""Modo de demonstração, ligado com DEMO=true.

O app é de uma pessoa só, então cada visitante recebe a própria cópia de um banco
SQLite com dados fictícios. Ele pode mexer em tudo: ninguém mais vê, e a cópia é
apagada depois. O banco de verdade nunca participa (veja `settings.py`).
"""

import os
import re
import shutil
import time
from collections import defaultdict, deque
from contextlib import contextmanager
from io import StringIO
from pathlib import Path
from threading import Lock
from uuid import uuid4

from django.conf import settings
from django.contrib.auth import login
from django.core.exceptions import MiddlewareNotUsed
from django.core.management import call_command
from django.db import connections
from django.http import JsonResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .autenticacao import endereco_do_cliente
from .models import Usuario

COOKIE = "demonstracao"
CODIGO = re.compile(r"[0-9a-f]{32}")
VALIDADE = 60 * 60 * 24
MAXIMO_DE_COPIAS = 50
TAMANHO_DA_COPIA = 12 * 1024 * 1024
TAMANHO_DO_PEDIDO = 256 * 1024
LEITURA = {"GET", "HEAD", "OPTIONS"}
# Quantos pedidos, em quantos segundos. A conta é por processo; a demonstração usa um só.
ENTRADAS = (10, 600)
# Uma tela cheia de fotos faz dezenas de pedidos, e uma empresa inteira pode ter um IP só.
POR_VISITANTE = (600, 60)
POR_ENDERECO = (1200, 60)
BUSCAS_EXTERNAS = (120, 60)

_construcao = Lock()
_contagem = Lock()
_usos = defaultdict(deque)


def excedeu(chave, limite):
    maximo, janela = limite
    agora = time.monotonic()
    with _contagem:
        if len(_usos) > 5000:
            _usos.clear()
        usos = _usos[chave]
        while usos and usos[0] < agora - janela:
            usos.popleft()
        if len(usos) >= maximo:
            return True
        usos.append(agora)
        return False


@contextmanager
def banco(caminho):
    """Troca o banco usado por esta thread, e só por ela, até o fim do bloco."""
    anterior = connections["default"]
    proprio = type(anterior)({**anterior.settings_dict, "NAME": str(caminho)}, "default")
    connections["default"] = proprio
    try:
        yield
    finally:
        proprio.close()
        connections["default"] = anterior


def _pasta():
    pasta = Path(settings.PASTA_DEMO)
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def _apagar(caminho):
    try:
        caminho.unlink(missing_ok=True)
    except OSError:
        pass  # Em uso agora; sai na próxima limpeza.


def _modelo():
    """O banco já povoado. É refeito a cada três horas, porque as datas partem de hoje."""
    pasta = _pasta()
    agora = timezone.localtime()
    caminho = pasta / f"modelo-{agora:%Y%m%d}-{agora.hour // 3}.sqlite3"
    with _construcao:
        if not caminho.exists():
            parcial = pasta / f"parcial-{uuid4().hex}.sqlite3"
            shutil.copyfile(pasta / "base.sqlite3", parcial)
            with banco(parcial):
                Usuario.objects.create_user("visitante")
                call_command("popular", stdout=StringIO())
            parcial.replace(caminho)
    return caminho


def _limpar():
    """Tira o que venceu e, se houver visitantes demais, as cópias paradas há mais tempo."""
    momentos = {}
    for padrao in ("copia-*", "modelo-*", "parcial-*"):
        for caminho in _pasta().glob(padrao):
            try:
                momentos[caminho] = caminho.stat().st_mtime
            except FileNotFoundError:
                continue
    vencidas = {c for c, momento in momentos.items() if momento < time.time() - VALIDADE}
    copias = sorted(
        (c for c in momentos if c.name.startswith("copia-") and c not in vencidas), key=momentos.get
    )
    for caminho in (*vencidas, *copias[: max(0, len(copias) - MAXIMO_DE_COPIAS + 1)]):
        _apagar(caminho)


def _copia(codigo):
    return _pasta() / f"copia-{codigo}.sqlite3"


def recusar(mensagem, status=403):
    return JsonResponse({"detail": mensagem}, status=status)


class Demonstracao:
    """Liga cada pedido da API à cópia do visitante. Fica antes da sessão, que usa o banco."""

    def __init__(self, get_response):
        if not settings.DEMO:
            raise MiddlewareNotUsed
        self.get_response = get_response

    def __call__(self, request):
        if not request.path.startswith("/api/"):
            return self.get_response(request)
        rota = request.path.removeprefix("/api/")
        codigo = request.COOKIES.get(COOKIE, "")
        copia = _copia(codigo) if CODIGO.fullmatch(codigo) else None
        if copia and not copia.exists():
            copia = None

        endereco = endereco_do_cliente(request)
        if excedeu(f"endereco {endereco}", POR_ENDERECO) or (
            copia and excedeu(f"visitante {codigo}", POR_VISITANTE)
        ):
            return recusar("Muitos pedidos seguidos. Aguarde um minuto.", 429)
        if rota == "demonstracao" and request.method == "POST":
            return self.entrar(request, copia)
        if recusa := self.conferir(request, rota, copia):
            return recusa
        if copia is None:
            # Uma sessão de cópia que já venceu não pode ser procurada em outro banco.
            request.COOKIES.pop(settings.SESSION_COOKIE_NAME, None)
            return self.get_response(request)
        try:
            os.utime(copia)  # Marca o uso, para a limpeza poupar quem está navegando.
        except OSError:
            pass
        with banco(copia):
            return self.get_response(request)

    def conferir(self, request, rota, copia):
        if rota == "entrar" or rota.startswith(("google/", "backup/")):
            return recusar("Isto não está disponível na demonstração.")
        if rota.startswith(("enderecos", "obras", "links")):
            if copia and excedeu(f"buscas {copia.name}", BUSCAS_EXTERNAS):
                return recusar("Muitas buscas seguidas. Aguarde um minuto.", 429)
        if request.method in LEITURA or request.method == "DELETE":
            return None
        if rota.startswith(("arquivos", "envios")):
            return recusar("Na demonstração, não dá para enviar arquivos.")
        if int(request.META.get("CONTENT_LENGTH") or 0) > TAMANHO_DO_PEDIDO:
            return recusar("Este texto é grande demais para a demonstração.", 413)
        if copia and copia.stat().st_size > TAMANHO_DA_COPIA:
            return recusar("Esta demonstração chegou ao limite. Recomece para continuar.")
        return None

    def entrar(self, request, anterior):
        if excedeu(f"entradas {endereco_do_cliente(request)}", ENTRADAS):
            return recusar("Muitas entradas seguidas. Aguarde alguns minutos.", 429)
        request.COOKIES.pop(settings.SESSION_COOKIE_NAME, None)
        _limpar()
        codigo = uuid4().hex
        copia = _copia(codigo)
        shutil.copyfile(_modelo(), copia)
        with banco(copia):
            resposta = self.get_response(request)
        if resposta.status_code != 200:
            _apagar(copia)
            return resposta
        if anterior:
            _apagar(anterior)
        resposta.set_cookie(
            COOKIE, codigo, max_age=VALIDADE, httponly=True, samesite="Lax",
            secure=settings.SESSION_COOKIE_SECURE,
        )  # fmt: skip
        return resposta


@method_decorator(csrf_protect, name="dispatch")
class EntrarNaDemonstracao(APIView):
    """Sem senha: o middleware já preparou uma cópia só para este visitante."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        if not settings.DEMO:
            return Response({"detail": "Endereço inexistente."}, status=404)
        login(request._request, Usuario.objects.get(username="visitante"))
        return Response({"etapa": "pronto"})
