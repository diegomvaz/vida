from datetime import date
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from estudos.models import Avaliacao, Curso
from nucleo.models import Local, Pessoa, Usuario
from recordacoes.models import Recordacao
from saude.models import Consulta, Exame, Profissional
from tarefas.models import Tarefa


class PainelTest(TestCase):
    def setUp(self):
        relogio = patch("django.utils.timezone.localdate", side_effect=self.localdate)
        relogio.start()
        self.addCleanup(relogio.stop)
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))

    @staticmethod
    def localdate(momento=None):
        from django.utils.timezone import localtime

        return localtime(momento).date() if momento else date(2027, 1, 19)

    def popular(self):
        lia = Pessoa.objects.create(nome="Lia", aniversario_dia=20, aniversario_mes=1)
        medica = Profissional.objects.create(pessoa=lia, especialidade="Cardiologia")
        fuso = "-03:00"
        Consulta.objects.create(profissional=medica, data_hora=f"2027-01-20T22:30{fuso}")
        Consulta.objects.create(
            profissional=medica, data_hora=f"2027-01-21T09:00{fuso}", situacao="cancelada"
        )
        Exame.objects.create(
            nome="Raio X", situacao="agendado", data_agendada=f"2027-01-22T08:00{fuso}"
        )
        curso = Curso.objects.create(nome="ADS")
        Avaliacao.objects.create(curso=curso, titulo="P1", data_hora=f"2027-01-25T19:00{fuso}")
        Avaliacao.objects.create(curso=curso, titulo="Longe", data_hora=f"2027-03-25T19:00{fuso}")
        Tarefa.objects.create(titulo="Filtro", proximo_prazo="2027-01-30")

    def test_hoje(self):
        self.popular()
        for ano, extra in ((2009, {}), (2010, {"ocultar_no_painel": True}),
                           (2011, {"inicio_precisao": "mes"}), (2027, {})):
            Recordacao.objects.create(titulo=str(ano), inicio=date(ano, 1, 19), **extra)
        r = self.client.get("/api/hoje").data
        self.assertEqual(
            [(c["titulo"], str(c["data"]), c["hora"]) for c in r["compromissos"]],
            [("Consulta com Lia", "2027-01-20", "22:30"), ("Raio X", "2027-01-22", "08:00"),
             ("P1", "2027-01-25", "19:00")],
        )
        self.assertEqual([(x["titulo"], x["anos"]) for x in r["recordacoes"]], [("2009", 18)])
        self.assertEqual([x["titulo"] for x in r["registros"]], ["2027"])

    def test_agenda(self):
        self.popular()
        r = self.client.get("/api/agenda?mes=2027-01").data
        self.assertEqual(
            [e["tipo"] for e in r], ["aniversario", "consulta", "exame", "prova", "tarefa"]
        )
        self.assertTrue(all(e["rota"] for e in r))
        for mes in ("2027-13", "", "0000-01"):
            self.assertEqual(self.client.get(f"/api/agenda?mes={mes}").status_code, 400)

    def test_busca_ignora_acentos_e_cobre_os_modulos(self):
        self.popular()
        Local.objects.create(nome="Museu de Arte", cidade="São Paulo")

        def titulos(q):
            grupos = self.client.post("/api/busca", {"q": q}).data
            return {g["nome"]: [i["titulo"] for i in g["itens"]] for g in grupos}

        self.assertEqual(titulos("sao museu"), {"Locais": ["Museu de Arte"]})
        self.assertEqual(titulos("CARDIOLOGÍA"), {"Consultas": ["Consulta com Lia"] * 2})
        self.assertEqual(titulos("filtro"), {"Tarefas": ["Filtro"]})
        self.assertEqual(self.client.post("/api/busca", {"q": "a"}).status_code, 400)
        self.assertEqual(self.client.get("/api/busca").status_code, 405)

    def test_modulos_novos_exigem_login(self):
        anonimo = APIClient()
        for rota in ("agenda", "busca", "refeicoes", "atividades", "profissionais", "consultas",
                     "exames", "marcadores", "historico.pdf", "recordacoes", "cursos",
                     "disciplinas", "avaliacoes", "topicos", "materiais", "sessoes", "certificados"):
            self.assertEqual(anonimo.get(f"/api/{rota}").status_code, 401, rota)
