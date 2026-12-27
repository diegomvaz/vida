import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from nucleo import demonstracao
from nucleo.models import Pessoa, Usuario
from tarefas.models import Tarefa


class DemonstracaoTest(TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        temporaria = tempfile.TemporaryDirectory(prefix="vida-demo-", ignore_cleanup_errors=True)
        cls.addClassCleanup(temporaria.cleanup)
        cls.pasta = Path(temporaria.name)
        cls.enterClassContext(override_settings(DEMO=True, PASTA_DEMO=cls.pasta))
        with demonstracao.banco(cls.pasta / "base.sqlite3"):
            call_command("migrate", verbosity=0)

    def setUp(self):
        demonstracao._usos.clear()
        for copia in self.pasta.glob("copia-*"):
            copia.unlink()

    def visitante(self):
        cliente = APIClient()
        self.assertEqual(cliente.post("/api/demonstracao").status_code, 200)
        return cliente

    def test_cada_visitante_tem_a_propria_copia(self):
        Pessoa.objects.create(nome="Pessoa do banco de verdade")
        um, outro = self.visitante(), self.visitante()
        self.assertEqual(um.get("/api/sessao").data["usuario"], "visitante")
        antes = len(outro.get("/api/tarefas").data)
        self.assertGreater(antes, 20)
        self.assertEqual(um.post("/api/tarefas", {"titulo": "Só minha"}).status_code, 201)
        self.assertEqual(len(um.get("/api/tarefas").data), antes + 1)
        self.assertEqual(len(outro.get("/api/tarefas").data), antes)
        self.assertNotIn("Pessoa do banco de verdade", str(um.get("/api/pessoas").data))
        # Nada foi gravado no banco comum.
        self.assertFalse(Tarefa.objects.exists() or Usuario.objects.exists())

    def test_recomecar_descarta_a_copia_anterior(self):
        cliente = self.visitante()
        cliente.post("/api/tarefas", {"titulo": "Some depois"})
        self.assertEqual(cliente.post("/api/demonstracao").status_code, 200)
        self.assertNotIn("Some depois", str(cliente.get("/api/tarefas").data))
        self.assertEqual(len(list(self.pasta.glob("copia-*"))), 1)

    def test_sem_copia_nao_entra(self):
        cliente = self.visitante()
        alheio = APIClient()
        alheio.cookies["sessionid"] = cliente.cookies["sessionid"].value
        for codigo in ("", "../base", "0" * 32):
            alheio.cookies["demonstracao"] = codigo
            self.assertEqual(alheio.get("/api/tarefas").status_code, 401, codigo)
            sessao = alheio.get("/api/sessao").data
            self.assertEqual((sessao["autenticado"], sessao["demonstracao"]), (False, True))

    def test_o_que_fica_desligado(self):
        cliente = self.visitante()
        for rota in ("entrar", "arquivos", "envios", "google/conectar", "backup/chave", "backup/agora"):
            self.assertEqual(cliente.post(f"/api/{rota}", {}).status_code, 403, rota)
        self.assertEqual(cliente.get("/api/google/retorno").status_code, 403)
        enorme = {"titulo": "x", "detalhes": "x" * demonstracao.TAMANHO_DO_PEDIDO}
        self.assertEqual(cliente.post("/api/tarefas", enorme).status_code, 413)
        self.assertEqual(APIClient(enforce_csrf_checks=True).post("/api/demonstracao").status_code, 403)

    def test_limites(self):
        cliente = self.visitante()
        copia = next(self.pasta.glob("copia-*"))
        vencida = self.pasta / f"copia-{'a' * 32}.sqlite3"
        vencida.touch()
        velho = time.time() - demonstracao.VALIDADE - 60
        os.utime(vencida, (velho, velho))
        with patch.object(demonstracao, "MAXIMO_DE_COPIAS", 1):
            self.visitante()
        self.assertFalse(vencida.exists() or copia.exists())
        self.assertEqual(cliente.get("/api/tarefas").status_code, 401)

    def test_limite_de_entradas_e_de_pedidos(self):
        cliente = self.visitante()
        with patch.object(demonstracao, "ENTRADAS", (1, 60)):
            self.assertEqual(APIClient().post("/api/demonstracao").status_code, 429)
            outro_ip = {"HTTP_X_FORWARDED_FOR": "10.0.0.9"}
            self.assertEqual(APIClient().post("/api/demonstracao", **outro_ip).status_code, 200)
        for limite in ("POR_VISITANTE", "POR_ENDERECO"):
            demonstracao._usos.clear()
            with patch.object(demonstracao, limite, (2, 60)):
                respostas = [cliente.get("/api/tarefas").status_code for _ in range(3)]
            self.assertEqual(respostas, [200, 200, 429], limite)

    def test_a_limpeza_poupa_quem_esta_navegando(self):
        ativo, parado = self.visitante(), self.visitante()
        for copia in self.pasta.glob("copia-*"):
            os.utime(copia, (time.time() - 3600,) * 2)
        self.assertEqual(ativo.get("/api/sessao").status_code, 200)
        with patch.object(demonstracao, "MAXIMO_DE_COPIAS", 2):
            self.visitante()
        self.assertEqual(ativo.get("/api/tarefas").status_code, 200)
        self.assertEqual(parado.get("/api/tarefas").status_code, 401)

    def test_gera_uma_chave_so_para_todos_os_processos(self):
        ambiente = {**os.environ, "DEMO": "true", "DEBUG": "false", "SECRET_KEY": "",
                    "DATABASE_URL": "", "PASTA_DEMO": str(self.pasta)}
        codigo = "from vida.settings import SECRET_KEY; print(SECRET_KEY)"
        chaves = [subprocess.run([sys.executable, "-c", codigo], cwd=settings.BASE_DIR,
                                 env=ambiente, capture_output=True, check=True).stdout.strip()
                  for _ in range(2)]
        self.assertGreater(len(chaves[0]), 50)
        self.assertEqual(*chaves)

    def test_nao_aceita_o_banco_de_verdade(self):
        ambiente = {**os.environ, "DEMO": "true", "SECRET_KEY": "x", "PASTA_DEMO": str(self.pasta),
                    "DATABASE_URL": "postgres://vida@localhost/vida"}
        saida = subprocess.run([sys.executable, "manage.py", "check"], cwd=settings.BASE_DIR,
                               env=ambiente, capture_output=True)
        self.assertIn(b"defina DATABASE_URL", saida.stderr)
        self.assertNotEqual(saida.returncode, 0)


class SemDemonstracaoTest(TestCase):
    def test_desligada_nao_existe(self):
        self.assertEqual(APIClient().post("/api/demonstracao").status_code, 404)
        self.assertFalse(APIClient().get("/api/sessao").data["demonstracao"])
