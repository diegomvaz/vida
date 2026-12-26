import time
from datetime import datetime, timedelta

from django.test import SimpleTestCase, TestCase, override_settings
from django_otp.oath import TOTP
from django_otp.plugins.otp_totp.models import TOTPDevice
from rest_framework.test import APIClient

from .management.commands.backup import copias_a_manter
from .models import Local, Pessoa, Usuario

SENHA = "uma-senha-bem-longa"


def codigo_de(dispositivo, passo=0):
    totp = TOTP(dispositivo.bin_key, dispositivo.step, dispositivo.t0, dispositivo.digits)
    totp.time = time.time() + passo * dispositivo.step
    return f"{totp.token():06d}"


class EntradaTest(TestCase):
    def setUp(self):
        self.usuario = Usuario.objects.create_user("diego", password=SENHA)
        self.client = APIClient()

    def entrar(self, senha=SENHA, codigo="", **extra):
        return self.client.post(
            "/api/entrar", {"usuario": "diego", "senha": senha, "codigo": codigo}, **extra
        )

    def autenticado(self):
        return self.client.get("/api/sessao").data["autenticado"]

    def configurar(self):
        self.assertEqual(self.entrar().data["etapa"], "configurar")
        dispositivo = TOTPDevice.objects.get(user=self.usuario)
        return dispositivo, self.entrar(codigo=codigo_de(dispositivo))

    def test_primeiro_acesso_exige_configurar_o_segundo_fator(self):
        self.assertIn("otpauth://", self.entrar().data["uri"])
        self.assertFalse(self.autenticado())
        _, resposta = self.configurar()
        self.assertEqual(len(resposta.data["codigos_reserva"]), 8)
        self.assertTrue(self.autenticado())

    def test_depois_de_configurado_pede_codigo_e_nao_revela_o_segredo(self):
        dispositivo, _ = self.configurar()
        self.client.post("/api/sair")
        resposta = self.entrar()
        self.assertEqual(resposta.data, {"etapa": "codigo"})
        self.assertFalse(self.autenticado())
        self.assertEqual(self.entrar(codigo=codigo_de(dispositivo, 1)).data["etapa"], "pronto")
        self.assertTrue(self.autenticado())

    def test_codigo_de_reserva_vale_uma_vez(self):
        _, resposta = self.configurar()
        reserva = resposta.data["codigos_reserva"][0]
        self.client.post("/api/sair")
        self.assertEqual(self.entrar(codigo=reserva).data["etapa"], "pronto")
        self.client.post("/api/sair")
        self.assertEqual(self.entrar(codigo=reserva).status_code, 400)

    def test_limite_de_tentativas_por_endereco_real(self):
        for i in range(5):
            r = self.entrar(senha="errada", HTTP_X_FORWARDED_FOR=f"9.9.9.{i}, 10.0.0.1")
            self.assertEqual(r.status_code, 400)
        self.assertEqual(self.entrar(HTTP_X_FORWARDED_FOR="10.0.0.1").status_code, 429)
        self.assertEqual(self.entrar(HTTP_X_FORWARDED_FOR="10.0.0.2").status_code, 200)

    def test_codigo_fixo_so_vale_para_o_admin_de_teste_com_debug(self):
        Usuario.objects.create_user("admin", password="admin")
        dados = {"usuario": "admin", "senha": "admin", "codigo": "123456"}
        self.assertEqual(self.client.post("/api/entrar", dados).status_code, 400)
        with override_settings(DEBUG=True):
            self.assertEqual(self.entrar(codigo="123456").status_code, 400)
            self.assertFalse(self.autenticado())
            self.assertEqual(self.client.post("/api/entrar", dados).data["etapa"], "pronto")
        self.assertTrue(self.autenticado())

    def test_entrada_exige_csrf(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.assertEqual(self.entrar().status_code, 403)
        self.client.get("/api/sessao")
        token = self.client.cookies["csrftoken"].value
        self.assertEqual(self.entrar(HTTP_X_CSRFTOKEN=token).status_code, 200)


class AcessoTest(TestCase):
    def test_api_exige_login(self):
        for rota in ("hoje", "tarefas", "pessoas", "locais"):
            self.assertEqual(self.client.get(f"/api/{rota}").status_code, 401, rota)
        self.assertEqual(self.client.post("/api/sair").status_code, 401)

    def test_saude_app_e_publica_e_buscadores_bloqueados(self):
        resposta = self.client.get("/saude-app")
        self.assertEqual(resposta.content, b"ok")
        self.assertIn("noindex", resposta["X-Robots-Tag"])

    @override_settings(SECURE_SSL_REDIRECT=True)
    def test_http_redireciona_para_https(self):
        self.assertEqual(self.client.get("/api/hoje").status_code, 301)


class CadastrosTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password=SENHA))

    def test_pessoa_e_local_so_com_nome(self):
        self.assertEqual(self.client.post("/api/pessoas", {"nome": "Ana"}).status_code, 201)
        self.assertEqual(self.client.post("/api/locais", {"nome": "MASP"}).status_code, 201)
        self.assertEqual((Pessoa.objects.count(), Local.objects.count()), (1, 1))

    def test_local_com_bairro_aparece_na_busca(self):
        self.client.post("/api/locais", {"nome": "Bistrô", "bairro": "Pinheiros", "cidade": "São Paulo"})
        grupos = self.client.post("/api/busca", {"q": "pinheiros"}).data
        self.assertEqual(grupos[0]["itens"][0]["detalhe"], "Pinheiros, São Paulo")

    def test_aniversario(self):
        def criar(dia, mes, ano=None):
            dados = {"nome": "Ana", "aniversario_dia": dia, "aniversario_mes": mes}
            return self.client.post("/api/pessoas", {**dados, "aniversario_ano": ano}).status_code

        self.assertEqual(criar(29, 2), 201)
        self.assertEqual(criar(29, 2, 1991), 400)
        self.assertEqual(criar(31, 4), 400)
        self.assertEqual(criar(10, None), 400)
        self.assertEqual(criar(10, 13), 400)

    def test_edicao_parcial_valida_com_os_dados_atuais(self):
        ana = Pessoa.objects.create(nome="Ana", aniversario_dia=31, aniversario_mes=1)
        r = self.client.patch(f"/api/pessoas/{ana.pk}", {"aniversario_mes": 2})
        self.assertEqual(r.status_code, 400)


class RetencaoTest(SimpleTestCase):
    def test_7_diarias_4_semanais_12_mensais(self):
        inicio = datetime(2027, 1, 1, 3)
        nomes = [f"vida-{inicio + timedelta(days=i):%Y-%m-%d-%H%M%S}.dump.age" for i in range(500)]
        manter = copias_a_manter(nomes + ["outro.txt"])
        self.assertTrue(set(nomes[-7:]) <= manter)
        self.assertNotIn("outro.txt", manter)
        self.assertEqual(len({n[5:12] for n in manter}), 12)
        self.assertLessEqual(len(manter), 7 + 4 + 12)

    def test_aplicada_todo_dia_ainda_preserva_12_meses(self):
        guardadas = set()
        for i in range(500):
            dia = datetime(2027, 1, 1, 3) + timedelta(days=i)
            guardadas.add(f"vida-{dia:%Y-%m-%d-%H%M%S}.dump.age")
            guardadas = copias_a_manter(guardadas)
        self.assertEqual(len({n[5:12] for n in guardadas}), 12)
