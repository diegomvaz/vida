from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from . import enderecos
from .models import Usuario


def item(lat=-23.5, lon=-46.6, **p):
    p.setdefault("country", "Brasil")
    p.setdefault("countrycode", "BR")
    return {"geometry": {"coordinates": [lon, lat]}, "properties": p}


MASP = item(name="MASP", street="Avenida Paulista", housenumber="1578", district="Bela Vista",
            city="São Paulo", state="São Paulo", osm_key="tourism", osm_value="museum", type="house")
RUA = item(name="Rua Augusta", district="Consolação", city="São Paulo", osm_key="highway",
           osm_value="residential", type="street")
LISBOA = item(38.7, -9.1, name="Lisboa", country="Portugal", countrycode="PT", osm_key="place",
              osm_value="city", type="city")
RUA_LISBOA = item(name="Rua Lisboa", city="São Paulo", osm_key="highway", type="street")
BRERA = item(45.4, 9.1, name="Pinacoteca di Brera", city="Milano", country="Italia", countrycode="IT",
             osm_key="tourism", osm_value="museum", type="house")


class EnderecosTest(TestCase):
    def setUp(self):
        enderecos.procurar.cache_clear()
        self.brasil, self.mundo, self.cep, self.pedidos = [], [], {}, []
        falso = patch("nucleo.enderecos._pedir", side_effect=self.pedir)
        falso.start()
        self.addCleanup(falso.stop)
        self.client = APIClient()
        self.client.force_authenticate(Usuario.objects.create_user("diego", password="x"))

    def pedir(self, url, params=None):
        self.pedidos.append((url, params))
        if "viacep" in url:
            return self.cep
        return {"features": self.brasil if "bbox" in params else self.mundo}

    def buscar(self, q, status=200):
        r = self.client.post("/api/enderecos", {"q": q})
        self.assertEqual(r.status_code, status, r.data)
        return r.data

    def test_lugar_vem_completo(self):
        self.brasil = self.mundo = [MASP]
        [r] = self.buscar("masp")
        self.assertEqual(
            (r["nome"], r["categoria"], r["endereco"], r["bairro"], r["cidade"], r["aproximado"]),
            ("MASP", "Museu", "Avenida Paulista, 1578", "Bela Vista", "São Paulo", False),
        )
        self.assertEqual((r["latitude"], r["longitude"]), (-23.5, -46.6))

    def test_rua_sem_o_numero_no_mapa_e_aproximada(self):
        self.brasil = [RUA]
        [r] = self.buscar("rua augusta 500")
        self.assertEqual((r["nome"], r["endereco"], r["aproximado"]), ("", "Rua Augusta, 500", True))

    def test_rua_da_cidade_pedida_vem_antes_da_do_estado(self):
        outra = item(name="Rua Augusta", city="Santo André", state="São Paulo", osm_key="highway", type="street")
        self.brasil = [outra, RUA]
        r = self.buscar("rua augusta 500 sao paulo")
        self.assertEqual([x["cidade"] for x in r], ["São Paulo", "Santo André"])
        self.assertIn("rua augusta sao paulo", [p["q"] for _, p in self.pedidos])

    def test_uma_falha_nao_derruba_a_busca(self):
        def meio_fora(url, params=None):
            if "bbox" not in params:
                raise enderecos.ServicoFora
            return {"features": [MASP]}

        with patch("nucleo.enderecos._pedir", side_effect=meio_fora):
            self.assertEqual([r["nome"] for r in self.buscar("masp")], ["MASP"])

    def test_brasil_primeiro_mas_cidade_exata_do_mundo_ganha(self):
        self.brasil, self.mundo = [MASP], [BRERA]
        self.assertEqual([r["nome"] for r in self.buscar("museu")], ["MASP", "Pinacoteca di Brera"])
        self.brasil, self.mundo = [RUA_LISBOA], [LISBOA]
        self.assertEqual([r["cidade"] for r in self.buscar("Lisboa")], ["Lisboa", "São Paulo"])

    def test_cep(self):
        self.cep = {"logradouro": "Rua Augusta", "bairro": "Consolação", "localidade": "São Paulo", "uf": "SP"}
        self.brasil = [item(lat=-1, name="Rua Augusta", city="Santo André", type="street"), RUA]
        [r] = self.buscar("01305-000")
        self.assertEqual((r["endereco"], r["bairro"], r["latitude"]), ("Rua Augusta", "Consolação", -23.5))
        self.cep = {"erro": "true"}
        self.assertEqual(self.buscar("99999999"), [])

    def test_dados_publicos_do_lugar(self):
        self.brasil = [{**MASP, "properties": {**MASP["properties"], "osm_type": "N", "osm_id": 5}}, RUA]
        achados = self.buscar("masp")
        self.assertEqual([r["osm"] for r in achados], ["N5", ""])
        marcas = {
            "phone": "+55 11 1", "website": "exemplo.com.br", "contact:instagram": "@casa",
            "website:menu": "javascript:alert(1)", "cuisine": "pizza;steak_house;x_y",
            "opening_hours": "Mo-Fr 12:00-15:00; Su,PH off", "internet_access:password": "segredo",
        }
        enderecos.dados_publicos.cache_clear()
        with patch("nucleo.enderecos._pedir", return_value=[{"extratags": marcas}]):
            r = self.client.post("/api/enderecos/lugar", {"osm": "N5"}).data
        self.assertEqual(r, {
            "telefone": "+55 11 1", "site": "https://exemplo.com.br", "cardapio": "",
            "instagram": "https://www.instagram.com/casa", "cozinha": "pizza, carnes, x y",
            "horario": "seg-sex 12:00-15:00; dom, feriados fechado",
        })
        self.assertEqual(self.client.post("/api/locais", {"nome": "Casa", **r}).status_code, 201)
        self.assertEqual(self.client.post("/api/enderecos/lugar", {"osm": "N5&x=1"}).status_code, 400)

    def test_leva_so_o_texto_e_repete_do_cache(self):
        self.buscar("masp")
        self.buscar("  masp ")
        self.assertEqual(len(self.pedidos), 2)
        self.assertLessEqual(set().union(*(p for _, p in self.pedidos)), {"q", "limit", "bbox"})

    def test_servico_fora_do_ar_e_limites(self):
        with patch("nucleo.enderecos._pedir", side_effect=enderecos.ServicoFora):
            self.assertIn("fora do ar", self.buscar("masp", 503)["detail"])
        self.buscar("masp")
        self.buscar("ab", 400)
        self.assertEqual(APIClient().post("/api/enderecos", {"q": "masp"}).status_code, 401)
