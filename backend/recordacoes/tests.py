from django.test import TestCase
from rest_framework.test import APIClient

from nucleo.models import Local, Pessoa, Usuario


class RecordacoesTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))

    def criar(self, status=201, **dados):
        r = self.client.post("/api/recordacoes", {"titulo": "X", "inicio": "2020-05-10", **dados})
        self.assertEqual(r.status_code, status, r.data)
        return r.data

    def test_show_de_2009_sem_dia(self):
        r = self.criar(titulo="Show", tipo="show", inicio="2009-07-15", inicio_precisao="ano")
        self.assertEqual((r["inicio"], r["inicio_precisao"]), ("2009-01-01", "ano"))

    def test_fim_com_precisao_diferente(self):
        self.criar(inicio="2020-05-10", fim="2020-01-01", fim_precisao="ano")
        self.criar(400, inicio="2020-05-10", fim="2020-04-01", fim_precisao="mes")

    def test_filtros_por_pessoa_e_local_e_exclusao(self):
        ana, casa = Pessoa.objects.create(nome="Ana"), Local.objects.create(nome="Casa")
        r = self.criar(pessoas=[str(ana.pk)], locais=[str(casa.pk)])
        self.criar()
        for filtro in (f"pessoa={ana.pk}", f"local={casa.pk}"):
            achadas = self.client.get(f"/api/recordacoes?{filtro}").data
            self.assertEqual([x["id"] for x in achadas], [r["id"]])
        self.client.delete(f"/api/recordacoes/{r['id']}")
        self.assertTrue(Pessoa.objects.exists() and Local.objects.exists())

    def test_viagem_com_partes_e_sem_ciclos(self):
        a = self.criar(tipo="viagem")
        b = self.criar(parte_de=a["id"])
        c = self.criar(parte_de=b["id"])
        self.assertEqual(len(self.client.get(f"/api/recordacoes?parte_de={a['id']}").data), 1)
        for pai in (a, c):
            r = self.client.patch(f"/api/recordacoes/{a['id']}", {"parte_de": pai["id"]})
            self.assertEqual(r.status_code, 400)

    def test_detalhes_do_tipo(self):
        self.criar(tipo="show", detalhes={"artistas": "Gil"})
        self.criar(400, tipo="viagem", detalhes={"artistas": "Gil"})
        self.criar(400, tipo="show", detalhes={"artistas": 3})
