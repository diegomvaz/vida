import hashlib
import json
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import pyrage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from saude.models import Exame

from . import arquivos, copia, drive
from .management.commands.rotinas import rodada
from .models import Arquivo, Backup, ChaveBackup, ConexaoGoogle, Usuario

PDF = b"%PDF-1.7 pedido"


def foto(largura=1600, altura=800, orientacao=None):
    imagem = Image.new("RGB", (largura, altura), "red")
    exif = Image.Exif()
    if orientacao:
        exif[0x0112] = orientacao
    exif.get_ifd(0x8769)[0x9003] = "2024:05:06 21:30:00"
    saida = BytesIO()
    imagem.save(saida, "JPEG", exif=exif)
    return saida.getvalue()


class Resposta:
    def __init__(self, status=200, dados=None, content=b"", headers=None):
        self.status_code, self._dados, self.content = status, dados, content
        self.headers = headers or {}
        self.text = json.dumps(dados)
        self.ok = status < 400

    def json(self):
        return self._dados


class GoogleFalso:
    """Imita as partes do Drive que o app usa."""

    def __init__(self):
        self.itens, self.envios, self.n = {}, {}, 0
        self.revogado = self.fora_do_ar = self.perder_resposta = self.corromper = False
        self.erro_token = None
        self.api_desativada = False
        self.escopo, self.email = drive.ESCOPO, "eu@example.com"

    def __call__(self, metodo, url, params=None, headers=None, data=None, json=None):
        if self.fora_do_ar:
            raise drive.ErroDrive("Sem conexão com o Google.")
        params = params or {}
        if url == drive.TOKEN:
            if self.erro_token:
                return Resposta(401, {"error": self.erro_token})
            if self.revogado:
                return Resposta(400, {"error": "invalid_grant"})
            return Resposta(200, {"access_token": "a", "refresh_token": "longo", "scope": self.escopo})
        if url == drive.REVOGAR:
            self.revogado = True
            return Resposta()
        assert headers["Authorization"] == "Bearer a"
        if url.endswith("/about"):
            if self.api_desativada:
                return Resposta(403, {"error": {"errors": [{"reason": "accessNotConfigured"}]}})
            return Resposta(200, {"user": {"emailAddress": self.email}})
        if url == drive.ENVIO:
            self.envios["sessao"] = globals()["json"].loads(data)
            return Resposta(200, headers={"Location": "https://envio/sessao"})
        if url.startswith("https://envio/"):
            conteudo = data.read()
            assert headers["Content-Length"] == str(len(conteudo))
            if self.corromper:
                conteudo = b"x"
            novo = self.criar(self.envios["sessao"], conteudo)
            if self.perder_resposta:
                self.perder_resposta = False
                raise drive.ErroDrive("Sem conexão com o Google.")
            return Resposta(200, {"id": novo, "md5Checksum": hashlib.md5(conteudo).hexdigest()})
        if url == f"{drive.API}/files" and metodo == "POST":
            return Resposta(200, {"id": self.criar(json, None)})
        if url == f"{drive.API}/files":
            vivos = {k: v for k, v in self.itens.items() if not v["trashed"]}
            if "appProperties" in params["q"]:
                achados = [k for k, v in vivos.items() if v.get("appProperties", {}).get("vida", "-") in params["q"]]
            else:
                achados = [k for k, v in vivos.items() if f"'{v.get('parents', ['-'])[0]}' in parents" in params["q"]]
            return Resposta(200, {"files": [{"id": k, "name": self.itens[k]["name"]} for k in achados]})
        item = self.itens.get(url.rsplit("/", 1)[1])
        if item is None:
            return Resposta(404, {})
        if metodo == "DELETE":
            del self.itens[url.rsplit("/", 1)[1]]
        elif metodo == "PATCH":
            item.update(json)
        elif params.get("alt") == "media":
            return Resposta(200, content=item["conteudo"])
        return Resposta(200, {"trashed": item["trashed"]})

    def criar(self, dados, conteudo):
        self.n += 1
        self.itens[f"id{self.n}"] = {**dados, "conteudo": conteudo, "trashed": False}
        return f"id{self.n}"

    def caminho(self, chave):
        item = self.itens[chave]
        acima = item.get("parents")
        return (self.caminho(acima[0]) + "/" if acima else "") + item["name"]

    def enviados(self):
        return {self.caminho(k): v for k, v in self.itens.items() if v["conteudo"] is not None}


