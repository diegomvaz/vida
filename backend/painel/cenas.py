"""Ilustrações e um som para as recordações de exemplo, criados na hora.

São desenhos, e não fotos de banco de imagens, para não depender da licença de ninguém.
"""

import math
import random
import struct
import wave
from functools import lru_cache
from io import BytesIO
from pathlib import Path

import reportlab
from PIL import Image, ImageDraw, ImageFont

L, A = 1200, 800
# Desenha maior e reduz no fim, para as bordas saírem lisas.
E = 2
FONTE = Path(reportlab.__file__).parent / "fonts" / "VeraBd.ttf"


TAXA = 11025


@lru_cache(maxsize=None)
def dedilhado(notas=(45, 52, 57, 60, 64, 60, 57, 52, 43, 50, 55, 59, 62, 59, 55, 50), passo=0.42):
    """Um violão simulado, em WAV: cada corda é um ruído que se repete e vai amaciando."""
    sorteio = random.Random(5)
    som = [0.0] * int(TAXA * (len(notas) * passo + 2))
    for i, nota in enumerate(notas):
        corda = [sorteio.uniform(-1, 1) for _ in range(int(TAXA / (440 * 2 ** ((nota - 69) / 12))))]
        inicio = int(i * passo * TAXA)
        for j in range(min(TAXA * 2, len(som) - inicio)):
            k = j % len(corda)
            som[inicio + j] += corda[k]
            corda[k] = 0.498 * (corda[k] + corda[(k + 1) % len(corda)])
    maior = max(map(abs, som))
    saida = BytesIO()
    with wave.open(saida, "wb") as arquivo:
        arquivo.setparams((1, 2, TAXA, 0, "NONE", ""))
        arquivo.writeframes(b"".join(struct.pack("<h", int(v / maior * 26000)) for v in som))
    return saida.getvalue()


def _degrade(largura, altura, cima, baixo):
    mascara = Image.linear_gradient("L").resize((largura, altura))
    return Image.composite(
        Image.new("RGB", mascara.size, baixo), Image.new("RGB", mascara.size, cima), mascara
    )


class Tela:
    """Desenha em coordenadas de 1200 × 800, qualquer que seja a escala."""

    def __init__(self, cima, baixo, largura=L, altura=A):
        self.largura, self.altura = largura, altura
        self.imagem = _degrade(largura * E, altura * E, cima, baixo)
        self.lapis = ImageDraw.Draw(self.imagem, "RGBA")

    def circulo(self, x, y, raio, cor):
        self.lapis.ellipse([(x - raio) * E, (y - raio) * E, (x + raio) * E, (y + raio) * E], fill=cor)

    def oval(self, x0, y0, x1, y1, cor):
        self.lapis.ellipse([x0 * E, y0 * E, x1 * E, y1 * E], fill=cor)

    def caixa(self, x0, y0, x1, y1, cor, raio=0):
        self.lapis.rounded_rectangle([x0 * E, y0 * E, x1 * E, y1 * E], raio * E, fill=cor)

    def forma(self, pontos, cor):
        self.lapis.polygon([(x * E, y * E) for x, y in pontos], fill=cor)

    def onda(self, y, altura, passo, cor, fase=0.0):
        topo = [(x, y + altura * math.sin(x / passo + fase) + altura / 2 * math.sin(x / passo * 2.3 + fase * 3))
                for x in range(0, self.largura + 20, 20)]
        self.forma([*topo, (self.largura, self.altura), (0, self.altura)], cor)

    def texto(self, x, y, texto, tamanho, cor):
        fonte = ImageFont.truetype(str(FONTE), tamanho * E)
        self.lapis.multiline_text((x * E, y * E), texto, font=fonte, fill=cor, spacing=8 * E)

    def jpeg(self):
        saida = BytesIO()
        self.imagem.resize((self.largura, self.altura), Image.LANCZOS).save(saida, "JPEG", quality=84)
        return saida.getvalue()


