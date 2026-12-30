from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from nucleo.models import Arquivo, Usuario


class EstudosTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))
        self.curso = self.criar("cursos", nome="ADS", tipo="graduacao")["id"]

    def criar(self, rota, status=201, **dados):
        r = self.client.post(f"/api/{rota}", dados)
        self.assertEqual(r.status_code, status, r.data)
        return r.data

    def no_curso(self, rota, status=201, **dados):
        return self.criar(rota, status, curso=self.curso, **dados)

    def progresso(self):
        return self.client.get(f"/api/cursos/{self.curso}").data["progresso"]

    def test_media_parcial(self):
        d = self.no_curso("disciplinas", nome="Banco de Dados")["id"]

        def prova(nota, peso, maxima=10, **extra):
            self.no_curso("avaliacoes", disciplina=d, titulo="P", data_hora="2027-03-01T19:00",
                          nota=nota, peso=peso, nota_maxima=maxima, **extra)

        prova(8, 3)
        prova(50, 2, 100)  # 5,0 na escala de 10
        prova(None, 5)
        prova(1, 9, tipo="simulado")
        prova(1, 9, situacao="cancelada")
        media = self.client.get(f"/api/disciplinas/{d}").data["media_parcial"]
        self.assertEqual(media, 6.8)  # (8*3 + 5*2) / 5

    def test_progresso(self):
        self.assertIsNone(self.progresso())
        pai = self.no_curso("topicos", nome="Pai", situacao="dominado")["id"]
        a = self.no_curso("topicos", nome="A", topico_pai=pai, peso=30)["id"]
        b = self.no_curso("topicos", nome="B", topico_pai=pai, peso=70)["id"]
        self.assertEqual(self.progresso(), 0)
        self.client.patch(f"/api/topicos/{b}", {"situacao": "dominado"})
        self.assertEqual(self.progresso(), 70)
        self.client.patch(f"/api/topicos/{a}", {"peso": None})
        self.assertEqual(self.progresso(), 50)

    def test_topico_sem_ciclo(self):
        a = self.no_curso("topicos", nome="A")["id"]
        b = self.no_curso("topicos", nome="B", topico_pai=a)["id"]
        r = self.client.patch(f"/api/topicos/{a}", {"topico_pai": b})
        self.assertEqual(r.status_code, 400)

    def test_itens_de_outro_curso_sao_recusados(self):
        outro = self.criar("cursos", nome="Outro")["id"]
        d = self.criar("disciplinas", curso=outro, nome="D")["id"]
        t = self.criar("topicos", curso=outro, nome="T")["id"]
        self.no_curso("avaliacoes", 400, titulo="P", data_hora="2027-03-01T19:00", disciplina=d)
        self.no_curso("sessoes", 400, duracao_min=30, topicos=[t])

    def test_sessao_conta_na_semana(self):
        self.no_curso("sessoes", duracao_min=45)
        self.no_curso("sessoes", duracao_min=45, data_hora="2020-01-01T10:00")
        self.assertEqual(self.client.get(f"/api/cursos/{self.curso}").data["minutos_semana"], 45)

    def test_certificado_gera_renovacao_90_dias_antes(self):
        c = self.no_curso("certificados", data_emissao="2027-01-01", validade="2090-04-01")
        t = self.criar(f"certificados/{c['id']}/gerar-tarefa")
        self.assertEqual(t["proximo_prazo"], "2090-01-01")
        c = self.no_curso("certificados", data_emissao="2027-01-01")
        self.criar(f"certificados/{c['id']}/gerar-tarefa", 400)

    def test_avaliacao_gera_varias_tarefas(self):
        a = self.no_curso("avaliacoes", titulo="AZ-900", data_hora="2090-03-01T19:00")
        for titulo in ("Fazer simulado", "Revisar"):
            t = self.criar(f"avaliacoes/{a['id']}/gerar-tarefa", titulo=titulo)
            self.assertEqual(t["proximo_prazo"], "2090-03-01")

    def test_link_perigoso_e_recusado(self):
        self.criar("cursos", 400, nome="X", link="javascript:alert(1)")

    def test_anexos_dos_itens(self):
        itens = {
            "disciplina": ("disciplinas", {"nome": "D"}),
            "avaliacao": ("avaliacoes", {"titulo": "P", "data_hora": "2027-03-01T19:00"}),
            "topico": ("topicos", {"nome": "T"}),
            "material": ("materiais", {"titulo": "M"}),
            "certificado": ("certificados", {"data_emissao": "2025-03-01"}),
        }
        for tipo, (rota, dados) in itens.items():
            with self.subTest(tipo):
                item, outro = self.no_curso(rota, **dados), self.no_curso(rota, **dados)
                self.assertEqual(item["arquivos"], [])
                pdf = SimpleUploadedFile("a.pdf", b"%PDF-1.4 teste")
                envio = {"dono_tipo": tipo, "dono_id": item["id"], "papel": "arquivo", "arquivo": pdf}
                r = self.client.post("/api/arquivos", envio, format="multipart")
                self.assertEqual(r.status_code, 201, r.data)
                lista = self.client.get(f"/api/{rota}?curso={self.curso}").data
                nomes = {i["id"]: [a["nome"] for a in i["arquivos"]] for i in lista}
                self.assertEqual(nomes, {item["id"]: ["a.pdf"], outro["id"]: []})
        self.assertTrue(Arquivo.objects.filter(pasta__endswith="Estudos/Certificados/2025").exists())
        # Excluir o curso leva os itens, e com eles os arquivos.
        self.client.delete(f"/api/cursos/{self.curso}")
        self.assertFalse(Arquivo.objects.exclude(situacao="excluindo").exists())
