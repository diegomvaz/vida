"""Cliente mínimo do Google Drive, com a permissão `drive.file`.

Essa permissão só alcança o que o próprio app criou; o resto do Drive é invisível.
"""

import base64
import hashlib
import json
import logging
import time
from urllib.parse import urlencode

import requests
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings

from .models import ConexaoGoogle, PastaDrive

ESCOPO = "https://www.googleapis.com/auth/drive.file"
AUTORIZAR = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
REVOGAR = "https://oauth2.googleapis.com/revoke"
API = "https://www.googleapis.com/drive/v3"
ENVIO = "https://www.googleapis.com/upload/drive/v3/files"
PASTA = "application/vnd.google-apps.folder"
RAIZ = "Vida"
registro = logging.getLogger(__name__)
# Acesso de curta duração, só na memória, com cinco minutos de margem antes de vencer.
_ACESSOS = {}
MARGEM = 300


class ErroDrive(Exception):
    """Falha temporária ou desconhecida: vale tentar de novo depois."""


class AcessoRevogado(ErroDrive):
    pass


class NaoEncontrado(ErroDrive):
    pass


class FalhaAoConectar(ErroDrive):
    """`motivo` diz à tela o que a pessoa precisa corrigir."""

    def __init__(self, motivo, detalhe):
        # O detalhe é só o código de erro do Google, sem tokens nem credenciais.
        registro.warning("Conexão com o Google: %s (%s)", motivo, detalhe)
        super().__init__(motivo)
        self.motivo = motivo


def configurado():
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def endereco_de_retorno():
    return f"{settings.URL_BASE}/api/google/retorno"


def _cofre():
    chave = hashlib.sha256(b"google-drive:" + settings.SECRET_KEY.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(chave))


def _http(metodo, url, **opcoes):
    try:
        return requests.request(metodo, url, timeout=(10, 120), **opcoes)
    except requests.RequestException as erro:
        # Só o tipo do erro: a mensagem poderia levar endereços e tokens para o log.
        raise ErroDrive(f"Sem conexão com o Google ({type(erro).__name__}).") from None


def url_de_autorizacao(estado):
    return f"{AUTORIZAR}?" + urlencode(
        {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "redirect_uri": endereco_de_retorno(),
            "response_type": "code",
            "scope": ESCOPO,
            # Sem estes dois, o Google não entrega a autorização de longa duração.
            "access_type": "offline",
            "prompt": "consent",
            "state": estado,
        }
    )


def _credenciais():
    return {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "client_secret": settings.GOOGLE_CLIENT_SECRET,
    }


def trocar_codigo(codigo):
    """Conclui a autorização e devolve (token de longa duração, e-mail da conta)."""
    resposta = _http(
        "POST",
        TOKEN,
        data={
            **_credenciais(),
            "code": codigo,
            "grant_type": "authorization_code",
            "redirect_uri": endereco_de_retorno(),
        },
    )
    dados = resposta.json()
    if not resposta.ok:
        erro = str(dados.get("error"))
        # Segredo errado, ID de outro cliente ou cliente apagado.
        credencial = erro in ("invalid_client", "unauthorized_client", "deleted_client")
        raise FalhaAoConectar("credencial" if credencial else "erro", erro)
    # O Google deixa desmarcar permissões na tela de autorização.
    if ESCOPO not in dados.get("scope", "").split():
        raise FalhaAoConectar("permissao", "sem drive.file")
    if not dados.get("refresh_token"):
        raise FalhaAoConectar("erro", "sem refresh_token")
    conta = _http(
        "GET",
        f"{API}/about",
        params={"fields": "user(emailAddress)"},
        headers={"Authorization": f"Bearer {dados['access_token']}"},
    )
    if not conta.ok:
        desativada = "accessNotConfigured" in conta.text or "SERVICE_DISABLED" in conta.text
        raise FalhaAoConectar("api" if desativada else "erro", f"about {conta.status_code}")
    return dados["refresh_token"], conta.json()["user"]["emailAddress"]


def salvar_conexao(token, email):
    ConexaoGoogle.objects.all().delete()
    return ConexaoGoogle.objects.create(
        token=_cofre().encrypt(token.encode()).decode(), email=email
    )


def desconectar():
    conexao = ConexaoGoogle.objects.first()
    if conexao is None:
        return
    try:
        _http("POST", REVOGAR, data={"token": Drive(conexao).token_longo()})
    except ErroDrive:
        pass  # Sem conexão agora, basta esquecer o token aqui.
    conexao.delete()


def atual():
    """O Drive pronto para uso, ou None se não houver conexão válida."""
    conexao = ConexaoGoogle.objects.filter(situacao="conectado").first()
    return Drive(conexao) if conexao and configurado() else None


