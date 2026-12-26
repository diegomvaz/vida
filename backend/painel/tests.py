from datetime import date
from io import StringIO
from unittest.mock import patch

from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from estudos.models import Avaliacao, Curso
from nucleo.models import Local, Pessoa, Usuario
from recordacoes.models import Recordacao
from saude.models import Atividade, Consulta, Exame, Peso, Profissional, Refeicao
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
        self.assertEqual([x["titulo"] for x in r["neste_dia"]], ["2009"])
        self.assertEqual([x["titulo"] for x in r["recordacoes"]], ["2027"])
        self.assertEqual([x["titulo"] for x in r["registros"]], ["2027"])

    def test_dia_do_passado(self):
        self.popular()
        dia = date(2027, 1, 12)
        for hora, calorias in (("08:00", 300), ("23:30", 500)):
            Refeicao.objects.create(descricao=hora, calorias=calorias, data_hora=f"2027-01-12T{hora}-03:00")
        Refeicao.objects.create(descricao="outro dia", data_hora="2027-01-13T00:10-03:00")
        Atividade.objects.create(modalidade="Corrida", data=dia)
        Peso.objects.create(data=dia, peso_kg=80)
        filtro = Tarefa.objects.get(titulo="Filtro")
        filtro.execucoes.create(data=dia, resultado="feita", observacao="ok")
        Tarefa.objects.create(titulo="Esquecida", proximo_prazo=dia)
        viagem = {"titulo": "Viagem", "inicio": date(2027, 1, 10), "fim": date(2027, 1, 12)}
        Recordacao.objects.create(**viagem)
        Recordacao.objects.create(**{**viagem, "titulo": "Apartamento", "tipo": "moradia"})
        Recordacao.objects.create(titulo="Mês vago", inicio=date(2027, 1, 1), inicio_precisao="mes", fim=dia)
        Recordacao.objects.create(titulo="Há 7 anos", inicio=date(2020, 1, 12))

        r = self.client.get("/api/dia/2027-01-12").data
        self.assertEqual([x["descricao"] for x in r["refeicoes"]], ["08:00", "23:30"])
        self.assertEqual([x["modalidade"] for x in r["atividades"]], ["Corrida"])
        self.assertEqual(r["peso"]["peso_kg"], "80.00")
        self.assertEqual([(e["titulo"], e["resultado"]) for e in r["execucoes"]], [("Filtro", "feita")])
        self.assertEqual([t["titulo"] for t in r["tarefas"]], ["Esquecida"])
        self.assertEqual([x["titulo"] for x in r["recordacoes"]], ["Viagem"])
        self.assertEqual([x["titulo"] for x in r["neste_dia"]], ["Há 7 anos"])

        r = self.client.get("/api/dia/2027-01-20").data
        self.assertEqual([c["titulo"] for c in r["compromissos"]], ["Consulta com Lia"])
        self.assertEqual([a["nome"] for a in r["aniversarios"]], ["Lia"])
        self.assertIsNone(r["peso"])
        for invalido in ("2027-13-01", "ontem"):
            self.assertEqual(self.client.get(f"/api/dia/{invalido}").status_code, 400)
        self.assertEqual(APIClient().get("/api/dia/2027-01-12").status_code, 401)

    def test_agenda(self):
        self.popular()
        r = self.client.get("/api/agenda?de=2027-01-01&ate=2027-01-31").data
        self.assertEqual(
            [e["tipo"] for e in r], ["aniversario", "consulta", "exame", "prova", "tarefa"]
        )
        self.assertTrue(all(e["rota"] for e in r))
        for periodo in ("", "de=2027-13-01&ate=2027-01-31", "de=2027-01-31&ate=2027-01-01",
                        "de=2020-01-01&ate=2027-01-01"):
            self.assertEqual(self.client.get(f"/api/agenda?{periodo}").status_code, 400, periodo)

    def test_popular_e_limpar_preservam_os_dados_reais(self):
        real = Pessoa.objects.create(nome="Real")
        with self.assertRaises(CommandError):
            call_command("popular")
        with override_settings(DEBUG=True):
            for _ in range(2):
                call_command("popular", stdout=StringIO())
            self.assertEqual(Curso.objects.count(), 4)
            self.assertEqual(self.client.get("/api/hoje").status_code, 200)
            call_command("popular", limpar=True, stdout=StringIO())
        self.assertEqual(list(Pessoa.objects.all()), [real])
        for modelo in (Tarefa, Recordacao, Consulta, Exame, Curso, Avaliacao, Local):
            self.assertFalse(modelo.objects.exists(), modelo)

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
        for rota in ("agenda", "busca", "refeicoes", "pesos", "atividades", "profissionais", "consultas",
                     "exames", "marcadores", "historico.pdf", "recordacoes", "cursos",
                     "disciplinas", "avaliacoes", "topicos", "materiais", "sessoes", "certificados"):
            self.assertEqual(anonimo.get(f"/api/{rota}").status_code, 401, rota)