@override_settings(GOOGLE_CLIENT_ID="id", GOOGLE_CLIENT_SECRET="segredo")
class DriveTest(TestCase):
    def setUp(self):
        self.google = GoogleFalso()
        falso = patch("nucleo.drive._http", side_effect=self.google)
        falso.start()
        self.addCleanup(falso.stop)
        self.client = APIClient()
        self.client.force_login(Usuario.objects.create_user("diego", password="x"))
        self.exame = Exame.objects.create(nome="Raio X", situacao="realizado", data_realizacao="2025-03-01")

    def test_foto_de_perfil(self):
        pessoa = self.client.post("/api/pessoas", {"nome": "Ana"}, format="json").data
        self.assertIsNone(pessoa["foto"])
        rota = f"/api/pessoas/{pessoa['id']}"
        enviar = lambda conteudo: self.enviar(conteudo, "perfil.jpg", "perfil", "pessoa", pessoa["id"])
        self.assertEqual(enviar(PDF).status_code, 400)
        primeira = enviar(foto(480, 480)).data["id"]
        self.assertEqual(str(self.client.get(rota).data["foto"]), primeira)
        # A nova substitui a anterior, também na lista.
        segunda = enviar(foto(480, 480)).data["id"]
        self.assertEqual(str(self.client.get("/api/pessoas").data[0]["foto"]), segunda)
        self.assertFalse(Arquivo.objects.filter(pk=primeira).exists())
        self.client.delete(f"/api/arquivos/{segunda}")
        self.assertIsNone(self.client.get(rota).data["foto"])
        enviar(foto(480, 480))
        self.client.delete(rota)
        self.assertFalse(Arquivo.objects.filter(dono_tipo="pessoa").exists())

    def enviar(self, conteudo=PDF, nome="pedido.pdf", papel="pedido", tipo="exame", dono=None):
        return self.client.post(
            "/api/arquivos",
            {"dono_tipo": tipo, "dono_id": str(dono or self.exame.pk), "papel": papel,
             "arquivo": SimpleUploadedFile(nome, conteudo)},
            format="multipart",
        )

    def conectar(self, **extra):
        url = self.client.post("/api/google/conectar").data["url"]
        estado = parse_qs(urlparse(url).query)["state"][0]
        r = self.client.get("/api/google/retorno", {"code": "c", "state": estado, **extra})
        return r["Location"].split("google=")[1]

    # ---- conexão

    def test_autorizacao(self):
        q = parse_qs(urlparse(self.client.post("/api/google/conectar").data["url"]).query)
        self.assertEqual((q["scope"], q["access_type"]), ([drive.ESCOPO], ["offline"]))
        self.assertEqual(q["redirect_uri"], ["http://localhost:5173/api/google/retorno"])
        self.assertEqual(self.conectar(), "conectado")
        conexao = ConexaoGoogle.objects.get()
        self.assertEqual(conexao.email, "eu@example.com")
        self.assertNotIn("longo", conexao.token)
        self.assertEqual(drive.Drive(conexao).token_longo(), "longo")
        sistema = json.dumps(self.client.get("/api/sistema").json())
        self.assertNotIn(conexao.token, sistema)

    def test_autorizacao_recusada_ou_forjada(self):
        self.assertEqual(self.conectar(state="outro"), "cancelado")
        self.assertEqual(self.conectar(code=""), "cancelado")
        r = self.client.get("/api/google/retorno", {"code": "c", "state": ""})
        self.assertIn("cancelado", r["Location"])
        self.google.escopo = "openid"
        self.assertEqual(self.conectar(), "permissao")
        self.google.escopo = drive.ESCOPO
        self.google.api_desativada = True
        self.assertEqual(self.conectar(), "api")
        self.google.api_desativada = False
        for erro, motivo in (("invalid_client", "credencial"), ("invalid_grant", "erro")):
            self.google.erro_token = erro
            with self.assertLogs("nucleo.drive", "WARNING") as log:
                self.assertEqual(self.conectar(), motivo)
            self.assertIn(erro, log.output[0])
            self.assertNotIn("segredo", log.output[0])
        self.google.erro_token = None
        self.google.fora_do_ar = True
        self.assertEqual(self.conectar(), "conexao")
        self.google.fora_do_ar = False
        self.assertFalse(ConexaoGoogle.objects.exists())

    def test_nao_troca_de_conta_com_arquivos_na_anterior(self):
        self.conectar()
        self.enviar()
        rodada()
        self.google.email = "outra@example.com"
        self.assertEqual(self.conectar(), "outra-conta")
        self.assertEqual(ConexaoGoogle.objects.get().email, "eu@example.com")

    def test_acesso_revogado_vira_aviso_e_nada_se_perde(self):
        self.conectar()
        self.google.revogado = True
        ident = self.enviar().data["id"]
        rodada()
        sistema = self.client.get("/api/sistema").data
        self.assertEqual(sistema["google"]["situacao"], "revogado")
        self.assertIn("venceu", sistema["avisos"][0])
        self.assertEqual(self.client.get(f"/api/arquivos/{ident}/conteudo").content, PDF)
        self.google.revogado = False
        self.assertEqual(self.conectar(), "conectado")
        rodada()
        self.assertEqual(Arquivo.objects.get().situacao, "no_drive")

    def test_exige_login(self):
        ident = self.enviar().data["id"]
        for metodo, rota in (
            ("get", "arquivos"), ("post", "arquivos"), ("delete", f"arquivos/{ident}"),
            ("get", f"arquivos/{ident}/conteudo"), ("get", f"arquivos/{ident}/miniatura"),
            ("get", "sistema"), ("post", "google/conectar"), ("get", "google/retorno"),
            ("post", "google/desconectar"), ("post", "backup/chave"), ("post", "backup/agora"),
        ):
            self.assertEqual(getattr(APIClient(), metodo)(f"/api/{rota}").status_code, 401, rota)

    # ---- arquivos

    def test_sem_drive_o_arquivo_fica_no_app(self):
        r = self.enviar()
        self.assertEqual((r.status_code, r.data["situacao"]), (201, "local"))
        aberto = self.client.get(f"/api/arquivos/{r.data['id']}/conteudo")
        self.assertEqual((aberto.content, aberto["Content-Type"]), (PDF, "application/pdf"))
        self.assertEqual(aberto["Cache-Control"], "no-store")
        rodada()
        self.assertEqual(Arquivo.objects.get().situacao, "local")

    def test_envio_organiza_em_pastas_e_libera_o_banco(self):
        self.conectar()
        ident = self.enviar().data["id"]
        self.enviar(nome="outro.pdf")
        rodada()
        self.assertEqual(
            sorted(self.google.enviados()),
            ["Vida/Saúde/Exames/2025/outro.pdf", "Vida/Saúde/Exames/2025/pedido.pdf"],
        )
        arquivo = Arquivo.objects.get(pk=ident)
        self.assertEqual((arquivo.situacao, arquivo.conteudo), ("no_drive", None))
        self.assertEqual(self.client.get(f"/api/arquivos/{ident}/conteudo").content, PDF)
        exame = self.client.get(f"/api/exames/{self.exame.pk}").data
        self.assertEqual([a["nome"] for a in exame["anexos"]], ["pedido.pdf", "outro.pdf"])

    def test_falha_guarda_e_tenta_de_novo(self):
        self.conectar()
        self.enviar()
        self.google.fora_do_ar = True
        rodada()
        arquivo = Arquivo.objects.get()
        self.assertEqual((bytes(arquivo.conteudo), arquivo.tentativas), (PDF, 1))
        self.google.fora_do_ar = False
        rodada()
        self.assertEqual(self.google.enviados(), {}, "ainda não passou o tempo de espera")
        Arquivo.objects.update(proxima_tentativa=timezone.now())
        rodada()
        self.assertEqual(len(self.google.enviados()), 1)

    def test_resposta_perdida_nao_duplica(self):
        self.conectar()
        self.enviar()
        self.google.perder_resposta = True
        rodada()
        self.assertEqual(Arquivo.objects.get().situacao, "local")
        Arquivo.objects.update(proxima_tentativa=None)
        rodada()
        self.assertEqual(Arquivo.objects.get().situacao, "no_drive")
        self.assertEqual(len(self.google.enviados()), 1)

    def test_arquivo_corrompido_no_caminho_nao_e_aceito(self):
        self.conectar()
        self.enviar()
        self.google.corromper = True
        rodada()
        self.assertEqual(bytes(Arquivo.objects.get().conteudo), PDF)
        self.assertEqual(self.google.enviados(), {})

    def test_exclusao_vai_para_a_lixeira(self):
        self.conectar()
        ident = self.enviar().data["id"]
        rodada()
        self.assertEqual(self.client.delete(f"/api/arquivos/{ident}").status_code, 204)
        self.assertEqual(self.client.get(f"/api/arquivos/{ident}/conteudo").status_code, 404)
        self.assertEqual(self.client.get(f"/api/exames/{self.exame.pk}").data["anexos"], [])
        rodada()
        self.assertFalse(Arquivo.objects.exists())
        self.assertTrue(next(iter(self.google.enviados().values()))["trashed"])

    def test_excluir_o_dono_leva_os_arquivos_para_a_lixeira(self):
        self.conectar()
        outro = Exame.objects.create(nome="Outro")
        self.enviar(nome="fica.pdf", dono=outro.pk)
        self.enviar(nome="vai.pdf")
        rodada()
        self.enviar(nome="nem-chegou-a-ir.pdf")
        # Mesmo com o Google fora do ar, a exclusão é lembrada e concluída depois.
        self.client.delete(f"/api/exames/{self.exame.pk}")
        self.google.fora_do_ar = True
        rodada()
        self.google.fora_do_ar = False
        Arquivo.objects.update(proxima_tentativa=None)
        rodada()
        self.assertEqual([a.nome for a in Arquivo.objects.all()], ["fica.pdf"])
        lixeira = {c.rsplit("/", 1)[1]: i["trashed"] for c, i in self.google.enviados().items()}
        self.assertEqual(lixeira, {"fica.pdf": False, "vai.pdf": True})

    def test_apagado_no_drive_vira_ausente(self):
        self.conectar()
        ident = self.enviar().data["id"]
        rodada()
        self.google.itens = {}
        self.assertEqual(self.client.get(f"/api/arquivos/{ident}/conteudo").status_code, 404)
        self.assertEqual(Arquivo.objects.get().situacao, "ausente")

    def test_pasta_na_lixeira_e_recriada(self):
        self.conectar()
        self.enviar()
        rodada()
        for item in self.google.itens.values():
            item["trashed"] = True
        self.enviar(nome="novo.pdf")
        rodada()
        vivos = [k for k, v in self.google.itens.items() if v["conteudo"] and not v["trashed"]]
        self.assertEqual([self.google.caminho(k) for k in vivos], ["Vida/Saúde/Exames/2025/novo.pdf"])
        pasta = self.google.itens[vivos[0]]["parents"][0]
        self.assertFalse(self.google.itens[pasta]["trashed"])

    def test_foto_tem_miniatura_na_posicao_certa_e_data(self):
        r = self.enviar(foto(orientacao=6), "foto.jpg", "laudo")
        mini = self.client.get(f"/api/arquivos/{r.data['id']}/miniatura")
        self.assertEqual(mini["Content-Type"], "image/jpeg")
        self.assertEqual(Image.open(BytesIO(mini.content)).size, (450, 900))
        self.assertEqual(f"{timezone.localtime(Arquivo.objects.get().data_original):%d/%m/%Y %H:%M}", "06/05/2024 21:30")
        danificada = self.enviar(b"\xff\xd8\xff" + b"0" * 50, "ruim.jpg")
        self.assertEqual(danificada.status_code, 201)
        self.assertEqual(self.client.get(f"/api/arquivos/{danificada.data['id']}/miniatura").status_code, 404)

    def test_recusas(self):
        self.assertEqual(self.enviar(b"<html><script>").status_code, 400)
        self.assertEqual(self.enviar(b"").status_code, 400)
        self.assertEqual(self.enviar(papel="outro").status_code, 400)
        self.assertEqual(self.enviar(tipo="usuario").status_code, 400)
        self.assertEqual(self.enviar(dono="00000000-0000-0000-0000-000000000000").status_code, 404)
        with patch("nucleo.arquivos.TAMANHO_MAXIMO", 5):
            self.assertEqual(self.enviar().status_code, 400)
        self.assertFalse(Arquivo.objects.exists())

    # ---- backup

    def preparar_backup(self):
        self.conectar()
        privada = self.client.post("/api/backup/chave").data["chave_privada"]
        for alvo, retorno in (("suportado", True),):
            troca = patch(f"nucleo.copia.{alvo}", return_value=retorno)
            troca.start()
            self.addCleanup(troca.stop)
        exportar = patch("nucleo.copia.exportar_banco", side_effect=lambda d: d.write_bytes(b"DUMP"))
        exportar.start()
        self.addCleanup(exportar.stop)
        return privada

    def test_backup_so_abre_com_a_chave_privada(self):
        privada = self.preparar_backup()
        self.assertTrue(privada.startswith("AGE-SECRET-KEY-"))
        self.assertNotIn(privada, str(ChaveBackup.objects.values()))
        self.assertEqual(self.client.post("/api/backup/chave").status_code, 400)
        self.assertEqual(self.client.post("/api/backup/agora").status_code, 202)
        rodada()
        [(caminho, item)] = self.google.enviados().items()
        self.assertRegex(caminho, r"^Vida/Backups/vida-.*\.dump\.age$")
        self.assertNotIn(b"DUMP", item["conteudo"])
        with TemporaryDirectory() as pasta:
            p = Path(pasta)
            (p / "c.age").write_bytes(item["conteudo"])
            (p / "chave.txt").write_text(f"# minha chave\n{privada}\n")
            call_command("abrir_backup", p / "c.age", p / "chave.txt", p / "x.dump", stdout=open(p / "saida", "w"))
            self.assertEqual((p / "x.dump").read_bytes(), b"DUMP")
        outra = pyrage.x25519.Identity.generate()
        with self.assertRaises(pyrage.DecryptError):
            pyrage.decrypt(item["conteudo"], [outra])

    def test_backup_diario_uma_vez_e_repete_apos_falha(self):
        self.preparar_backup()
        agora = timezone.localtime().replace(hour=4)
        with patch("nucleo.copia.agora_local", return_value=agora):
            self.assertTrue(copia.esta_na_hora())
            self.google.fora_do_ar = True
            rodada()
            self.assertEqual(Backup.objects.get().situacao, "falhou")
            Backup.objects.update(criado_em=agora - timedelta(minutes=10))
            self.assertFalse(copia.esta_na_hora())
            Backup.objects.update(criado_em=agora - timedelta(minutes=40))
            self.google.fora_do_ar = False
            rodada()
            Backup.objects.filter(situacao="concluido").update(criado_em=agora)
            self.assertEqual(Backup.objects.filter(situacao="concluido").count(), 1)
            self.assertFalse(copia.esta_na_hora())
        with patch("nucleo.copia.agora_local", return_value=agora.replace(hour=2) + timedelta(days=1)):
            self.assertFalse(copia.esta_na_hora())
        with patch("nucleo.copia.agora_local", return_value=agora + timedelta(days=1)):
            self.assertTrue(copia.esta_na_hora())

    def test_backup_apaga_so_as_copias_antigas(self):
        self.preparar_backup()
        servico = drive.atual()
        pasta = servico.pasta(copia.PASTA)
        for nome in ("vida-2020-01-01-030000.dump.age", "vida-2020-01-02-030000.dump.age", "meu.txt"):
            self.google.criar({"name": nome, "parents": [pasta]}, b"1")
        with patch("nucleo.copia.copias_a_manter", side_effect=lambda n: {max(n)} | {"vida-2020-01-02-030000.dump.age"}):
            copia.executar(servico)
        nomes = {c.rsplit("/", 1)[1] for c in self.google.enviados()}
        self.assertNotIn("vida-2020-01-01-030000.dump.age", nomes)
        self.assertLessEqual({"vida-2020-01-02-030000.dump.age", "meu.txt"}, nomes)

    def test_avisos_de_backup(self):
        with patch("nucleo.copia.suportado", return_value=True):
            avisos = self.client.get("/api/sistema").data["avisos"]
            self.assertIn("não está configurado", avisos[0])
            self.preparar_backup()
            self.assertEqual(self.client.get("/api/sistema").data["avisos"], [])
            ChaveBackup.objects.update(criado_em=timezone.now() - timedelta(days=5))
            self.assertIn("dois dias", self.client.get("/api/sistema").data["avisos"][0])
            Backup.objects.create(situacao="concluido")
            self.assertEqual(self.client.get("/api/sistema").data["avisos"], [])