@lru_cache(maxsize=None)
def praia(cima, baixo, mar="#2f6f8f", areia="#ecd3a2", sol="#fff1c9"):
    t = Tela(cima, baixo)
    t.circulo(820, 400, 130, sol + "40")
    t.circulo(820, 400, 85, sol)
    t.forma([(0, 470), (0, 400), (130, 330), (260, 400), (330, 380), (470, 470)], "#33505a")
    t.caixa(0, 465, L, A, mar)
    for i in range(9):
        meio = 150 - i * 12
        t.caixa(820 - meio, 485 + i * 17, 820 + meio, 490 + i * 17, sol + "88", 2)
    t.onda(650, 10, 90, "#ffffffbb")
    t.onda(664, 10, 90, areia)
    t.forma([(255, 740), (268, 740), (300, 560), (292, 558)], "#6b4a35")
    t.forma([(170, 600), (300, 520), (425, 625), (298, 588)], "#d2553f")
    t.forma([(260, 592), (300, 520), (340, 600), (298, 588)], "#f6e7cf")
    return t.jpeg()


@lru_cache(maxsize=None)
def montanhas(cima, baixo, tons=("#8fa6a3", "#5f7d78", "#36544f", "#1f3733")):
    t = Tela(cima, baixo)
    t.circulo(300, 230, 62, "#fff6dc")
    for i, cor in enumerate(tons):
        t.onda(360 + i * 105, 75 - i * 12, 150 - i * 18, cor, i * 1.9)
    sorteio = random.Random(4)
    for _ in range(26):
        x, y = sorteio.randrange(L), sorteio.randrange(690, 790)
        for j in range(3):
            t.forma([(x - 26 + j * 5, y - j * 26), (x + 26 - j * 5, y - j * 26), (x, y - 50 - j * 26)], "#142724")
    return t.jpeg()


@lru_cache(maxsize=None)
def casario(cima, baixo, rio=None):
    t = Tela(cima, baixo)
    t.circulo(960, 190, 60, "#fff3d0")
    sorteio = random.Random(11)
    cores = ("#e8b04b", "#d96f4e", "#f3e3c3", "#7fa7a0", "#c9544b", "#e9c9a0", "#5d8299")
    for fila, base in enumerate((560, 690, 860)):
        x = -30 - fila * 35
        while x < L:
            largura, altura = sorteio.randrange(95, 150), sorteio.randrange(170, 270)
            topo = base - altura
            t.caixa(x, topo, x + largura, A, sorteio.choice(cores))
            t.forma([(x - 6, topo), (x + largura + 6, topo), (x + largura / 2, topo - 46)], "#a2452f")
            for coluna in range(2):
                for linha in range(2):
                    jx, jy = x + largura * (0.2 + 0.38 * coluna), topo + 34 + linha * 62
                    t.caixa(jx, jy, jx + largura * 0.22, jy + 38, "#38424d", 3)
            x += largura + 4
    if rio:
        t.caixa(0, 640, L, A, rio)
        for i in range(14):
            x, y = sorteio.randrange(L), sorteio.randrange(655, 790)
            t.caixa(x, y, x + 130, y + 4, "#ffffff55", 2)
    return t.jpeg()


@lru_cache(maxsize=None)
def palco(luz_a="#ff5d8f", luz_b="#5ec8ff"):
    t = Tela("#120c24", "#33184a")
    for x, alvo, cor in ((150, 420, luz_a), (420, 260, luz_b), (780, 900, luz_a), (1050, 760, luz_b)):
        t.forma([(x - 12, 0), (x + 12, 0), (alvo + 130, 620), (alvo - 130, 620)], cor + "55")
    t.caixa(0, 575, L, 640, "#0c0818")
    for x in (430, 600, 770):
        t.circulo(x, 408, 27, "#0a0714")
        t.caixa(x - 30, 438, x + 30, 580, "#0a0714", 16)
        t.forma([(x - 70, 505), (x + 62, 468), (x + 66, 482), (x - 60, 530)], "#0a0714")
    sorteio = random.Random(8)
    for x in range(-10, L, 58):
        y = sorteio.randrange(660, 715)
        t.circulo(x, y, 34, "#07050e")
        t.caixa(x - 44, y + 28, x + 44, A, "#07050e", 22)
        if sorteio.random() < 0.4:
            t.caixa(x + 24, y - 90, x + 40, y + 60, "#07050e", 8)
    return t.jpeg()


