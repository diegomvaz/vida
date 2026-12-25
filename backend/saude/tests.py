from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from nucleo.models import Local, Pessoa, Usuario

from .models import Profissional
from .numeros import NumeroAmbiguo, ler_numero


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
        a = self.criar("atividades", modalidade="Musculação", duracao_min=50, series=series)
        self.assertEqual([s["exercicio"] for s in a["series"]], ["Supino", "Remada"])
        rota = f"/api/atividades/{a['id']}"
        r = self.client.patch(rota, {"duracao_min": 55})
        self.assertEqual(len(r.data["series"]), 2)
        r = self.client.patch(rota, {"series": series[1:]})
        self.assertEqual([s["exercicio"] for s in r.data["series"]], ["Remada"])
        self.criar("atividades", 400, modalidade="Corrida")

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