class Drive:
    def __init__(self, conexao):
        self.conexao = conexao
        self._acesso = self._guardado()
        self._pastas = {}

    def _guardado(self):
        """Um vídeo é pedido em muitos trechos; renovar o acesso em cada um seria lento."""
        acesso, vence = _ACESSOS.get(self.conexao.pk, (None, 0))
        return acesso if time.monotonic() < vence else None

    def token_longo(self):
        try:
            return _cofre().decrypt(self.conexao.token.encode()).decode()
        except InvalidToken:
            self._revogar()

    def _revogar(self):
        ConexaoGoogle.objects.filter(pk=self.conexao.pk).update(situacao="revogado")
        raise AcessoRevogado("A autorização do Google venceu. Conecte de novo.")

    def _renovar(self):
        resposta = _http(
            "POST",
            TOKEN,
            data={
                **_credenciais(),
                "refresh_token": self.token_longo(),
                "grant_type": "refresh_token",
            },
        )
        if resposta.status_code == 400 and "invalid_grant" in resposta.text:
            self._revogar()
        if not resposta.ok:
            raise ErroDrive(f"O Google recusou a renovação do acesso ({resposta.status_code}).")
        dados = resposta.json()
        self._acesso = dados["access_token"]
        _ACESSOS.clear()
        _ACESSOS[self.conexao.pk] = (
            self._acesso, time.monotonic() + dados.get("expires_in", 0) - MARGEM
        )  # fmt: skip

    def _pedir(self, metodo, url, headers=None, **opcoes):
        if self._acesso is None:
            self._renovar()
        for ultima in (False, True):
            resposta = _http(
                metodo,
                url,
                headers={**(headers or {}), "Authorization": f"Bearer {self._acesso}"},
                **opcoes,
            )
            if resposta.status_code != 401 or ultima:
                break
            self._renovar()
        if resposta.status_code == 404:
            raise NaoEncontrado("O arquivo não está mais no Google Drive.")
        if not resposta.ok:
            motivo = "espaço cheio" if "storageQuotaExceeded" in resposta.text else resposta.status_code
            raise ErroDrive(f"O Google Drive recusou o pedido ({motivo}).")
        return resposta

    # ---- pastas

    def pasta(self, caminho):
        """Id da pasta dentro de `Vida`, criada se faltar ou se foi para a lixeira."""
        if caminho in self._pastas:
            return self._pastas[caminho]
        guardada = PastaDrive.objects.filter(caminho=caminho).first()
        if guardada and self._existe(guardada.drive_id):
            self._pastas[caminho] = guardada.drive_id
            return guardada.drive_id
        acima, _, nome = caminho.rpartition("/")
        dados = {"name": nome, "mimeType": PASTA}
        if acima:
            dados["parents"] = [self.pasta(acima)]
        novo = self._pedir("POST", f"{API}/files", params={"fields": "id"}, json=dados).json()["id"]
        PastaDrive.objects.update_or_create(caminho=caminho, defaults={"drive_id": novo})
        self._pastas[caminho] = novo
        return novo

    def _existe(self, drive_id):
        try:
            dados = self._pedir("GET", f"{API}/files/{drive_id}", params={"fields": "trashed"}).json()
        except NaoEncontrado:
            return False
        return not dados.get("trashed")

    # ---- arquivos

    def enviar(self, caminho, nome, tipo_mime, fluxo, tamanho, marca, conferir=False):
        """Envia e devolve o id, depois de comparar o MD5 informado pelo Google.

        `marca` identifica o arquivo no Drive. Com `conferir`, um envio anterior que
        deu certo, mas cuja resposta se perdeu, é reaproveitado em vez de duplicado.
        """
        if conferir and (achado := self._por_marca(marca)):
            return achado
        inicio = self._pedir(
            "POST",
            ENVIO,
            params={"uploadType": "resumable", "fields": "id,md5Checksum"},
            headers={
                "Content-Type": "application/json; charset=UTF-8",
                "X-Upload-Content-Type": tipo_mime,
                "X-Upload-Content-Length": str(tamanho),
            },
            data=json.dumps(
                {
                    "name": nome,
                    "parents": [self.pasta(caminho)],
                    "appProperties": {"vida": marca},
                }
            ).encode(),
        )
        soma = hashlib.md5()
        while bloco := fluxo.read(1024 * 1024):
            soma.update(bloco)
        fluxo.seek(0)
        dados = self._pedir(
            "PUT", inicio.headers["Location"], headers={"Content-Length": str(tamanho)}, data=fluxo
        ).json()
        if dados.get("md5Checksum") != soma.hexdigest():
            self.apagar(dados["id"])
            raise ErroDrive("O arquivo chegou diferente ao Google Drive.")
        return dados["id"]

    def _por_marca(self, marca):
        busca = f"appProperties has {{ key='vida' and value='{marca}' }} and trashed = false"
        achados = self._pedir(
            "GET", f"{API}/files", params={"q": busca, "fields": "files(id)"}
        ).json()["files"]
        return achados[0]["id"] if achados else None

    def baixar(self, drive_id, trecho=None):
        """Blocos do arquivo, ou só do trecho (primeiro e último byte), à medida que chegam."""
        resposta = self._pedir(
            "GET",
            f"{API}/files/{drive_id}",
            params={"alt": "media"},
            headers={"Range": f"bytes={trecho[0]}-{trecho[1]}"} if trecho else None,
            stream=True,
        )
        return resposta.iter_content(256 * 1024)

    def mover_para_lixeira(self, drive_id):
        self._pedir("PATCH", f"{API}/files/{drive_id}", json={"trashed": True})

    def apagar(self, drive_id):
        self._pedir("DELETE", f"{API}/files/{drive_id}")

    def listar(self, caminho):
        """Arquivos de uma pasta, como {nome: id}."""
        nomes, pagina = {}, None
        while True:
            dados = self._pedir(
                "GET",
                f"{API}/files",
                params={
                    "q": f"'{self.pasta(caminho)}' in parents and trashed = false",
                    "fields": "nextPageToken,files(id,name)",
                    "pageSize": 1000,
                    "pageToken": pagina,
                },
            ).json()
            nomes.update({a["name"]: a["id"] for a in dados["files"]})
            pagina = dados.get("nextPageToken")
            if not pagina:
                return nomes
