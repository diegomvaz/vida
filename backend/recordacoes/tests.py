from importlib import import_module
from io import BytesIO
from unittest.mock import patch

import requests
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image
from rest_framework.test import APIClient

from nucleo.models import Arquivo, Local, Pessoa, Usuario

from . import links, musicas, obras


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
        for tipo, detalhes in (
            ("show", {"artistas": ["Gil", "Gal"]}), ("restaurante", {"pedido": ["moqueca"], "ocasiao": []}),
            ("compra", {"valor": "1150.50", "loja": "X"}), ("serie", {"temporada": "1ª", "genero": ["drama"]}),
            ("comemorativa", {"comemoracao": "Natal"}), ("musica", {"formato": ["Álbum", "Ao vivo"], "artistas": ["Elis"], "ano": "1974"}),
            ("podcast", {"podcast": "Conversa", "convidados": ["Ana", "Bia"]}),
            ("teatro", {"elenco": ["Ana"], "autoria": ["Bia"], "genero": ["comédia"]}), ("diario", {"sentimento": ["Feliz", "Com saudade"]}),
        ):
            self.assertEqual(self.criar(tipo=tipo, detalhes=detalhes)["detalhes"], detalhes)
        for tipo, detalhes in (
            ("viagem", {"motivo": "férias"}), ("evento", {"organizador": "x"}), ("moradia", {"imovel": "casa"}),
            ("serie", {"autoria": ["Ana"]}), ("show", {"artistas": "Gil"}), ("show", {"artistas": [" "]}), ("show", {"artistas": [3]}),
            ("compra", {"valor": "R$ 10"}), ("compra", {"loja": ["X"]}), ("podcast", {"convidados": "Ana"}), ("show", ["artistas"]),
            ("diario", {"sentimento": "Feliz"}), ("musica", {"formato": "Álbum"}), ("show", {"formato": ["Ao vivo"]}), ("teatro", {"sentimento": ["Feliz"]}),
        ):
            self.criar(400, tipo=tipo, detalhes=detalhes)

    def test_emojis(self):
        for emojis in (["❤️", "👩🏽‍💻", "🇧🇷"], []):
            self.assertEqual(self.criar(emojis=emojis)["emojis"], emojis)
        self.assertEqual(self.criar()["emojis"], [])
        for ruins in (["a"], ["❤️", "❤️"], ["❤️ "], [""], [3], "❤️", list("😀😁😂😃😄😅"), ["é"], None):
            self.criar(400, emojis=ruins)

    def test_links(self):
        links = ["https://youtu.be/abc", "http://exemplo.com/a?b=1"]
        r = self.criar(links=links)
        self.assertEqual((r["links"], self.criar()["links"]), (links, []))
        for ruins in (["javascript:alert(1)"], ["youtu.be/abc"], [3], "https://a.com", ["https://a.com"] * 11,
                      ["https://a.com/" + "x" * 500], None):
            self.criar(400, links=ruins)

    def test_formato_da_imagem_na_galeria(self):
        r = self.criar()
        rota = f"/api/recordacoes/{r['id']}"
        self.assertEqual(r["capa_formato"], "inteira")
        self.client.patch(rota, {"capa_formato": "larga"}, format="json")
        self.assertEqual(self.client.get(rota).data["capa_formato"], "larga")
        self.assertEqual(self.client.patch(rota, {"capa_formato": "enorme"}, format="json").status_code, 400)

    def test_escolha_da_capa(self):
        r, outra = self.criar(), self.criar()
        def arquivo(dono, mime):
            return Arquivo.objects.create(dono_tipo="recordacao", dono_id=dono["id"], papel="arquivo", nome="a",
                                          tipo_mime=mime, tamanho=1, pasta="x")
        foto, pdf, alheia = arquivo(r, "image/jpeg"), arquivo(r, "application/pdf"), arquivo(outra, "image/jpeg")
        rota = f"/api/recordacoes/{r['id']}"
        for errado in (pdf, alheia):
            self.assertEqual(self.client.patch(rota, {"capa": str(errado.pk)}, format="json").status_code, 400)
        certa = self.client.patch(rota, {"capa": str(foto.pk)}, format="json")
        self.assertEqual((certa.status_code, str(certa.data["capa"])), (200, str(foto.pk)))
        # Depois de excluída a foto, a recordação continua podendo ser editada.
        foto.delete()
        self.assertEqual(self.client.patch(rota, {"titulo": "Y"}, format="json").status_code, 200)
        self.assertIsNone(self.client.patch(rota, {"capa": None}, format="json").data["capa"])

    def test_miniatura_do_youtube(self):
        links.miniatura.cache_clear()
        self.addCleanup(links.miniatura.cache_clear)
        pedidos = []

        def baixar(url, origem):
            pedidos.append(url)
            return b"foto" if "hqdefault" in url and funciona else None

        with patch("recordacoes.links.baixar_imagem", side_effect=baixar):
            funciona = False
            self.assertEqual(self.client.get("/api/links/youtube/E1tOV7y94DY").status_code, 404)
            funciona = True  # A falha não fica guardada; o acerto, sim.
            for _ in range(2):
                self.assertEqual(self.client.get("/api/links/youtube/E1tOV7y94DY").content, b"foto")
        self.assertEqual(len(pedidos), 4)
        self.assertEqual(pedidos[0], "https://i.ytimg.com/vi/E1tOV7y94DY/maxresdefault.jpg")
        for ruim in ("a.b.c.d.e", "abc", "..%2F..%2Fx"):
            self.assertEqual(self.client.get(f"/api/links/youtube/{ruim}").status_code, 404, ruim)
        self.assertEqual(APIClient().get("/api/links/youtube/E1tOV7y94DY").status_code, 401)

    def test_miniatura_sem_as_faixas_pretas(self):
        def jpeg(fundo, cena):
            imagem = Image.new("RGB", (480, 360), fundo)
            imagem.paste(cena, (0, 41, 480, 318))  # A cena real passa um pouco da divisa.
            saida = BytesIO()
            imagem.save(saida, "JPEG")
            return saida.getvalue()

        cortada = Image.open(BytesIO(links.sem_faixas(jpeg("black", "orange"))))
        self.assertEqual(cortada.size, (480, 270))
        # Um vídeo que é mesmo 4:3 ocupa a altura toda e fica como veio.
        inteira = jpeg("green", "orange")
        self.assertEqual(links.sem_faixas(inteira), inteira)

    def test_titulo_do_youtube(self):
        links.titulo.cache_clear()
        self.addCleanup(links.titulo.cache_clear)
        rota = "/api/links/youtube/E1tOV7y94DY/titulo"
        with patch("recordacoes.links.requests.get") as pedir:
            pedir.side_effect = requests.ConnectionError
            self.assertEqual(self.client.get(rota).data, {"titulo": ""})
            pedir.side_effect = None
            pedir.return_value.json.return_value = {"title": "Águas de Março"}
            for _ in range(2):
                self.assertEqual(self.client.get(rota).data, {"titulo": "Águas de Março"})
            self.assertEqual(pedir.call_count, 2)
        self.assertEqual(APIClient().get(rota).status_code, 401)

    def test_audio_em_anexo_toca_em_trechos(self):
        r = self.criar(tipo="musica")
        musica = SimpleUploadedFile("faixa.mp3", b"ID3\x04" + bytes(200))
        dados = {"dono_tipo": "recordacao", "dono_id": r["id"], "papel": "arquivo", "arquivo": musica}
        a = self.client.post("/api/arquivos", dados, format="multipart")
        self.assertEqual((a.status_code, a.data["tipo_mime"]), (201, "audio/mpeg"))
        trecho = self.client.get(f"/api/arquivos/{a.data['id']}/conteudo", HTTP_RANGE="bytes=0-2")
        self.assertEqual((trecho.status_code, b"".join(trecho.streaming_content)), (206, b"ID3"))

    def test_classificacao_opcional(self):
        r = self.criar()
        self.assertEqual(r["classificacao"], "")
        rota = f"/api/recordacoes/{r['id']}"
        for valor, status in (("bom", 200), ("medio", 200), ("ruim", 200), ("otimo", 400), ("", 200)):
            self.assertEqual(self.client.patch(rota, {"classificacao": valor}).status_code, status, valor)
        self.assertEqual(self.client.get(rota).data["classificacao"], "")

    def test_busca_encontra_pelas_tags(self):
        self.criar(titulo="Show", tipo="show", detalhes={"artistas": ["Gilberto Gil"]})
        grupos = self.client.post("/api/busca", {"q": "gilberto"}).data
        self.assertEqual(grupos[0]["itens"][0]["titulo"], "Show")

    def test_migracao_guarda_no_relato_o_que_deixou_de_existir(self):
        converter = import_module("recordacoes.migrations.0004_detalhes_em_tags").converter
        self.assertEqual(
            converter("show", {"artistas": "Gil, Gal", "turne": "Refavela", "setor": ""}, "Foi lindo."),
            ({"artistas": ["Gil", "Gal"]}, "Foi lindo.\n\nTurnê: Refavela"),
        )
        self.assertEqual(converter("serie", {"autoria": "Ana", "ano": "2021"}, ""), ({"ano": "2021"}, "Criação: Ana"))
        self.assertEqual(converter("viagem", {"motivo": "Férias"}, ""), ({}, "Motivo: Férias"))
        self.assertEqual(
            converter("compra", {"valor": "R$ 1.150,50", "loja": "X"}, ""), ({"valor": "1150.50", "loja": "X"}, "")
        )
        self.assertEqual(converter("compra", {"valor": "caro"}, ""), ({}, "Valor: caro"))
        self.assertEqual(converter("show", {"artistas": ["Gil"]}, "ok"), ({"artistas": ["Gil"]}, "ok"))



