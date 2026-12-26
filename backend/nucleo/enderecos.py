"""Busca de lugares e endereços em serviços públicos.

O pedido parte do servidor e leva só o texto digitado, nada sobre a pessoa ou o
cadastro. Photon (OpenStreetMap) acha lugares e o ponto no mapa; ViaCEP, os CEPs.
"""

import re
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

import requests
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .busca import sem_acento

PHOTON = "https://photon.komoot.io/api/"
VIACEP = "https://viacep.com.br/ws/{}/json/"
CABECALHOS = {"User-Agent": "vida-app/1.0"}
BRASIL = "-74.0,-33.9,-34.7,5.3"
MAXIMO = 7
CEP = re.compile(r"^\s*(\d{5})-?(\d{3})\s*$")
NUMERO = re.compile(r"(?<![\d-])(\d{1,5})(?![\d-])")

TIPOS = {
    "restaurant": "Restaurante", "fast_food": "Restaurante", "food_court": "Restaurante",
    "bar": "Bar", "pub": "Bar", "cafe": "Café", "bakery": "Padaria", "museum": "Museu",
    "gallery": "Museu", "theatre": "Teatro", "cinema": "Cinema", "music_venue": "Casa de show",
    "nightclub": "Casa de show", "hospital": "Hospital", "clinic": "Clínica", "doctors": "Clínica",
    "dentist": "Clínica", "laboratory": "Laboratório", "pharmacy": "Farmácia", "park": "Parque",
    "nature_reserve": "Parque", "beach": "Praia", "hotel": "Hotel", "hostel": "Hotel",
    "guest_house": "Hotel", "supermarket": "Mercado", "marketplace": "Mercado", "mall": "Shopping",
    "university": "Faculdade", "college": "Faculdade", "school": "Escola", "stadium": "Estádio",
    "city": "Cidade", "town": "Cidade", "village": "Cidade",
}  # fmt: skip
# Resultados que são só um endereço, sem um nome próprio de lugar.
SEM_NOME = {"highway", "building", "boundary"}


class ServicoFora(Exception):
    pass


def _pedir(url, params=None):
    try:
        resposta = requests.get(url, params=params, headers=CABECALHOS, timeout=(3, 6))
        resposta.raise_for_status()
        return resposta.json()
    except (requests.RequestException, ValueError):
        raise ServicoFora from None


def _photon(texto, limite, **extra):
    return _pedir(PHOTON, {"q": texto, "limit": limite, **extra})["features"]


def _resultado(item, numero):
    p = item["properties"]
    longitude, latitude = item["geometry"]["coordinates"]
    e_rua = p.get("type") == "street"
    rua = p.get("name", "") if e_rua else p.get("street", "")
    # Rua sem o número no mapa: usa o que foi digitado, mas avisa que o ponto é da rua.
    aproximado = e_rua
    numero = p.get("housenumber") or (numero if e_rua else None)
    e_cidade = p.get("type") in ("city", "county", "state", "country")
    nome = p.get("name", "")
    so_endereco = p.get("osm_key") in SEM_NOME or p.get("osm_value") == "house_number"
    # Prédios às vezes têm nome próprio e às vezes repetem o endereço no lugar do nome.
    if so_endereco and not e_cidade and (e_rua or (rua and nome.startswith(rua))):
        nome = ""
    return {
        "nome": nome,
        "categoria": TIPOS.get(p.get("osm_value"), ""),
        "endereco": ", ".join(filter(None, [rua, numero if rua else None])),
        "bairro": p.get("district") or p.get("locality") or "",
        "cidade": nome if p.get("type") == "city" else p.get("city") or p.get("county") or "",
        "estado": p.get("state", ""),
        "pais": p.get("country", ""),
        "pais_codigo": p.get("countrycode", ""),
        "latitude": round(latitude, 6),
        "longitude": round(longitude, 6),
        "aproximado": aproximado,
    }


