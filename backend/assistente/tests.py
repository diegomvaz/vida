import json
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from nucleo.models import Local, Pessoa

from . import claude, formulario


def resposta(registro, mensagem="Pronto.", anexar=(), parou="end_turn"):
    texto = json.dumps({"mensagem": mensagem, "registro": registro, "anexar": list(anexar)})
    return SimpleNamespace(
        model="teste", stop_reason=parou, content=[SimpleNamespace(type="text", text=texto)],
        usage=SimpleNamespace(
            input_tokens=1, output_tokens=1, cache_read_input_tokens=0, cache_creation_input_tokens=0
        ),
    )


def tarefa(**campos):
    return {
        "tipo": "tarefa", "titulo": "Comprar pão", "detalhes": "", "itens": ["Pão", " "],
        "proximo_prazo": "2027-01-05", "prioridade": "normal", "area": "", "pessoas": [],
        "repeticao": {"modo": "nenhuma", "intervalo": 1, "dias": [], "unidade": "dias"}, **campos,
    }


def recordacao(**campos):
    return {
        "tipo": "recordacao", "titulo": "Jantar", "grupo": "restaurante", "inicio": "ontem",
        "inicio_precisao": "dia", "fim": None, "fim_precisao": "dia", "pessoas": [], "locais": [],
        "relato": "", "classificacao": "", "links": [], "detalhes": [], **campos,
    }


@override_settings(ASSISTENTE=True, ANTHROPIC_API_KEY="teste")
class AssistenteTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(get_user_model().objects.create_user("eu"))
        remendo = patch("assistente.claude.anthropic.Anthropic")
        self.criar = remendo.start().return_value.beta.messages.create
        self.addCleanup(remendo.stop)

    def sugerir(self, **dados):
        return self.api.post("/api/assistente/sugerir", dados, format="multipart")

    def enviado(self):
        return self.criar.call_args.kwargs["messages"][0]["content"]

    def test_a_sugestao_de_tarefa_pode_ser_salva(self):
        self.criar.return_value = resposta(
            tarefa(repeticao={"modo": "semanal", "intervalo": 1, "dias": [3, 1, 9], "unidade": "dias"})
        )
        r = self.sugerir(texto="comprar pão")
        self.assertEqual(r.status_code, 200, r.content)
        dados = r.data["dados"]
        self.assertEqual(dados["itens"], [{"texto": "Pão", "feito": False}])
        self.assertEqual(dados["area"], "outras")
        self.assertEqual(dados["regra_repeticao"]["dias_semana"], [1, 3])
        salva = self.api.post("/api/tarefas", dados, format="json")
        self.assertEqual(salva.status_code, 201, salva.content)
        self.assertEqual(len(salva.data["itens"]), 1)

    def test_acha_pessoas_e_locais_sem_enviar_o_cadastro(self):
        ana = Pessoa.objects.create(nome="Ana Souza")
        Pessoa.objects.create(nome="Zé Lima")
        Pessoa.objects.create(nome="Zé Prado")
        praia = Local.objects.create(nome="Praia do Forte")
        self.criar.return_value = resposta(
            recordacao(pessoas=["ana", "Zé", "Ana"], locais=["praia do forte", "Praia"],
                       links=["javascript:alert(1)", "https://exemplo.com"])
        )
        r = self.sugerir(texto="jantar com a ana e o zé")
        self.assertEqual(r.data["dados"]["pessoas"], [str(ana.pk), {"novo": "Zé"}])
        self.assertEqual(r.data["dados"]["locais"], [str(praia.pk), {"novo": "Praia"}])
        self.assertEqual(r.data["dados"]["links"], ["https://exemplo.com"])
        # Uma data que não é data fica de fora, e vale a do formulário.
        self.assertNotIn("inicio", r.data["dados"])
        self.assertNotIn("Souza", json.dumps(self.criar.call_args.kwargs, ensure_ascii=False))

    def test_a_foto_vai_menor_e_so_o_que_o_app_guarda_e_anexado(self):
        saida = BytesIO()
        Image.new("RGB", (3000, 1500)).save(saida, "PNG")
        self.criar.return_value = resposta(recordacao(), anexar=[1, 2, 7])
        r = self.sugerir(arquivos=[
            SimpleUploadedFile("f.png", saida.getvalue(), "image/png"),
            SimpleUploadedFile("n.txt", "olá".encode(), "text/plain"),
        ])
        self.assertEqual(r.data["anexar"], [0])
        imagem = self.enviado()[1]["source"]
        self.assertEqual(imagem["media_type"], "image/jpeg")
        self.assertEqual(Image.open(BytesIO(claude.base64.b64decode(imagem["data"]))).size, (2000, 1000))
        self.assertIn("olá", self.enviado()[2]["text"])

    def test_a_mudanca_parte_do_rascunho(self):
        ana = Pessoa.objects.create(nome="Ana Souza")
        self.criar.return_value = resposta(tarefa())
        rascunho = {"tipo": "tarefa", "dados": {"titulo": "Mudei", "pessoas": [str(ana.pk)], "x": 1}, "anexar": [0]}
        r = self.sugerir(texto="a", rascunho=json.dumps(rascunho), pedidos=json.dumps(["um", "dois"]))
        self.assertEqual(r.status_code, 200, r.content)
        texto = self.enviado()[-1]["text"]
        for trecho in ("Mudei", "Ana Souza", "- um", "Mudança pedida agora:\ndois", '"anexar": [1]'):
            self.assertIn(trecho, texto)
        self.assertNotIn(str(ana.pk), texto)

    def test_nada_a_montar(self):
        self.criar.return_value = resposta({"tipo": "nenhum"}, "Não entendi.")
        self.assertIsNone(self.sugerir(texto="??").data["tipo"])

    def test_falhas_viram_mensagem(self):
        self.criar.return_value = resposta(tarefa(), parou="max_tokens")
        self.assertEqual(self.sugerir(texto="a").status_code, 503)
        self.criar.side_effect = claude.anthropic.APIConnectionError(request=None)
        self.assertIn("falar com a IA", self.sugerir(texto="a").data["detail"])

    def test_recusa_o_que_nao_le(self):
        self.assertEqual(self.sugerir().status_code, 400)
        self.assertEqual(self.sugerir(texto="a", rascunho="{").status_code, 400)
        video = SimpleUploadedFile("v.mp4", b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 50, "video/mp4")
        self.assertIn("v.mp4", self.sugerir(arquivos=[video]).data["detail"])
        self.criar.assert_not_called()

    def test_precisa_de_chave_e_de_login(self):
        with override_settings(ASSISTENTE=False):
            self.assertEqual(self.sugerir(texto="a").status_code, 403)
        self.assertIn(APIClient().post("/api/assistente/sugerir").status_code, (401, 403))
        self.criar.assert_not_called()

    def test_cada_tipo_tem_leitor_e_campos(self):
        from .esquema import REGISTROS

        self.assertEqual(set(REGISTROS) - {"nenhum"}, set(formulario.LEITORES))
        self.assertEqual(set(formulario.CAMPOS), set(formulario.LEITORES))