def valor(ident):
    return {"mainsnak": {"datavalue": {"value": {"id": ident}}}}


def data(ano):
    return {"mainsnak": {"datavalue": {"value": {"time": f"+{ano}-01-01T00:00:00Z"}}}}


class ObrasTest(TestCase):
    CAPA = "https://upload.wikimedia.org/wikipedia/pt/capa.jpg"

    def setUp(self):
        obras.procurar.cache_clear()
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))
        self.pedidos = []

    def wikipedia(self, url, **p):
        self.pedidos.append(p)
        if p.get("generator"):
            def pagina(i, titulo, descricao, extrato="", **extra):
                return {"index": i, "title": titulo, "description": descricao, "extract": extrato,
                        "pageprops": {"wikibase_item": f"Q{i}"}, "canonicalurl": f"https://pt.wikipedia.org/{i}", **extra}
            ambigua = pagina(1, "Matrix", "filme")
            ambigua["pageprops"]["disambiguation"] = ""
            return {"query": {"pages": [
                pagina(3, "Neo", "personagem do filme Matrix"), ambigua,
                pagina(2, "Matrix (filme)", "filme de 1999 dirigido por Lana", "Matrix é\num filme.", thumbnail={"source": self.CAPA + "?utm=1"},
                       revisions=[{"slots": {"main": {"content": self.quadro}}}]),
                pagina(4, "Matrix (livro)", None, "Matrix é um premiado livro de Autora sobre um filme."),
                pagina(5, "Atriz", "atriz de filmes", "Atriz é uma atriz de filme e série."),
                pagina(6, "Série X", None, "Série X é uma série de televisão."),
                pagina(7, "Saga", "série de filmes"),
            ]}}
        if p["props"] == "claims":
            return {"entities": {"Q2": {"claims": {
                "P161": [valor("Q20")],
                "P57": [valor("Q20")], "P136": [valor("Q21"), valor("Q23"), valor("Q24")], "P577": [data(2001), data(1999)]}}}}
        nomes = {"Q20": ("en", "Lana"), "Q21": ("pt", "ficção científica"), "Q23": ("en", "thriller film"), "Q24": ("pt", "filme de ação")}
        return {"entities": {i: {"labels": {nomes[i][0]: {"value": nomes[i][1]}}} for i in p["ids"].split("|")}}

    quadro = "{{Info/Filme\n| elenco = [[Keanu Reeves]]<br>[[Ana (atriz)|Ana]] como Trinity\n| género = x\n}}"

    def buscar(self, tipo, q="matrix"):
        with patch("recordacoes.obras._pedir", side_effect=self.wikipedia):
            return self.client.post("/api/obras", {"q": q, "tipo": tipo})

    def test_sugestoes_filtram_pelo_tipo(self):
        self.assertEqual(self.buscar("filme").data, [{
            "titulo": "Matrix", "descricao": "filme de 1999 dirigido por Lana", "ano": "1999", "autoria": ["Lana"], "elenco": ["Keanu Reeves", "Ana"], "resumo": "Matrix é um filme.",
            "fonte": "https://pt.wikipedia.org/2", "imagem": self.CAPA, "item": "Q2",
        }])
        self.assertEqual(len(self.pedidos), 1, "digitar não pode consultar o Wikidata")
        self.assertEqual([r["titulo"] for r in self.buscar("livro").data], ["Matrix"])
        self.assertEqual([r["titulo"] for r in self.buscar("serie").data], ["Série X"])
        self.assertEqual(self.buscar("show").status_code, 400)
        self.assertEqual(APIClient().post("/api/obras", {}).status_code, 401)

    def test_detalhes_da_obra_escolhida(self):
        obras.detalhes.cache_clear()
        with patch("recordacoes.obras._pedir", side_effect=self.wikipedia):
            r = self.client.post("/api/obras/detalhes", {"item": "Q2", "tipo": "filme"})
        self.assertEqual(r.data, {"ano": "1999", "autoria": ["Lana"], "elenco": ["Lana"], "genero": ["ficção científica", "ação"]})
        r = self.client.post("/api/obras/detalhes", {"item": "Q2|Q3", "tipo": "filme"})
        self.assertEqual(r.status_code, 400)

    def test_formatos_do_quadro_de_elenco(self):
        for valor_do_campo, nomes in (
            ("{{Lista simples|\n*Alexandre\n*[[Alice Braga]]}}", ["Alexandre", "Alice Braga"]),
            ("{{ubl|[[Ana]]|{{ilc|Bia Lima|en|Bia}}}}", ["Ana", "Bia Lima"]),
            ("[[Ana]], [[Robert Downey, Jr.]]<ref>Fonte, x</ref><br/ >''[[Bia]]'' (voz)", ["Ana", "Robert Downey, Jr", "Bia"]),
            ("", []),
        ):
            texto = "{{Info/Filme|título=X|elenco = " + valor_do_campo + "\n|género=[[Drama]]}}\nX é"
            self.assertEqual(obras._nomes_do_quadro(obras._campo_do_quadro(texto, "elenco")), nomes)
        self.assertEqual(obras._campo_do_quadro("{{Info|elenco=[[Ana", "elenco"), "")

    def test_buscar_de_novo_nao_repete_a_capa(self):
        foto = BytesIO()
        Image.new("RGB", (300, 450), "green").save(foto, "JPEG")
        with patch("recordacoes.obras.baixar_imagem", return_value=foto.getvalue()):
            r = self.criar(fonte="https://pt.wikipedia.org/2")
            for fonte, total in (("https://pt.wikipedia.org/2", 1), ("https://pt.wikipedia.org/9", 2)):
                dados = {"fonte": fonte, "capa_url": self.CAPA, "detalhes": {"elenco": ["Ana"]}}
                novo = self.client.patch(f"/api/recordacoes/{r.data['id']}", dados)
                self.assertEqual((novo.status_code, len(novo.data["arquivos"])), (200, total))

    def test_fora_do_ar(self):
        with patch("recordacoes.obras._pedir", side_effect=obras.ServicoFora):
            r = self.client.post("/api/obras", {"q": "matrix", "tipo": "filme"})
        self.assertEqual(r.status_code, 503)

    def criar(self, **extra):
        dados = {"titulo": "Matrix", "tipo": "filme", "inicio": "2020-05-10", "capa_url": self.CAPA}
        return self.client.post("/api/recordacoes", {**dados, **extra})

    def test_capa_vira_a_primeira_foto(self):
        foto = BytesIO()
        Image.new("RGB", (300, 450), "green").save(foto, "JPEG")
        with patch("recordacoes.obras.baixar_imagem", return_value=foto.getvalue()):
            r = self.criar(detalhes={"autoria": ["Lana"], "ano": "1999"})
        self.assertEqual((r.status_code, [a["nome"] for a in r.data["arquivos"]]), (201, ["capa.jpg"]))
        self.assertNotIn("capa_url", r.data)
        self.assertTrue(Arquivo.objects.get().miniatura)

    def test_capa_com_defeito_nao_impede_de_salvar(self):
        with patch("recordacoes.obras.baixar_imagem", return_value=None):
            self.assertEqual(self.criar().status_code, 201)
        self.assertFalse(Arquivo.objects.exists())

    def test_servidor_so_busca_imagens_de_lugares_conhecidos(self):
        with patch("recordacoes.obras.requests.get", side_effect=AssertionError("não devia pedir")):
            for url in ("http://127.0.0.1:8000/x.jpg", "http://upload.wikimedia.org/x.jpg",
                        "https://upload.wikimedia.org.mal.com/x", "https://upload.wikimedia.org@10.0.0.1/x",
                        "https://upload.wikimedia.org:8000/x", "file:///etc/passwd",
                        "https://is1-sslxmzstatic.com/x", "https://is1-ssl.mzstatic.com.mal.com/x"):
                self.assertEqual(self.criar(capa_url=url).status_code, 400, url)
                self.assertEqual(self.client.get("/api/obras/imagem", {"url": url}).status_code, 404, url)

    def test_grupos_novos(self):
        for tipo, detalhes in (("compra", {"valor": "90", "loja": "X"}), ("moradia", {}),
                               ("restaurante", {"pedido": ["moqueca"]})):
            self.assertEqual(self.criar(tipo=tipo, detalhes=detalhes, capa_url="").status_code, 201, tipo)
        self.assertEqual(self.criar(tipo="compra", detalhes={"autoria": "x"}, capa_url="").status_code, 400)

    def test_capas_da_apple_e_da_wikimedia_sao_aceitas(self):
        with patch("recordacoes.obras.baixar_imagem", return_value=None):
            for url in ("https://is1-ssl.mzstatic.com/a/600x600bb.jpg", "https://thumb.wikimedia.org/a.jpg"):
                self.assertEqual(self.criar(capa_url=url).status_code, 201, url)


class MusicasTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))
        for funcao in (musicas.procurar, musicas.detalhes, links.do_spotify, links.capa_spotify):
            funcao.cache_clear()
            self.addCleanup(funcao.cache_clear)

    def test_busca_de_albuns_e_musicas(self):
        def item(especie, nome, artista, genero="Bossa nova"):
            chave = "collection" if especie == "collection" else "track"
            return {"wrapperType": especie, f"{chave}Name": nome, "artistName": artista, "primaryGenreName": genero,
                    f"{chave}ViewUrl": "https://music.apple.com/x?uo=4", "releaseDate": "1974-06-17T07:00:00Z",
                    "artworkUrl100": "https://is1-ssl.mzstatic.com/a/100x100bb.jpg"}
        resposta = {"results": [item("track", "Só Tinha de Ser", "Elis"), item("track", "Elis & Tom", "Outro", "MPB"),
                                item("track", "Elis & Tom", "OUTRO"), item("collection", "Elis & Tom (Deluxe) - EP", "Elis & Tom")]}
        with patch("recordacoes.musicas._pedir", return_value=resposta):
            r = self.client.post("/api/obras/musicas", {"q": "elis tom"})
        self.assertEqual([(i["especie"], i["titulo"]) for i in r.data],
                         [("album", "Elis & Tom (Deluxe)"), ("faixa", "Elis & Tom"), ("faixa", "Só Tinha de Ser")])
        self.assertEqual([r.data[0][c] for c in ("ano", "genero", "fonte", "imagem")],
                         ["1974", "bossa nova", "https://music.apple.com/x", "https://is1-ssl.mzstatic.com/a/600x600bb.jpg"])
        self.assertEqual(r.data[1]["genero"], "MPB")
        self.assertEqual(self.client.post("/api/obras/musicas", {"q": "x"}).status_code, 400)
        self.assertEqual(APIClient().post("/api/obras/musicas", {}).status_code, 401)

    def test_artigo_do_disco_certo(self):
        def pagina(i, titulo, descricao):
            return {"index": i, "title": titulo, "description": descricao, "extract": "Texto.",
                    "canonicalurl": f"https://pt.wikipedia.org/{i}"}

        paginas = {"query": {"pages": [
            pagina(1, "Elis & Tom", "filme sobre Elis"), pagina(2, "Elis & Tom (álbum)", "álbum de Fulano"),
            pagina(3, "Elis & Tom (disco)", "álbum de Elis Regina e Tom Jobim")]}}
        dados = {"titulo": "Elis & Tom (Remastered)", "artista": "Elis Regina & Antônio Carlos Jobim", "especie": "album"}
        with patch("recordacoes.musicas._pedir", return_value=paginas):
            r = self.client.post("/api/obras/musicas/detalhes", dados)
            outro = self.client.post("/api/obras/musicas/detalhes", {**dados, "artista": "Ninguém"})
        self.assertEqual(r.data, {"resumo": "Texto.", "fonte": "https://pt.wikipedia.org/3"})
        self.assertEqual(outro.data["resumo"], "")

    def test_artistas_separados_so_quando_sao_pessoas_diferentes(self):
        for nome, partes in (("Elis Regina & Antônio Carlos Jobim", 2), ("Chitãozinho & Xororó", 1), ("Elis Regina", 1),
                             ("Bob Marley & The Wailers", 1), ("Earth, Wind & Fire", 1), ("", 0)):
            self.assertEqual(len(musicas._artistas(nome)), partes, nome)

    def test_link_do_spotify(self):
        rota = "/api/links/spotify/album/4aawyAB9vmqN3uQ7FjRGTy"
        foto = b"\xff\xd8\xff\xe0" + b"0" * 20
        with patch("recordacoes.links.requests.get") as pedir, patch("recordacoes.links.baixar_imagem", return_value=foto) as baixar:
            pedir.return_value.json.return_value = {
                "title": "Global Warming", "thumbnail_url": "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02ff"}
            self.assertEqual(self.client.get(f"{rota}/titulo").data, {"titulo": "Global Warming"})
            self.assertEqual(self.client.get(rota).content, foto)
            self.assertEqual(baixar.call_args.args[0], "https://image-cdn-ak.spotifycdn.com/image/ab67616d0000b273ff")
            self.assertEqual(pedir.call_count, 1)
        # Uma imagem de outro lugar nunca é buscada.
        links.do_spotify.cache_clear(), links.capa_spotify.cache_clear()
        with patch("recordacoes.links.requests.get") as pedir:
            pedir.return_value.json.return_value = {"title": "X", "thumbnail_url": "https://10.0.0.1/x.jpg"}
            self.assertEqual(self.client.get(rota).status_code, 404)
            self.assertEqual(pedir.call_count, 1)
        self.assertEqual(self.client.get("/api/links/spotify/user/4aawyAB9vmqN3uQ7FjRGTy").status_code, 404)
        self.assertEqual(APIClient().get(rota).status_code, 401)
