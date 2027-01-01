from datetime import date, timedelta
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from nucleo.models import Arquivo, Pessoa, Usuario

from .api import SerializadorTarefa
from .models import Tarefa
from .repeticao import proximo_prazo

SABADO = {"frequencia": "semanal", "intervalo": 1, "dias_semana": [5], "ancora": "2027-01-02"}


def mensal(dias, intervalo=1, ancora="2027-01-01"):
    return {"frequencia": "mensal", "intervalo": intervalo, "dias_mes": dias, "ancora": ancora}


class CalculoTest(SimpleTestCase):
    def cal(self, regra, prazo, feita):
        return proximo_prazo("calendario", regra, prazo, feita)

    def test_semanal(self):
        # Três sábados perdidos (2, 9 e 16) viram uma pendência só.
        self.assertEqual(self.cal(SABADO, date(2027, 1, 2), date(2027, 1, 19)), date(2027, 1, 23))
        # Feita antes do prazo: não volta para o mesmo sábado.
        self.assertEqual(self.cal(SABADO, date(2027, 1, 9), date(2027, 1, 7)), date(2027, 1, 16))
        # Adiada para segunda: continua aos sábados.
        self.assertEqual(self.cal(SABADO, date(2027, 1, 11), date(2027, 1, 11)), date(2027, 1, 16))

    def test_a_cada_duas_semanas_com_atraso_mantem_o_ciclo(self):
        regra = {**SABADO, "intervalo": 2}
        self.assertEqual(self.cal(regra, date(2027, 1, 2), date(2027, 1, 5)), date(2027, 1, 16))
        self.assertEqual(self.cal(regra, date(2027, 1, 2), date(2027, 1, 12)), date(2027, 1, 16))
        self.assertEqual(self.cal(regra, date(2027, 1, 2), date(2027, 1, 16)), date(2027, 1, 30))

    def test_mes_sem_o_dia_usa_o_ultimo(self):
        self.assertEqual(
            self.cal(mensal([31]), date(2027, 1, 31), date(2027, 1, 31)), date(2027, 2, 28)
        )
        self.assertEqual(
            self.cal(mensal([31]), date(2027, 2, 28), date(2027, 2, 28)), date(2027, 3, 31)
        )
        self.assertEqual(
            self.cal(mensal([29, 31]), date(2027, 2, 28), date(2027, 2, 28)), date(2027, 3, 29)
        )

    def test_anual(self):
        regra = mensal([10], 12, "2027-02-10")
        self.assertEqual(self.cal(regra, date(2027, 2, 10), date(2027, 5, 3)), date(2028, 2, 10))

    def test_apos_conclusao(self):
        def apos(n, unidade, feita):
            regra = {"intervalo": n, "unidade": unidade}
            return proximo_prazo("apos_conclusao", regra, date(2027, 1, 1), feita)

        self.assertEqual(apos(90, "dias", date(2027, 1, 11)), date(2027, 4, 11))
        self.assertEqual(apos(2, "semanas", date(2027, 1, 11)), date(2027, 1, 25))
        self.assertEqual(apos(1, "meses", date(2027, 1, 31)), date(2027, 2, 28))
        self.assertEqual(apos(12, "meses", date(2028, 2, 29)), date(2029, 2, 28))