@lru_cache(maxsize=None)
def mesa(toalha, prato, comida):
    t = Tela(toalha, toalha)
    for x in range(0, L, 160):
        t.caixa(x, 0, x + 80, A, "#ffffff16")
    for y in range(0, A, 160):
        t.caixa(0, y, L, y + 80, "#ffffff16")
    t.circulo(612, 414, 292, "#00000028")
    t.circulo(600, 400, 290, prato)
    t.circulo(600, 400, 218, "#00000010")
    t.circulo(600, 400, 208, comida)
    sorteio = random.Random(3)
    for _ in range(42):
        angulo, raio = sorteio.random() * 6.3, 180 * math.sqrt(sorteio.random())
        cor = sorteio.choice(("#4f8a4b", "#f6e3b4", "#c8402f", "#f2b441"))
        t.circulo(600 + raio * math.cos(angulo), 400 + raio * math.sin(angulo), sorteio.randrange(9, 24), cor)
    t.caixa(205, 220, 223, 610, "#e9ecee", 9)
    for i in range(4):
        t.caixa(188 + i * 14, 180, 196 + i * 14, 290, "#e9ecee", 4)
    t.caixa(975, 190, 1003, 610, "#e9ecee", 14)
    t.circulo(1060, 130, 82, "#f7f7f4")
    t.circulo(1060, 130, 64, "#7a4a2b")
    return t.jpeg()


@lru_cache(maxsize=None)
def sala(parede, sofa):
    t = Tela(parede, parede)
    t.caixa(0, 620, L, A, "#b98b5e")
    t.caixa(120, 90, 480, 430, "#ffffff", 6)
    t.caixa(136, 106, 464, 414, "#a9d3e4")
    t.circulo(390, 180, 34, "#fff3c4")
    t.forma([(136, 414), (136, 340), (250, 280), (360, 350), (464, 310), (464, 414)], "#7fa68a")
    t.caixa(294, 106, 306, 414, "#ffffff")
    for x, cor in ((640, "#d2553f"), (770, "#2f6f8f"), (900, "#e8b04b")):
        t.caixa(x, 150, x + 100, 290, "#ffffff")
        t.caixa(x + 12, 162, x + 88, 278, cor)
    t.caixa(560, 430, 1040, 620, sofa, 30)
    t.caixa(530, 520, 1070, 670, sofa, 34)
    t.caixa(530, 520, 1070, 670, "#ffffff1c", 34)
    t.caixa(610, 460, 720, 560, "#f3dfb4", 16)
    t.caixa(360, 600, 440, 690, "#c46a45", 8)
    for dx, dy in ((-70, -110), (-30, -160), (25, -165), (70, -115)):
        t.forma([(390, 605), (410, 605), (400 + dx + 20, 600 + dy), (400 + dx - 20, 600 + dy)], "#3f7a55")
    return t.jpeg()


@lru_cache(maxsize=None)
def galeria_de_arte():
    t = Tela("#f1efe9", "#e2ded4")
    t.caixa(0, 640, L, A, "#a98f73")
    for i, (x, y, w, h) in enumerate(((90, 170, 250, 310), (430, 120, 360, 380), (880, 190, 230, 270))):
        t.caixa(x - 10, y - 10, x + w + 10, y + h + 10, "#3b2f26")
        t.caixa(x, y, x + w, y + h, ("#e8b04b", "#24485a", "#d96f4e")[i])
        t.circulo(x + w * 0.62, y + h * 0.36, w * 0.2, ("#d2553f", "#f2a65a", "#f3e3c3")[i])
        t.forma([(x, y + h), (x, y + h * 0.7), (x + w * 0.45, y + h * 0.5), (x + w, y + h * 0.8), (x + w, y + h)],
                ("#2f6f8f", "#7fa7a0", "#38424d")[i])
    for x, cor in ((520, "#38424d"), (610, "#a2452f")):
        t.circulo(x, 478, 26, "#3a2a22")
        t.caixa(x - 34, 508, x + 34, 650, cor, 22)
        t.caixa(x - 24, 630, x + 24, 740, "#22282e", 8)
    return t.jpeg()


