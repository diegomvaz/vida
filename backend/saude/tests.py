from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from nucleo.models import Local, Pessoa, Usuario

from .models import AnexoExame, Profissional
from .numeros import NumeroAmbiguo, ler_numero


JPEG = b"\xff\xd8\xff\xe0" + b"0" * 40


class NumerosTest(SimpleTestCase):
    def test_leitura(self):
        for texto, valor in {
            "5,4": "5.4", "5.4": "5.4", "250": "250", "1.234,5": "1234.5", "1.250.000": "1250000",
            "-2,1": "-2.1", "0,001": "0.001",
        }.items():
            self.assertEqual(ler_numero(texto), Decimal(valor), texto)
        for texto in ("não reagente", "< 0,5", "", "1,2,3"):
            self.assertIsNone(ler_numero(texto))
        for texto in ("1.234", "250.000"):
            with self.assertRaises(NumeroAmbiguo):
                ler_numero(texto)


class SaudeTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))
        self.clinica = Local.objects.create(nome="Clínica")
        self.medica = Profissional.objects.create(
            pessoa=Pessoa.objects.create(nome="Dra. Lia"), local=self.clinica
        )

    def criar(self, rota, status=201, **dados):
        r = self.client.post(f"/api/{rota}", dados)
        self.assertEqual(r.status_code, status, getattr(r, "data", r))
        return r.data

    def consulta(self, **extra):
        return self.criar(
            "consultas", profissional=str(self.medica.pk), data_hora="2027-01-10T09:00", **extra
        )

    def exame(self, dia, valor, unidade="mg/dL", **extra):
        resultado = {"marcador": "Glicose", "valor": valor, "unidade": unidade, **extra}
        return self.criar(
            "exames", nome="Sangue", situacao="com_resultado", data_realizacao=dia,
            resultados=[resultado],
        )

    def test_refeicao_favorita_repete_com_um_toque(self):
        r = self.criar("refeicoes", descricao="Arroz e feijão", favorita=True)
        nova = self.criar(f"refeicoes/{r['id']}/repetir")
        self.assertEqual((nova["descricao"], nova["favorita"]), ("Arroz e feijão", False))
        self.assertEqual(len(self.client.get("/api/refeicoes/favoritas").data), 1)

    def test_atividade_com_series(self):
        series = [{"exercicio": "Supino", "repeticoes": 10, "carga_kg": "40"},
                  {"exercicio": "Remada", "repeticoes": 12, "carga_kg": None}]
        a = self.criar("atividades", modalidade="Musculação", series=series)
        self.assertEqual([s["exercicio"] for s in a["series"]], ["Supino", "Remada"])
        rota = f"/api/atividades/{a['id']}"
        r = self.client.patch(rota, {"esforco": 3})
        self.assertEqual(len(r.data["series"]), 2)
        r = self.client.patch(rota, {"series": series[1:]})
        self.assertEqual([s["exercicio"] for s in r.data["series"]], ["Remada"])
        self.assertNotIn("duracao_min", r.data)
        self.criar("atividades", 400)

    def test_filtro_por_periodo(self):
        for dia in ("09", "10", "11"):
            self.criar("refeicoes", descricao=dia, data_hora=f"2027-01-{dia}T23:30")
        r = self.client.get("/api/refeicoes?de=2027-01-10&ate=2027-01-10").data
        self.assertEqual([x["descricao"] for x in r], ["10"])
        self.assertEqual(self.client.get("/api/refeicoes?de=2027-13-01").status_code, 400)
        self.assertEqual(self.client.get("/api/consultas?profissional=x").status_code, 400)

    def test_consulta_usa_o_local_do_profissional(self):
        c = self.consulta(perguntas=[{"texto": "Posso correr?"}])
        self.assertEqual(c["local_nome"], "Clínica")
        self.assertEqual(c["perguntas"], [{"texto": "Posso correr?", "respondida": False}])
        r = self.client.patch(f"/api/consultas/{c['id']}", {"perguntas": [{"x": 1}]})
        self.assertEqual(r.status_code, 400)

    def test_retorno_gera_tarefa_ligada_uma_vez(self):
        c = self.consulta()
        self.criar(f"consultas/{c['id']}/gerar-tarefa", 400)
        self.client.patch(f"/api/consultas/{c['id']}", {"retorno_previsto": "2090-06-30"})
        t = self.criar(f"consultas/{c['id']}/gerar-tarefa")
        self.assertEqual(t["proximo_prazo"], "2090-06-16")
        self.assertEqual(t["origem"]["rota"], f"/saude/consultas/{c['id']}")
        self.criar(f"consultas/{c['id']}/gerar-tarefa", 400)
        self.assertEqual(len(self.client.get(f"/api/tarefas?origem={c['id']}").data), 1)
        self.client.delete(f"/api/consultas/{c['id']}")
        self.assertIsNone(self.client.get(f"/api/tarefas/{t['id']}").data["origem"])

    def test_exame(self):
        self.criar("exames", 400, nome="Raio X", situacao="realizado")
        self.criar("exames", 400, nome="Raio X", situacao="agendado")
        e = self.criar("exames", nome="Raio X")
        self.assertIn("Raio X", self.criar(f"exames/{e['id']}/gerar-tarefa")["titulo"])

    def test_marcadores_nao_misturam_unidades(self):
        self.exame("2027-02-01", "101", referencia_min="70", referencia_max="99")
        self.exame("2026-02-01", "88,5", referencia_max="99")
        self.exame("2027-03-01", "5,1", unidade="mmol/L")
        self.exame("2027-03-01", "normal")
        g = self.client.get("/api/marcadores").data
        self.assertEqual([(x["unidade"], len(x["pontos"])) for x in g], [("mg/dL", 2), ("mmol/L", 1)])
        self.assertEqual([p["valor"] for p in g[0]["pontos"]], [88.5, 101])
        self.assertEqual([p["dentro"] for p in g[0]["pontos"]], [True, False])
        self.assertIsNone(g[1]["pontos"][0]["dentro"])

    def test_valor_ambiguo_e_recusado(self):
        r = self.criar("exames", 400, nome="TSH", resultados=[{"marcador": "TSH", "valor": "1.234"}])
        self.assertIn("ambíguo", str(r))

    def test_exame_avulso_ou_em_varias_consultas(self):
        avulso = self.criar("exames", nome="Tipagem")
        self.assertEqual((avulso["consultas"], avulso["especialidades"]), ([], []))
        proprio = self.criar("exames", nome="PSA", especialidade="Urologia")
        self.assertEqual(proprio["especialidades"], ["Urologia"])

        self.medica.especialidade = "Cardiologia"
        self.medica.save()
        outro = Profissional.objects.create(
            pessoa=Pessoa.objects.create(nome="Dr. Beto"), especialidade="Endocrinologia"
        )
        a = self.consulta()["id"]
        b = self.criar("consultas", profissional=str(outro.pk), data_hora="2027-02-10T09:00")["id"]
        rota = f"/api/exames/{proprio['id']}"
        r = self.client.patch(rota, {"consultas": [a, b]}).data
        self.assertEqual(r["especialidades"], ["Cardiologia", "Endocrinologia"])
        for consulta in (a, b):
            achados = self.client.get(f"/api/exames?consulta={consulta}").data
            self.assertEqual([e["nome"] for e in achados], ["PSA"])
        self.client.delete(f"/api/consultas/{a}")
        self.assertEqual(self.client.get(rota).data["especialidades"], ["Endocrinologia"])
        self.client.delete(f"/api/consultas/{b}")
        self.assertEqual(self.client.get(rota).data["especialidades"], ["Urologia"])

    def enviar(self, exame, conteudo, nome="pedido.pdf", tipo="pedido"):
        return self.client.post(
            f"/api/exames/{exame}/anexos",
            {"tipo": tipo, "arquivo": SimpleUploadedFile(nome, conteudo)},
            format="multipart",
        )

    def test_pedido_do_exame_em_anexo(self):
        exame = self.criar("exames", nome="Raio X")["id"]
        r = self.enviar(exame, b"%PDF-1.7 pedido", "pedido médico.pdf")
        self.assertEqual((r.status_code, r.data["tipo_mime"]), (201, "application/pdf"))
        self.assertEqual(self.enviar(exame, JPEG, "foto.png", "laudo").data["tipo_mime"], "image/jpeg")
        anexos = self.client.get(f"/api/exames/{exame}").data["anexos"]
        self.assertEqual([a["tipo"] for a in anexos], ["pedido", "laudo"])
        self.assertNotIn("conteudo", anexos[0])

        rota = f"/api/anexos-exame/{r.data['id']}"
        aberto = self.client.get(rota)
        self.assertEqual(aberto.content, b"%PDF-1.7 pedido")
        self.assertEqual(aberto["Content-Type"], "application/pdf")
        self.assertEqual(aberto["X-Content-Type-Options"], "nosniff")
        self.assertEqual(aberto["Cache-Control"], "no-store")
        self.assertEqual(APIClient().get(rota).status_code, 401)
        self.assertEqual(APIClient().delete(rota).status_code, 401)

        # Editar o exame não mexe nos anexos; excluir o exame leva os anexos junto.
        self.client.patch(f"/api/exames/{exame}", {"nome": "Outro", "anexos": []})
        self.assertEqual(AnexoExame.objects.count(), 2)
        self.assertEqual(self.client.delete(rota).status_code, 204)
        self.client.delete(f"/api/exames/{exame}")
        self.assertFalse(AnexoExame.objects.exists())

    def test_anexo_recusa_outros_tipos_e_arquivo_grande(self):
        exame = self.criar("exames", nome="Raio X")["id"]
        self.assertEqual(self.enviar(exame, b"<html><script>", "pedido.pdf").status_code, 400)
        self.assertEqual(self.enviar(exame, b"", "vazio.pdf").status_code, 400)
        self.assertEqual(self.enviar(exame, JPEG, tipo="outro").status_code, 400)
        with patch("saude.api.TAMANHO_MAXIMO", 10):
            self.assertEqual(self.enviar(exame, JPEG).status_code, 400)
        self.assertFalse(AnexoExame.objects.exists())

    def test_calorias_por_dia(self):
        for dia, calorias in (("09", 300), ("10", 500), ("10", 700), ("10", None), ("11", None)):
            self.criar("refeicoes", descricao="x", calorias=calorias, data_hora=f"2027-01-{dia}T23:30")
        r = self.client.get("/api/refeicoes/por-dia?de=2027-01-10&ate=2027-01-11").data
        self.assertEqual(
            [(str(d["data"]), d["refeicoes"], d["calorias"], d["sem_calorias"]) for d in r],
            [("2027-01-10", 3, 1200, 1), ("2027-01-11", 1, None, 1)],
        )
        self.criar("refeicoes", 400, descricao="x", calorias=-1)

    def test_repetir_leva_as_calorias(self):
        r = self.criar("refeicoes", descricao="Pão", calorias=250, favorita=True)
        self.assertEqual(self.criar(f"refeicoes/{r['id']}/repetir")["calorias"], 250)

    def test_um_peso_por_dia(self):
        a = self.criar("pesos", data="2027-01-10", peso_kg="80.5")
        b = self.criar("pesos", data="2027-01-10", peso_kg="80.1")
        self.assertEqual((a["id"], b["peso_kg"]), (b["id"], "80.10"))
        c = self.criar("pesos", data="2027-01-11", peso_kg="80")
        r = self.client.patch(f"/api/pesos/{c['id']}", {"data": "2027-01-10"})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.client.patch(f"/api/pesos/{c['id']}", {"peso_kg": "79"}).status_code, 200)
        self.criar("pesos", 400, peso_kg="8")
        self.criar("pesos", peso_kg="80")
        self.assertEqual(len(self.client.get("/api/pesos?de=2027-01-11").data), 1)

    def test_historico_em_pdf(self):
        self.consulta(situacao="realizada", anotacoes="Beber <água> & dormir\nsim")
        self.exame("2027-01-12", "101", referencia_max="99")
        r = self.client.get("/api/historico.pdf?de=2027-01-01&ate=2027-01-31")
        self.assertEqual((r.status_code, r.content[:5]), (200, b"%PDF-"))
        self.assertEqual(self.client.get("/api/historico.pdf?de=x").status_code, 400)

    def test_pessoa_com_consulta_nao_e_excluida(self):
        self.consulta()
        r = self.client.delete(f"/api/pessoas/{self.medica.pessoa_id}")
        self.assertEqual(r.status_code, 409)

    def test_tipo_sugerido_pelo_horario(self):
        from datetime import datetime

        from .models import tipo_pelo_horario
        for hora, tipo in ((2, "outro"), (8, "cafe"), (12, "almoco"), (16, "lanche"), (20, "jantar")):
            with patch("django.utils.timezone.localtime", return_value=datetime(2027, 1, 1, hora)):
                self.assertEqual(tipo_pelo_horario(), tipo)