class ApiTest(TestCase):
    hoje = date(2027, 1, 19)  # terça-feira

    def setUp(self):
        relogio = patch("django.utils.timezone.localdate", return_value=self.hoje)
        relogio.start()
        self.addCleanup(relogio.stop)
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))

    def criar(self, status=201, **dados):
        r = self.client.post("/api/tarefas", {"titulo": "Teste", **dados})
        self.assertEqual(r.status_code, status, r.data)
        return r.data

    def acao(self, tarefa, acao, status=200, **dados):
        r = self.client.post(f"/api/tarefas/{tarefa['id']}/{acao}", dados)
        self.assertEqual(r.status_code, status, r.data)
        return r.data

    def semanal(self, **extra):
        regra = {"frequencia": "semanal", "dias_semana": [5]}
        return self.criar(repeticao="calendario", regra_repeticao=regra, **extra)

    def test_so_titulo_e_obrigatorio(self):
        t = self.criar()
        self.assertEqual((t["area"], t["prioridade"], t["situacao"]), ("outras", "normal", "ativa"))
        self.assertEqual(self.client.post("/api/tarefas", {}).status_code, 400)

    def test_calendario_atrasada_concluir_e_desfazer(self):
        t = self.semanal(proximo_prazo="2027-01-02")
        t = self.acao(t, "execucoes", resultado="feita")
        self.assertEqual((t["proximo_prazo"], t["ultima_vez"]), ("2027-01-23", "2027-01-19"))
        t = self.acao(t, "desfazer")
        self.assertEqual((t["proximo_prazo"], t["ultima_vez"]), ("2027-01-02", None))
        self.acao(t, "desfazer", 400)

    def test_apos_conclusao_atrasada_e_pulada(self):
        for resultado in ("feita", "pulada"):
            t = self.criar(
                proximo_prazo="2027-01-01",
                repeticao="apos_conclusao",
                regra_repeticao={"intervalo": 90, "unidade": "dias"},
            )
            t = self.acao(t, "execucoes", resultado=resultado)
            self.assertEqual(t["proximo_prazo"], "2027-04-19")

    def test_unica_conclui_e_desfaz(self):
        t = self.criar(proximo_prazo="2027-01-10")
        t = self.acao(t, "execucoes", resultado="feita")
        self.assertEqual(t["situacao"], "concluida")
        self.acao(t, "execucoes", 400, resultado="feita")
        t = self.acao(t, "desfazer")
        self.assertEqual((t["situacao"], t["proximo_prazo"]), ("ativa", "2027-01-10"))

    def test_calendario_sem_prazo_calcula_o_primeiro(self):
        self.assertEqual(self.semanal()["proximo_prazo"], "2027-01-23")

    def test_registro_antigo_nao_muda_o_prazo(self):
        t = self.semanal()
        t = self.acao(t, "execucoes", resultado="feita")
        prazo = t["proximo_prazo"]
        t = self.acao(t, "execucoes", resultado="feita", data="2026-06-01")
        self.assertEqual(t["proximo_prazo"], prazo)

    def test_adiar_so_muda_o_prazo_atual(self):
        t = self.semanal()
        adiada = self.acao(t, "adiar", data="2027-01-25")
        self.assertEqual(adiada["proximo_prazo"], "2027-01-25")
        self.assertEqual(adiada["regra_repeticao"], t["regra_repeticao"])
        self.acao(t, "adiar", 400, data="2027-01-18")

    def test_editar_titulo_preserva_a_ancora(self):
        t = self.semanal(proximo_prazo="2027-01-02")
        t = self.acao(t, "execucoes", resultado="feita")
        r = self.client.patch(f"/api/tarefas/{t['id']}", {**t, "titulo": "Outro"})
        self.assertEqual(r.data["regra_repeticao"]["ancora"], "2027-01-02")

    def test_recusa_dados_invalidos(self):
        for regra in (
            {},
            {"frequencia": "semanal", "dias_semana": []},
            {"frequencia": "semanal", "dias_semana": [7]},
            {"frequencia": "mensal", "dias_mes": [32]},
            {"frequencia": "mensal", "dias_mes": [1], "intervalo": 0},
            "texto",
        ):
            self.criar(400, repeticao="calendario", regra_repeticao=regra)
        self.acao(self.criar(), "execucoes", 400, resultado="feita", data="2027-01-20")

    def test_profissional_no_historico_sobrevive_a_exclusao(self):
        ana = Pessoa.objects.create(nome="Ana")
        t = self.criar()
        self.acao(t, "execucoes", resultado="feita", profissional=str(ana.pk))
        rota = f"/api/tarefas/{t['id']}/execucoes"
        self.assertEqual(self.client.get(rota).data[0]["profissional_nome"], "Ana")
        self.client.delete(f"/api/pessoas/{ana.pk}")
        self.assertIsNone(self.client.get(rota).data[0]["profissional_nome"])

    def test_pessoas_da_tarefa(self):
        ana, bia = (Pessoa.objects.create(nome=n) for n in ("Ana", "Bia"))
        t = self.criar(titulo="Juntos", pessoas=[str(ana.pk), str(bia.pk)])
        self.criar(titulo="Sozinho")
        r = self.client.get(f"/api/tarefas?pessoa={ana.pk}").data
        self.assertEqual([x["titulo"] for x in r], ["Juntos"])
        # Concluir e editar outros campos não mexe nas pessoas.
        self.assertEqual(len(self.acao(t, "execucoes", resultado="feita")["pessoas"]), 2)
        self.client.delete(f"/api/pessoas/{ana.pk}")
        self.assertEqual(self.client.get(f"/api/tarefas/{t['id']}").data["pessoas"], [bia.pk])
        r = self.client.patch(f"/api/tarefas/{t['id']}", {"pessoas": []})
        self.assertEqual(r.data["pessoas"], [])
        self.criar(400, pessoas=["00000000-0000-0000-0000-000000000000"])

    def test_arquivos_da_tarefa(self):
        t = self.criar(titulo="Com nota")
        self.criar(titulo="Sem nada")
        r = self.client.post(
            "/api/arquivos",
            {"dono_tipo": "tarefa", "dono_id": t["id"], "papel": "documento",
             "arquivo": SimpleUploadedFile("nota.pdf", b"%PDF-1.7 nota")},
            format="multipart",
        )
        self.assertEqual(r.status_code, 201)
        lista = {x["titulo"]: [a["nome"] for a in x["arquivos"]] for x in self.client.get("/api/tarefas").data}
        self.assertEqual(lista, {"Com nota": ["nota.pdf"], "Sem nada": []})
        # Editar a tarefa não mexe nos arquivos; excluir leva junto.
        r = self.client.patch(f"/api/tarefas/{t['id']}", {"titulo": "Outro", "arquivos": []})
        self.assertEqual(len(r.data["arquivos"]), 1)
        self.client.delete(f"/api/tarefas/{t['id']}")
        self.assertFalse(Arquivo.objects.exists())

    def test_lista_de_coisas_para_marcar(self):
        def itens(*pares):
            return [{"texto": texto, "feito": feito} for texto, feito in pares]

        t = self.criar()
        self.assertEqual(t["itens"], [])
        rota = f"/api/tarefas/{t['id']}"
        r = self.client.patch(rota, {"itens": [{"texto": "Leite"}, {"texto": "Pão", "feito": True}]})
        self.assertEqual(r.data["itens"], itens(("Leite", False), ("Pão", True)))
        for errado in ([{"texto": ""}], [{"texto": "x" * 201}], ["Leite"], [{"texto": "x"}] * 201):
            self.assertEqual(self.client.patch(rota, {"itens": errado}).status_code, 400)
        # Sem repetição, a lista fica como estava ao concluir.
        t = self.acao(t, "execucoes", resultado="feita")
        self.assertEqual(t["itens"], itens(("Leite", False), ("Pão", True)))
        t = self.acao(t, "desfazer")
        self.assertEqual(t["itens"], itens(("Leite", False), ("Pão", True)))

    def test_lista_de_tarefa_recorrente_recomeca(self):
        itens = [{"texto": "Sala", "feito": True}, {"texto": "Quarto", "feito": False}]
        t = self.semanal(itens=itens)
        for resultado in ("feita", "pulada"):
            t = self.acao(t, "execucoes", resultado=resultado)
            self.assertEqual([i for i in t["itens"] if i["feito"]], [])
            self.assertNotIn("marcados", self.client.get(f"/api/tarefas/{t['id']}/execucoes").data[0])
            # O item acrescentado depois sobrevive ao desfazer.
            r = self.client.patch(f"/api/tarefas/{t['id']}", {"itens": [*t["itens"], {"texto": resultado}]})
            t = self.acao(r.data, "desfazer")
            self.assertEqual([i["texto"] for i in t["itens"] if i["feito"]], ["Sala"])
            self.assertIn(resultado, [i["texto"] for i in t["itens"]])
        # Completar o histórico antigo não mexe na lista de agora.
        t = self.acao(t, "execucoes", resultado="feita")
        self.client.patch(f"/api/tarefas/{t['id']}", {"itens": itens})
        t = self.acao(t, "execucoes", resultado="feita", data="2027-01-01")
        self.assertEqual(t["itens"], itens)

    def test_salvar_um_campo_nao_desfaz_o_outro(self):
        t = self.criar(detalhes="antes")
        antiga = Tarefa.objects.get()
        self.client.patch(f"/api/tarefas/{t['id']}", {"itens": [{"texto": "Leite"}]})
        # Um pedido que leu a tarefa antes da lista ser salva.
        entrada = SerializadorTarefa(antiga, {"detalhes": "depois"}, partial=True)
        entrada.is_valid(raise_exception=True)
        entrada.save()
        atual = Tarefa.objects.get()
        self.assertEqual((atual.detalhes, len(atual.itens)), ("depois", 1))

    def test_lista_em_ordem_de_prazo_com_sem_prazo_no_fim(self):
        for titulo, prazo in (("c", None), ("b", "2027-02-01"), ("a", "2027-03-01"), ("d", "2027-01-01")):
            self.criar(titulo=titulo, proximo_prazo=prazo)
        titulos = [t["titulo"] for t in self.client.get("/api/tarefas").data]
        self.assertEqual(titulos, ["d", "b", "a", "c"])

    def test_hoje(self):
        self.criar(titulo="Atrasada", proximo_prazo="2027-01-10")
        self.criar(titulo="Do dia", proximo_prazo="2027-01-19")
        self.criar(titulo="Futura", proximo_prazo="2027-01-20")
        self.criar(titulo="Pausada", proximo_prazo="2027-01-10", situacao="pausada")
        self.acao(self.criar(titulo="Feita"), "execucoes", resultado="feita")
        Pessoa.objects.create(
            nome="Bia", aniversario_dia=19, aniversario_mes=1, aniversario_ano=1990
        )
        Pessoa.objects.create(nome="Caio", aniversario_dia=27, aniversario_mes=1)
        Pessoa.objects.create(
            nome="Oculta", aniversario_dia=19, aniversario_mes=1, ocultar_no_painel=True
        )
        r = self.client.get("/api/hoje").data
        self.assertEqual([t["titulo"] for t in r["atrasadas"]], ["Atrasada"])
        self.assertEqual([t["titulo"] for t in r["do_dia"]], ["Do dia"])
        self.assertEqual([t["titulo"] for t in r["registros"]], ["Feita"])
        self.assertEqual([(a["nome"], a["idade"]) for a in r["aniversarios"]], [("Bia", 37)])