def _por_cep(cep):
    dados = _pedir(VIACEP.format(cep))
    if dados.get("erro"):
        return []
    rua, cidade = dados["logradouro"], dados["localidade"]
    resultado = {
        "nome": "",
        "categoria": "",
        "endereco": rua,
        "bairro": dados["bairro"],
        "cidade": cidade,
        "estado": dados["uf"],
        "pais": "Brasil",
        "pais_codigo": "BR",
        "latitude": None,
        "longitude": None,
        "aproximado": True,
    }
    try:
        for item in _photon(", ".join(filter(None, [rua, cidade, dados["uf"]])), 5, bbox=BRASIL):
            achado = _resultado(item, None)
            # Um ponto em outra cidade seria pior do que nenhum.
            if sem_acento(achado["cidade"]) == sem_acento(cidade):
                resultado |= {k: achado[k] for k in ("latitude", "longitude")}
                break
    except ServicoFora:
        pass  # O endereço do CEP já ajuda, mesmo sem o ponto.
    return [resultado]


@lru_cache(maxsize=300)
def procurar(texto):
    if cep := CEP.match(texto):
        return _por_cep(cep[1] + cep[2])
    achado = NUMERO.search(texto)
    numero = achado[1] if achado else None
    pedidos = [(texto, MAXIMO, {"bbox": BRASIL}), (texto, 4, {})]
    if achado:
        # Muitas ruas estão no mapa sem os números; com o número, a rua certa pode nem vir.
        sem_numero = " ".join((texto[: achado.start()] + texto[achado.end() :]).split())
        if len(sem_numero) >= 3:
            pedidos.append((sem_numero, MAXIMO, {"bbox": BRASIL}))
    itens = _varios(pedidos)

    resultados = {}
    for item in itens:
        r = _resultado(item, numero)
        chave = tuple(sem_acento(r[c]) for c in ("nome", "endereco", "cidade", "estado"))
        if any(chave[:3]):
            resultados.setdefault(chave, r)
    ordenados = sorted(resultados.values(), key=lambda r: _distancia(r, texto, numero))
    # Reserva espaço para o exterior quando há muitos resultados no Brasil.
    fora = [r for r in ordenados if r["pais_codigo"] != "BR"][:2]
    dentro = [r for r in ordenados if r["pais_codigo"] == "BR"][: MAXIMO - len(fora)]
    return [r for r in ordenados if r in dentro or r in fora]


def _varios(pedidos):
    """Faz os pedidos ao mesmo tempo. Se só alguns falharem, segue com os outros."""

    def tentar(pedido):
        texto, limite, extra = pedido
        try:
            return _photon(texto, limite, **extra)
        except ServicoFora:
            return None

    with ThreadPoolExecutor(len(pedidos)) as juntos:
        listas = list(juntos.map(tentar, pedidos))
    if all(lista is None for lista in listas):
        raise ServicoFora
    return [item for lista in listas for item in lista or []]


def _distancia(r, texto, numero):
    """Menor vem primeiro. A ordem original do serviço desempata."""
    alvo = sem_acento(texto).strip()
    cidade_exata = r["categoria"] == "Cidade" and sem_acento(r["nome"]) == alvo
    # Sem o estado: “São Paulo” deve preferir a cidade a qualquer lugar do estado.
    campos = sem_acento(" ".join([r["nome"], r["endereco"], r["bairro"], r["cidade"]]))
    palavras = [p for p in re.findall(r"\w+", alvo) if not p.isdigit() and len(p) > 2]
    faltando = sum(p not in campos for p in palavras)
    outro_numero = bool(numero) and not r["endereco"].endswith(f", {numero}")
    return (not cidade_exata, faltando, r["pais_codigo"] != "BR", outro_numero)


class DadosEndereco(serializers.Serializer):
    q = serializers.CharField(min_length=3, max_length=200)


class Enderecos(APIView):
    def post(self, request):
        entrada = DadosEndereco(data=request.data)
        entrada.is_valid(raise_exception=True)
        try:
            return Response(procurar(" ".join(entrada.validated_data["q"].split())))
        except ServicoFora:
            return Response(
                {"detail": "A busca de endereços está fora do ar. Preencha à mão e toque no mapa."},
                status=503,
            )