@lru_cache(maxsize=None)
def objeto(tipo, fundo, cor):
    """Foto de produto, para as compras."""
    t = Tela(fundo, "#f4f1ea")
    t.oval(330, 660, 870, 730, "#00000022")
    if tipo == "violao":
        t.caixa(575, 60, 625, 430, "#4a2f1e", 6)
        t.caixa(560, 40, 640, 120, "#33200f", 10)
        t.circulo(600, 400, 115, cor)
        t.circulo(600, 555, 150, cor)
        t.circulo(600, 440, 44, "#2a1a0e")
        t.caixa(545, 590, 655, 608, "#33200f", 4)
        for i in range(6):
            t.caixa(583 + i * 6, 70, 584 + i * 6, 600, "#f3e9d8")
    elif tipo == "fone":
        t.lapis.arc([370 * E, 170 * E, 830 * E, 630 * E], 180, 360, fill=cor, width=38 * E)
        for x in (385, 815):
            t.caixa(x - 55, 390, x + 55, 610, cor, 46)
            t.caixa(x - 28, 420, x + 28, 580, "#ffffff30", 26)
    else:  # bicicleta
        for x in (400, 800):
            t.lapis.ellipse([(x - 145) * E, 395 * E, (x + 145) * E, 685 * E], outline="#22282e", width=17 * E)
            t.circulo(x, 540, 14, "#22282e")
        for a, b in (((400, 540), (520, 340)), ((520, 340), (740, 340)), ((740, 340), (590, 540)),
                     ((590, 540), (520, 340)), ((400, 540), (590, 540)), ((800, 540), (725, 270))):
            t.lapis.line([a[0] * E, a[1] * E, b[0] * E, b[1] * E], fill=cor, width=16 * E)
        t.caixa(465, 305, 570, 328, "#22282e", 10)
        t.caixa(690, 256, 790, 274, "#22282e", 8)
    return t.jpeg()


@lru_cache(maxsize=None)
def capa(titulo, cima, baixo, detalhe, motivo):
    """Capa de livro ou cartaz de filme, com um desenho próprio."""
    t = Tela(cima, baixo, 800, 1200)
    if motivo == "sol":
        t.circulo(400, 680, 210, detalhe)
        t.onda(800, 34, 110, "#00000055")
        t.onda(920, 34, 130, "#00000077", 2)
    elif motivo == "estrada":
        t.circulo(560, 520, 100, detalhe)
        t.caixa(0, 640, 800, 1200, "#00000050")
        t.forma([(385, 640), (415, 640), (680, 1200), (120, 1200)], "#00000088")
        for i in range(5):
            t.caixa(396 - i, 670 + i * 100, 404 + i, 710 + i * 100, detalhe)
    elif motivo == "folhas":
        for i in range(9):
            x, y, lado = 80 + i * 80, 940 - (i % 3) * 150, 1 if i % 2 else -1
            t.forma([(x, 1200), (x + 12, 1200), (x + 60 * lado, y - 190), (x + 30 * lado, y - 60)], detalhe)
    else:  # janelas
        for coluna in range(5):
            for linha in range(6):
                acesa = (coluna * 7 + linha * 5) % 3 == 0
                x, y = 110 + coluna * 122, 460 + linha * 118
                t.caixa(x, y, x + 84, y + 82, detalhe if acesa else "#00000050", 4)
    # Bem abaixo: a galeria corta o alto da capa, e a classificação cobre o canto do que sobra.
    t.texto(64, 320, titulo, 74, "#fffaf0")
    return t.jpeg()


@lru_cache(maxsize=None)
def rosto(fundo, pele, roupa, cabelo, comprido=False):
    t = Tela(fundo, fundo, 480, 480)
    if comprido:
        t.caixa(128, 110, 352, 390, cabelo, 100)
    t.caixa(204, 270, 276, 390, pele, 30)
    t.oval(204, 285, 276, 345, "#00000018")
    t.oval(70, 358, 410, 700, roupa)
    t.oval(200, 335, 280, 395, pele)
    t.circulo(240, 170, 100, cabelo)
    t.oval(158, 118, 322, 318, pele)
    t.lapis.pieslice([150 * E, 72 * E, 330 * E, 252 * E], 180, 360, fill=cabelo)
    for x in (206, 274):
        t.circulo(x, 214, 8, "#2a211c")
    t.lapis.arc([208 * E, 228 * E, 272 * E, 280 * E], 25, 155, fill="#7c3b30", width=6 * E)
    return t.jpeg()
