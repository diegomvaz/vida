"""Completa a sugestão com as mesmas buscas do formulário: Wikipédia, catálogo da Apple e Spotify.

Só o nome da obra sai daqui. O que a pessoa contou vale mais que o que foi achado.
"""

from recordacoes import musicas, obras
from recordacoes.links import SemTitulo, endereco_da_capa, identificar
from recordacoes.models import TAGS

# Os mesmos nomes que a busca do formulário preenche.
FORMATOS = {"album": "Álbum", "faixa": "Música"}


def _mesmo_nome(um, outro):
    return musicas._simples(musicas._sem_complemento(um)) == musicas._simples(
        musicas._sem_complemento(outro)
    )


def _juntar(dados, achados, resumo, fonte, capa):
    detalhes = dict(dados["detalhes"])
    for campo, valor in achados.items():
        # O gênero achado segue as tags que as buscas já usam; o da IA é só um palpite.
        if valor and (campo == "genero" or not detalhes.get(campo)):
            detalhes[campo] = [v[:100] for v in valor if v] if campo in TAGS else valor
    return {**dados, "detalhes": detalhes, "resumo": resumo, "fonte": fonte, "capa_url": capa}


def _obra(dados):
    tipo, feitos = dados["tipo"], dados["detalhes"]
    iguais = [o for o in obras.procurar(dados["titulo"], tipo) if _mesmo_nome(o["titulo"], dados["titulo"])]
    ano = feitos.get("ano")
    # Refilmagens têm o mesmo nome: o ano desempata.
    obra = next((o for o in iguais if ano and o["ano"] == ano), iguais[0] if iguais else None)
    if not obra:
        return dados
    achados = {campo: obra[campo] for campo in ("ano", "autoria", "elenco")}
    if obra["item"]:
        try:
            extras = obras.detalhes(obra["item"], tipo)
        except obras.ServicoFora:
            extras = {}
        # Os atores do artigo são os principais; os de fora só entram sem eles.
        achados |= {c: v for c, v in extras.items() if v and not (c == "elenco" and achados["elenco"])}
    return _juntar(dados, achados, obra["resumo"], obra["fonte"], obra["imagem"])


def _musica(dados, especie):
    titulo, artistas = dados["titulo"], dados["detalhes"].get("artistas", [])
    do_link = next((a for a in map(identificar, dados["links"]) if a and a[0] == "spotify"), None)
    capa = ""
    if do_link:
        if do_link[1] not in ("track", "album"):
            return dados
        especie = "album" if do_link[1] == "album" else "faixa"
        try:
            capa = endereco_da_capa(do_link[1], do_link[2])
        except SemTitulo:
            pass
    nomes = {musicas._simples(a) for a in artistas}
    som = None
    try:
        for s in musicas.procurar(" ".join([titulo, *artistas[:1]])[:150]):
            artista = musicas._simples(s["artista"])
            if (
                (not especie or s["especie"] == especie)
                and _mesmo_nome(s["titulo"], titulo)
                # Sem saber quem canta, pode ser qualquer regravação.
                and any(n and (n in artista or artista in n) for n in nomes)
            ):
                som = s
                break
    except obras.ServicoFora:
        pass
    artigo = {"resumo": "", "fonte": ""}
    if artistas:
        try:
            artigo = musicas.detalhes(titulo, artistas[0], especie or (som["especie"] if som else "faixa"))
        except obras.ServicoFora:
            pass
    achados = {"ano": som["ano"], "genero": [som["genero"]]} if som else {}
    achados["formato"] = [FORMATOS.get(especie or (som["especie"] if som else ""), "")]
    return _juntar(
        dados, achados, artigo["resumo"], artigo["fonte"] or (som["fonte"] if som else ""),
        capa or (som["imagem"] if som else ""),
    )


def completar(dados, especie=""):
    """Se nada for achado, limpa o resumo, a fonte e a capa da obra anterior."""
    dados = {**dados, "resumo": "", "fonte": "", "capa_url": ""}
    if not dados["titulo"].strip():
        return dados
    if dados["tipo"] == "musica":
        return _musica(dados, especie)
    if dados["tipo"] in obras.PALAVRA:
        try:
            return _obra(dados)
        except obras.ServicoFora:
            pass
    return dados
