"""Dados fictícios para ver o app funcionando. Só roda com DEBUG ligado.

Todo registro criado aqui tem um id com o prefixo `fa15e000`. É assim que
`--limpar` remove só os exemplos, sem tocar no que foi cadastrado de verdade.
"""

import random
from datetime import datetime, time, timedelta
from io import BytesIO
from uuid import UUID, uuid4

from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

from estudos.models import (
    Avaliacao,
    Certificado,
    Curso,
    Disciplina,
    Material,
    Sessao,
    Topico,
)
from nucleo import arquivos
from nucleo.models import Local, Pessoa
from recordacoes.models import Recordacao
from saude.models import Atividade, Consulta, Exame, Peso, Profissional, Refeicao
from tarefas.models import Execucao, Tarefa
from tarefas.repeticao import proxima_do_calendario

FAIXA = (
    UUID("fa15e000-0000-0000-0000-000000000000"),
    UUID("fa15e000-ffff-ffff-ffff-ffffffffffff"),
)
# Na ordem em que podem ser apagados: consultas protegem profissionais.
MODELOS = [Tarefa, Exame, Consulta, Profissional, Refeicao, Peso, Atividade, Recordacao, Curso, Pessoa, Local]


def pdf_simples(titulo, texto):
    saida = BytesIO()
    pagina = Canvas(saida, pagesize=A4)
    pagina.setTitle(titulo)
    pagina.setFont("Helvetica-Bold", 16)
    pagina.drawString(72, 760, titulo)
    pagina.setFont("Helvetica", 12)
    pagina.drawString(72, 730, texto)
    pagina.save()
    return saida.getvalue()


def foto_simples(cor_a, cor_b):
    """Uma paisagem abstrata, para as recordações de exemplo não ficarem sem foto."""
    ceu = Image.linear_gradient("L").resize((1200, 800))
    foto = Image.composite(Image.new("RGB", ceu.size, cor_b), Image.new("RGB", ceu.size, cor_a), ceu)
    desenho = ImageDraw.Draw(foto)
    desenho.ellipse((820, 150, 980, 310), fill="#fff4d6")
    desenho.polygon([(0, 800), (0, 560), (380, 380), (760, 640), (1200, 470), (1200, 800)], fill="#2f3b36")
    saida = BytesIO()
    foto.save(saida, "JPEG", quality=85)
    return saida.getvalue()


def rosto_simples(fundo, pele, roupa):
    foto = Image.new("RGB", (480, 480), fundo)
    desenho = ImageDraw.Draw(foto)
    desenho.ellipse((70, 330, 410, 700), fill=roupa)
    desenho.ellipse((150, 100, 330, 320), fill=pele)
    saida = BytesIO()
    foto.save(saida, "JPEG", quality=85)
    return saida.getvalue()


def limpar():
    return sum(m.objects.filter(id__range=FAIXA).delete()[0] for m in MODELOS)


def novo(modelo, **campos):
    return modelo.objects.create(id=UUID("fa15e000" + uuid4().hex[8:]), **campos)


class Command(BaseCommand):
    help = "Cria dados fictícios (recria se já existirem). Use --limpar para removê-los."

    def add_arguments(self, parser):
        parser.add_argument("--limpar", action="store_true", help="só remove os exemplos")

    @transaction.atomic
    def handle(self, limpar=False, **opcoes):
        if not settings.DEBUG:
            raise CommandError("Este comando só funciona com DEBUG ligado.")
        removidos = globals()["limpar"]()
        if limpar:
            self.stdout.write(f"{removidos} registros de exemplo removidos.")
            return
        self.sorteio = random.Random(7)
        self.hoje = timezone.localdate()
        self.pessoas_e_locais()
        self.tarefas()
        self.saude()
        self.recordacoes()
        self.estudos()
        self.stdout.write("Dados de exemplo criados. Para remover: manage.py popular --limpar")

    def dia(self, dias):
        return self.hoje + timedelta(days=dias)

    def momento(self, dias, hora, minuto=0):
        return timezone.make_aware(datetime.combine(self.dia(dias), time(hora, minuto)))

    def pessoas_e_locais(self):
        self.p = {}
        for nome, apelido, vinculo, em, idade, conheci, obs in (
            ("Marina Duarte", "Má", "amizade", 0, 34, "Na faculdade, no primeiro dia de aula.", "Alérgica a camarão. Adora plantas e café coado."),
            ("Rafael Nogueira", "Rafa", "amizade", 3, 36, "Banda da escola.", "Ideia de presente: vinil do Clube da Esquina."),
            ("Helena Prado", "Vó Lena", "familia", 6, 81, "", "Gosta de ligação aos domingos. Receita do bolo de fubá está no caderno azul."),
            ("Antônio Prado", "", "familia", 47, 58, "", "Torce pelo Bahia."),
            ("Beatriz Prado", "Bia", "familia", 120, 29, "", "Veste M. Está aprendendo cerâmica."),
            ("Caio Menezes", "", "trabalho", 75, None, "Projeto de migração de dados.", ""),
            ("Júlia Sampaio", "Ju", "amizade", 200, 33, "Aula de dança.", "Vegetariana."),
            ("Dra. Lívia Torres", "", "profissional", None, None, "", ""),
            ("Dr. Paulo Siqueira", "", "profissional", None, None, "", ""),
            ("Dra. Renata Alves", "", "profissional", None, None, "", ""),
            ("Dr. Otávio Lemos", "", "profissional", None, None, "", ""),
            ("Seu Jorge Encanador", "", "profissional", None, None, "Indicação do porteiro.", "Atende aos sábados."),
            ("Prof. Marcos Leal", "", "outro", None, None, "", ""),
        ):
            aniversario = self.dia(em) if em is not None else None
            self.p[nome.split()[1] if nome[:2] in ("Dr", "Se", "Pr") else nome.split()[0]] = novo(
                Pessoa,
                nome=nome,
                apelido=apelido,
                vinculo=vinculo,
                aniversario_dia=aniversario and aniversario.day,
                aniversario_mes=aniversario and aniversario.month,
                aniversario_ano=aniversario.year - idade if idade else None,
                telefone="(00) 90000-0000" if vinculo != "outro" else "",
                email=f"{nome.split()[0].lower()}@exemplo.com" if vinculo == "amizade" else "",
                como_conheci=conheci,
                observacoes=obs,
            )
        for quem, cores in (
            ("Júlia", ("#f0c987", "#8d5a3b", "#28536b")),
            ("Rafael", ("#a9c5a0", "#e2b48f", "#7b2d26")),
            ("Beatriz", ("#c9b6e4", "#c68863", "#2f3b36")),
        ):
            arquivos.guardar("pessoa", self.p[quem], "perfil", "perfil.jpg", rosto_simples(*cores))
        bairros = {
            "masp": "Bela Vista", "pina": "Luz", "circo": "Lapa", "pelo": "Centro", "bistro": "Pinheiros",
            "clinica": "Vila Mariana", "lab": "Vila Mariana", "campus": "Santana", "cantina": "Bela Vista",
            "cafe": "Pinheiros", "praia": "Copacabana", "bar": "Lapa", "porto": "Vitória",
        }
        self.l = {
            chave: novo(
                Local, nome=nome, categoria=categoria, bairro=bairros.get(chave, ""), cidade=cidade, pais=pais, latitude=lat, longitude=lon
            )
            for chave, nome, categoria, cidade, pais, lat, lon in (
                ("masp", "MASP", "Museu", "São Paulo", "Brasil", "-23.561414", "-46.655881"),
                ("pina", "Pinacoteca", "Museu", "São Paulo", "Brasil", "-23.534350", "-46.633900"),
                ("circo", "Circo Voador", "Casa de show", "Rio de Janeiro", "Brasil", "-22.913000", "-43.180300"),
                ("pelo", "Pelourinho", "Bairro histórico", "Salvador", "Brasil", "-12.971800", "-38.508500"),
                ("inhotim", "Inhotim", "Museu", "Brumadinho", "Brasil", "-20.123800", "-44.220300"),
                ("chapada", "Chapada Diamantina", "Parque", "Lençóis", "Brasil", "-12.560600", "-41.390000"),
                ("lisboa", "Lisboa", "Cidade", "Lisboa", "Portugal", "38.722300", "-9.139300"),
                ("porto", "Livraria Lello", "Livraria", "Porto", "Portugal", "41.146900", "-8.614800"),
                ("cantina", "Cantina da Nona", "Restaurante", "São Paulo", "Brasil", None, None),
                ("cafe", "Café do Largo", "Café", "São Paulo", "Brasil", None, None),
                ("praia", "Praia de Copacabana", "Praia", "Rio de Janeiro", "Brasil", "-22.971100", "-43.182200"),
                ("bar", "Bar do Samba", "Bar", "Rio de Janeiro", "Brasil", None, None),
                ("bistro", "Bistrô da Esquina", "Restaurante", "São Paulo", "Brasil", None, None),
                ("clinica", "Clínica Vila Nova", "Clínica", "São Paulo", "Brasil", None, None),
                ("lab", "Laboratório Central", "Laboratório", "São Paulo", "Brasil", None, None),
                ("campus", "Campus Norte", "Faculdade", "São Paulo", "Brasil", None, None),
            )
        }

    def tarefa(self, titulo, prazo, area="outras", historico=(), pessoas=(), **campos):
        regra = campos.get("regra_repeticao")
        if campos.get("repeticao") == "calendario":
            regra["ancora"] = self.dia(prazo).isoformat()
        t = novo(
            Tarefa,
            titulo=titulo,
            area=area,
            proximo_prazo=None if prazo is None else self.dia(prazo),
            **campos,
        )
        t.pessoas.set(self.p[nome] for nome in pessoas)
        for dias, resultado, *resto in historico:
            Execucao.objects.create(
                tarefa=t,
                data=self.dia(-dias),
                resultado=resultado,
                observacao=resto[0] if resto else "",
                profissional=resto[1] if len(resto) > 1 else None,
                prazo_anterior=self.dia(-dias),
            )
        return t

    def tarefas(self):
        def semanal(*dias, intervalo=1):
            return {
                "repeticao": "calendario",
                "regra_repeticao": {"frequencia": "semanal", "intervalo": intervalo, "dias_semana": list(dias)},
            }

        def mensal(dia, intervalo=1):
            return {
                "repeticao": "calendario",
                "regra_repeticao": {"frequencia": "mensal", "intervalo": intervalo, "dias_mes": [dia]},
            }

        def apos(n, unidade="dias"):
            return {"repeticao": "apos_conclusao", "regra_repeticao": {"intervalo": n, "unidade": unidade}}

        jorge = self.p["Jorge"]
        ontem = self.dia(-1)
        sabado = (
            proxima_do_calendario(
                {"frequencia": "semanal", "intervalo": 1, "dias_semana": [5], "ancora": ontem.isoformat()}, ontem
            )
            - self.hoje
        ).days
        feitas = [(7, "feita"), (14, "feita"), (21, "pulada"), (28, "feita"), (35, "feita")]
        t = self.tarefa
        t("Regar as plantas da varanda", 0, "outras", [(3, "feita"), (6, "feita"), (10, "feita")], **apos(3))
        t("Lavar roupa clara", 0, "roupa", feitas, **semanal(self.hoje.weekday()))
        t("Responder o síndico sobre a obra", 0, prioridade="alta", detalhes="Confirmar:\n\n- horário permitido\n- uso do elevador de serviço")
        t("Comprar ração e areia do gato", 0)
        t("Ligar para a vó", 0, pessoas=("Helena",), **semanal(self.hoje.weekday()))
        filtro = t("Trocar o filtro de água", -4, "manutencao", [(94, "feita", "Refil original"), (186, "feita", "Refil original"), (280, "feita")], prioridade="alta", detalhes="1. Fechar o registro\n2. Girar o refil para a **esquerda**\n3. Deixar correr água por 2 minutos", **apos(90))
        arquivos.guardar("tarefa", filtro, "documento", "modelo-do-filtro.jpg", foto_simples("#9fc3d8", "#f0ece0"))
        arquivos.guardar("tarefa", filtro, "documento", "garantia.pdf", pdf_simples("Garantia (exemplo)", "Documento fictício."))
        t("Limpar os armários da cozinha", -2, "limpeza", [(62, "feita"), (121, "feita")], **apos(2, "meses"))
        t("Devolver o livro da Marina", -9, pessoas=("Marina",))
        t("Trocar a roupa de cama", sabado, "roupa", feitas, **semanal(5))
        t("Aspirar a casa", sabado, "limpeza", feitas, **semanal(5))
        t("Lavar o banheiro", sabado + 1, "limpeza", feitas[:3], **semanal(6))
        t("Pagar o condomínio", 12, "outras", [(18, "feita"), (48, "feita")], **mensal(self.dia(12).day))
        t("Limpar o ar-condicionado", 21, "manutencao", [(69, "feita", "Limpeza completa", jorge)], **apos(90))
        t("Revisar a caixa de gordura", 40, "manutencao", [(140, "feita", "Trocou a vedação", jorge)], **apos(6, "meses"))
        t("Organizar as fotos da viagem", 5, pessoas=("Marina", "Rafael"))
        t("Levar o casaco para consertar", 2, "roupa")
        t("Descobrir de onde vem o barulho da geladeira", None, "manutencao", prioridade="baixa")
        t("Doar as roupas que não uso", None, "roupa", prioridade="baixa")
        t("Pintar a parede do escritório", None, "manutencao", situacao="pausada")
        t("Instalar a prateleira da sala", -6, "manutencao", [(6, "feita", "Usou bucha de 8 mm")], situacao="concluida")
        t("Renovar o passaporte", -15, historico=[(15, "feita")], situacao="concluida")
        t("Passar aspirador no carro", 0, "limpeza", [(0, "feita")], situacao="concluida")

    def ligada(self, titulo, prazo, origem):
        tipo = ContentType.objects.get_for_model(origem)
        return self.tarefa(titulo, prazo, origem_tipo=tipo, origem_id=origem.pk)

    def saude(self):
        cardapio = {
            "cafe": (7, 0.9, (("Café com leite, pão integral e ovo", 380), ("Iogurte com granola e banana", 320), ("Tapioca com queijo", 350), ("Vitamina de mamão e aveia", 290))),
            "almoco": (12, 0.95, (("Arroz, feijão, frango grelhado e salada", 650), ("Macarrão ao molho de tomate", 720), ("Salada de grão-de-bico", 480), ("Peixe assado com legumes", 540), ("Prato feito do restaurante", 850))),
            "lanche": (16, 0.45, (("Maçã", 80), ("Café e pão de queijo", 260), ("Castanhas", 180))),
            "jantar": (20, 0.85, (("Sopa de legumes", 280), ("Omelete com salada", 410), ("Sanduíche natural", 430), ("Pizza de margherita", 820), ("Wrap de frango", 460))),
        }
        for d in range(120):
            for tipo, (hora, chance, opcoes) in cardapio.items():
                if self.sorteio.random() < chance and self.momento(-d, hora) < timezone.now():
                    descricao, calorias = self.sorteio.choice(opcoes)
                    novo(
                        Refeicao,
                        data_hora=self.momento(-d, hora, self.sorteio.randrange(60)),
                        tipo=tipo,
                        descricao=descricao,
                        # Algumas ficam sem estimativa, como acontece na vida real.
                        calorias=None if self.sorteio.random() < 0.05 else calorias,
                    )
        for tipo in ("cafe", "almoco"):
            descricao, calorias = cardapio[tipo][2][0]
            novo(Refeicao, data_hora=self.momento(-121, 8), tipo=tipo, descricao=descricao, calorias=calorias, favorita=True)

        # O peso real é descartado: se já houver um seu no dia, ele fica.
        ocupados = set(Peso.objects.values_list("data", flat=True))
        for d in range(1, 300, 3):
            if self.dia(-d) not in ocupados:
                kg = 78 + d * 0.021 + self.sorteio.uniform(-0.5, 0.5)
                novo(Peso, data=self.dia(-d), peso_kg=f"{kg:.1f}")

        treinos = (
            [("Supino reto", 10, 40), ("Supino reto", 8, 45), ("Desenvolvimento", 10, 16), ("Tríceps na polia", 12, 25)],
            [("Agachamento", 10, 60), ("Agachamento", 8, 70), ("Leg press", 12, 140), ("Panturrilha", 15, 50)],
        )
        for d in range(1, 380):
            if self.sorteio.random() > (0.55 if d < 120 else 0.38):
                continue
            modalidade = self.sorteio.choice(("Musculação", "Musculação", "Corrida", "Corrida", "Caminhada", "Bicicleta", "Ioga"))
            distancia = {"Corrida": (4, 8), "Caminhada": (3, 5), "Bicicleta": (12, 25)}.get(modalidade)
            a = novo(
                Atividade,
                data=self.dia(-d),
                modalidade=modalidade,
                distancia_km=f"{self.sorteio.uniform(*distancia):.1f}" if distancia else None,
                esforco=self.sorteio.choice((None, 2, 3, 4)),
            )
            if modalidade == "Musculação":
                for ordem, (exercicio, repeticoes, carga) in enumerate(treinos[d % 2]):
                    a.series.create(ordem=ordem, exercicio=exercicio, repeticoes=repeticoes, carga_kg=carga)

        clinica, lab = self.l["clinica"], self.l["lab"]
        livia, paulo, renata, otavio = (
            novo(Profissional, pessoa=self.p[nome], especialidade=especialidade, registro="CRM 000000 (fictício)", local=clinica)
            for nome, especialidade in (("Lívia", "Clínica geral"), ("Paulo", "Cardiologia"), ("Renata", "Dermatologia"), ("Otávio", "Urologia"))
        )

        def consulta(quem, dias, hora, motivo, **campos):
            campos.setdefault("situacao", "realizada" if dias < 0 else "agendada")
            return novo(Consulta, profissional=quem, data_hora=self.momento(dias, hora), local=clinica, motivo=motivo, **campos)

        def exame(origem, nome, dias, valores=(), **campos):
            """`origem` pode ser uma consulta, várias ou nenhuma."""
            if valores:
                campos["situacao"] = "com_resultado"
            if dias is not None:
                campos["data_realizacao"] = self.dia(dias)
            e = novo(Exame, nome=nome, **campos)
            e.consultas.set(origem if isinstance(origem, tuple) else (origem,))
            for ordem, (marcador, valor, unidade, minimo, maximo) in enumerate(valores):
                e.resultados.create(ordem=ordem, marcador=marcador, valor=str(valor), unidade=unidade, referencia_min=minimo, referencia_max=maximo)
            return e

        gerais = [
            consulta(livia, -780, 10, "Consulta anual", anotacoes="Exames pedidos."),
            consulta(livia, -410, 10, "Consulta anual", anotacoes="Exames pedidos."),
            consulta(
                livia, -40, 9, "Consulta anual",
                perguntas=[{"texto": "Preciso repetir os exames todo ano?", "respondida": True}, {"texto": "Posso voltar a correr?", "respondida": True}],
                anotacoes="Manter a rotina de atividade física.\n\n- Repetir exames em 6 meses\n- Trazer os resultados na volta",
                retorno_previsto=self.dia(25),
            ),
        ]
        for origem, dias, glicose, vitamina, hemoglobina in zip(gerais, (-760, -395, -32), (101, 96, 88), (22, 31, 41), ("14,2", "14,1", "14,6")):
            exame(origem, "Exames de sangue", dias, [("Glicose", glicose, "mg/dL", 70, 99), ("Vitamina D", vitamina, "ng/mL", 30, 100), ("Hemoglobina", hemoglobina, "g/dL", 13, 17)], local=lab)
        self.ligada("Marcar retorno com Dra. Lívia Torres", 11, gerais[-1])

        cardios = [consulta(paulo, -560, 14, "Avaliação de rotina"), consulta(paulo, -200, 14, "Acompanhamento", anotacoes="Pressão medida no consultório. Repetir o perfil lipídico.")]
        for origem, dias, total, hdl in zip(cardios, (-540, -185), (212, 187), (41, 48)):
            exame(origem, "Perfil lipídico", dias, [("Colesterol total", total, "mg/dL", None, 190), ("HDL", hdl, "mg/dL", 40, None)], local=lab)
        ergometrico = exame(cardios[-1], "Teste ergométrico", None)
        pedido = pdf_simples("Pedido de exame (exemplo)", "Solicito teste ergométrico. Documento fictício.")
        arquivos.guardar("exame", ergometrico, "pedido", "pedido-exemplo.pdf", pedido)
        exame(cardios[-1], "Eletrocardiograma", None, situacao="agendado", data_agendada=self.momento(3, 8), local=lab)
        self.ligada("Agendar exame: Teste ergométrico", 1, ergometrico)
        consulta(
            paulo, 4, 14, "Avaliação para corrida",
            perguntas=[{"texto": "Preciso repetir o teste ergométrico?", "respondida": False}, {"texto": "Qual a frequência cardíaca segura?", "respondida": False}],
        )

        uros = [consulta(otavio, -480, 16, "Check-up"), consulta(otavio, -115, 16, "Check-up", anotacoes="Retornar em um ano.")]
        for origem, dias, psa in zip(uros, (-470, -100), ("0,8", "0,9")):
            exame(origem, "PSA", dias, [("PSA total", psa, "ng/mL", None, 4)], local=lab)
        exame(uros[-1], "Ultrassom das vias urinárias", -98, situacao="realizado", local=lab, observacao="Aguardando o laudo.")
        # Um exame que serve a duas consultas, um só com especialidade e um totalmente avulso.
        exame((gerais[-1], uros[-1]), "Função renal", -60, [("Creatinina", "0,9", "mg/dL", "0.7", "1.3")], local=lab)
        exame((), "PSA de controle", -20, [("PSA total", "0,85", "ng/mL", None, 4)], especialidade="Urologia", local=lab)
        exame((), "Tipagem sanguínea", -300, situacao="realizado", local=lab)

        consulta(renata, -90, 15, "Revisão de pele", situacao="cancelada")
        consulta(renata, 18, 11, "Revisão de pele")

    def recordacoes(self):
        p, l = self.p, self.l

        def r(titulo, tipo, inicio, precisao="dia", pessoas=(), locais=(), **campos):
            nova = novo(Recordacao, titulo=titulo, tipo=tipo, inicio=inicio, inicio_precisao=precisao, **campos)
            nova.pessoas.set(p[n] for n in pessoas)
            nova.locais.set(l[n] for n in locais)
            return nova

        def ha(anos):
            return self.hoje.replace(year=self.hoje.year - anos, day=min(self.hoje.day, 28))

        def em(anos, mes, dia):
            return self.hoje.replace(year=self.hoje.year - anos, month=mes, day=dia)

        portugal = r(
            "Duas semanas em Portugal", "viagem", em(1, 5, 3), pessoas=("Marina", "Rafael"), locais=("lisboa", "porto"),
            fim=em(1, 5, 17), 
            relato="Lisboa a pé, muito pastel de nata e um trem até o Porto.\n\nA melhor parte foi **se perder em Alfama** sem pressa nenhuma.",
        )
        for nome, *cores in (("miradouro.jpg", "#f2a65a", "#8c3f5f"), ("ribeira.jpg", "#7fb7d9", "#f3d9a4"), ("sintra.jpg", "#a8c89a", "#e9e3c4")):
            arquivos.guardar("recordacao", portugal, "arquivo", nome, foto_simples(*cores))
        r("Noite de fado em Alfama", "show", em(1, 5, 6), pessoas=("Marina", "Rafael"), locais=("lisboa",), parte_de=portugal, relato="Casa minúscula, sem microfone. Todo mundo em silêncio.")
        r("Tarde na Livraria Lello", "passeio", em(1, 5, 12), pessoas=("Marina",), locais=("porto",), parte_de=portugal)
        bahia = r("Bahia com a família", "viagem", em(3, 7, 8), pessoas=("Helena", "Antônio", "Beatriz"), locais=("pelo", "chapada"), fim=em(3, 7, 20), relato="Primeira viagem da vó de avião.")
        r("Trilha da Fumacinha", "passeio", em(3, 7, 15), pessoas=("Beatriz",), locais=("chapada",), parte_de=bahia)
        r("Show no Circo Voador", "show", em(0, 3, 14) if self.hoje.month > 3 else em(1, 3, 14), pessoas=("Rafael", "Júlia"), locais=("circo",), detalhes={"artistas": ["Banda Fictícia", "Trio Exemplo"]}, relato="Chuva na fila, calor lá dentro.")
        r("Exposição de arte popular", "exposicao", em(1, 9, 21), pessoas=("Júlia",), locais=("masp",), detalhes={"artistas": ["Artistas populares"]})
        jantar = r("Jantar de aniversário da Marina", "encontro", ha(2), pessoas=("Marina", "Rafael", "Júlia"), locais=("bistro",), relato="Dividimos quatro sobremesas.")
        arquivos.guardar("recordacao", jantar, "arquivo", "jantar.jpg", foto_simples("#33426b", "#d98a5f"))
        r("Mudança para o apartamento novo", "evento", ha(5), pessoas=("Antônio", "Beatriz"), relato="Dormimos no colchão na sala, comendo pizza na caixa.")
        r("Fim de semana em Inhotim", "viagem", em(2, 10, 12), pessoas=("Marina",), locais=("inhotim",), fim=em(2, 10, 14))
        r("Primeiro show que fui sozinho", "show", em(17, 1, 1), "ano", relato="Não lembro o dia, só que voltei de ônibus às 3 da manhã.")
        r("Formatura do colégio", "evento", em(16, 12, 1), "mes", pessoas=("Rafael",))
        filme = r("O filme da sessão das dez", "filme", self.dia(-33), pessoas=("Júlia",), classificacao="bom", detalhes={"autoria": ["Diretora Exemplo"], "elenco": ["Atriz Exemplo", "Ator Exemplo"], "ano": "1999", "genero": ["drama", "suspense"]}, resumo="Obra fictícia, criada para mostrar como fica um filme.", relato="Saímos discutindo o final até em casa.")
        arquivos.guardar("recordacao", filme, "arquivo", "capa.jpg", foto_simples("#5b2a4f", "#e0a458"))
        livro = r("Um romance de cabeceira", "livro", em(1, 8, 2), detalhes={"autoria": ["Autora Exemplo"], "ano": "1987", "genero": ["romance"]}, fim=em(1, 9, 5), relato="Li metade em um dia de chuva.")
        arquivos.guardar("recordacao", livro, "arquivo", "capa.jpg", foto_simples("#1f4e5f", "#c9d6c3"))
        r("A série que vimos no inverno", "serie", em(1, 7, 1), "mes", pessoas=("Beatriz",), detalhes={"ano": "2021", "genero": ["drama", "comédia"], "temporada": "1ª"})
        moqueca = r("Moqueca no Bistrô", "restaurante", self.dia(-48), pessoas=("Marina",), locais=("bistro",), detalhes={"pedido": ["Moqueca", "Suco de caju"], "ocasiao": ["Folga", "Almoço"]})
        arquivos.guardar("recordacao", moqueca, "arquivo", "mesa.jpg", foto_simples("#d9782d", "#f3e0b5"))
        filme2 = r("Aquela comédia de domingo", "filme", self.dia(-70), pessoas=("Rafael",), classificacao="ruim", detalhes={"autoria": ["Diretor Exemplo"], "elenco": ["Atriz Exemplo"], "ano": "2015", "genero": ["comédia"]})
        arquivos.guardar("recordacao", filme2, "arquivo", "capa.jpg", foto_simples("#c4553b", "#f4d58d"))
        r("Pizza de aniversário", "restaurante", self.dia(-140), pessoas=("Rafael", "Júlia"), locais=("cantina",), classificacao="medio", detalhes={"pedido": ["Pizza", "Vinho"], "ocasiao": ["Aniversário", "Jantar"]})
        r("Fone de ouvido", "compra", self.dia(-95), classificacao="bom", detalhes={"valor": "289.90", "loja": "Loja Exemplo", "marca": "Outra Marca"})
        r("Violão novo", "compra", em(1, 11, 20), detalhes={"valor": "1150", "loja": "Loja Exemplo", "marca": "Marca Exemplo"}, relato="Economizei seis meses para ele.")
        casa = r("Apartamento da Vila Mariana", "moradia", ha(5), relato="O primeiro lugar só meu.")
        arquivos.guardar("recordacao", casa, "arquivo", "sala.jpg", foto_simples("#8aa39b", "#efe6d2"))
        midia = r("Fim de tarde na praia", "midia", self.dia(-27), pessoas=("Marina",))
        for nome, *cores in (("praia-1.jpg", "#f0b27a", "#4f6d8f"), ("praia-2.jpg", "#f7d08a", "#b0567a"), ("praia-3.jpg", "#8fc1d4", "#f1e2c0")):
            arquivos.guardar("recordacao", midia, "arquivo", nome, foto_simples(*cores))
        r("República da faculdade", "moradia", em(9, 2, 1), "ano", pessoas=("Rafael",), fim=em(6, 12, 1), fim_precisao="ano")
        r("Café com o Caio", "encontro", self.dia(-6), pessoas=("Caio",), locais=("bistro",))
        r("Manhã na Pinacoteca", "exposicao", self.dia(-19), pessoas=("Beatriz",), locais=("pina",), relato="A Bia quis ver cada escultura duas vezes.")

    def estudos(self):
        ads = novo(
            Curso, nome="Análise e Desenvolvimento de Sistemas", tipo="graduacao", instituicao="Faculdade Exemplo",
            inicio=self.dia(-500), fim_previsto=self.dia(400), meta_semanal_min=360, link="https://example.com",
            detalhes={"matricula": "2025-0000", "carga_horaria": "2.000 h"},
        )
        nuvem = novo(
            Curso, nome="Fundamentos de Nuvem", tipo="certificacao", instituicao="Emissor Exemplo", inicio=self.dia(-45),
            fim_previsto=self.dia(30), meta_semanal_min=180, detalhes={"codigo_prova": "EX-900"},
        )
        ingles = novo(Curso, nome="Escrita acadêmica", tipo="curso_livre", instituicao="Plataforma Exemplo", situacao="concluido", inicio=self.dia(-300), fim=self.dia(-200))
        novo(Curso, nome="Especialização em Dados", tipo="pos_graduacao", instituicao="Faculdade Exemplo", situacao="planejado")

        def disciplina(nome, **campos):
            return novo(Disciplina, curso=ads, nome=nome, media_minima=6, professor=self.p["Marcos"], carga_horaria=80, **campos)

        bd = disciplina("Banco de Dados", periodo="Atual", faltas=2, limite_faltas=10)
        web = disciplina("Programação Web", periodo="Atual", faltas=5, limite_faltas=10)
        eng = disciplina("Engenharia de Software", periodo="Atual", faltas=0, limite_faltas=10)
        disciplina("Lógica de Programação", periodo="Anterior", situacao="aprovada", nota_final="8.7")
        disciplina("Matemática Discreta", periodo="Anterior", situacao="aprovada", nota_final="7.2")

        def prova(curso, titulo, dias, hora=19, nota=None, **campos):
            return novo(Avaliacao, curso=curso, titulo=titulo, data_hora=self.momento(dias, hora), nota=nota, situacao="prevista" if dias >= 0 else "realizada", **campos)

        campus = self.l["campus"]
        prova(ads, "P1 de Banco de Dados", -35, nota="8.5", disciplina=bd, peso=3, local=campus)
        prova(ads, "Projeto de modelagem", -14, nota="9", disciplina=bd, peso=2, tipo="trabalho")
        prova(ads, "P2 de Banco de Dados", 6, disciplina=bd, peso=5, local=campus)
        prova(ads, "Entrega do site responsivo", 2, 23, disciplina=web, peso=4, tipo="trabalho")
        prova(ads, "P1 de Programação Web", -28, nota="6.5", disciplina=web, peso=6, local=campus)
        prova(ads, "Seminário de Engenharia", 13, disciplina=eng, peso=4, tipo="trabalho", local=campus)
        prova(nuvem, "Simulado 1", -12, 10, nota=62, nota_maxima=100, nota_minima=70, tipo="simulado")
        prova(nuvem, "Simulado 2", -3, 10, nota=78, nota_maxima=100, nota_minima=70, tipo="simulado")
        oficial = prova(nuvem, "Prova EX-900", 20, 9, nota_maxima=100, nota_minima=70, tipo="prova_certificacao")
        self.ligada("Fazer o simulado 3", 8, oficial)

        ordem = 0
        topicos = {}
        for curso, pai, peso, filhos in (
            (nuvem, "Conceitos de nuvem", None, (("Modelos de serviço", 15, "dominado"), ("Nuvem pública e privada", 10, "dominado"))),
            (nuvem, "Arquitetura e serviços", None, (("Computação", 15, "dominado"), ("Redes", 10, "revisar"), ("Armazenamento", 10, "estudando"))),
            (nuvem, "Gestão e governança", None, (("Custos", 20, "estudando"), ("Segurança", 20, "nao_iniciado"))),
            (ads, "Banco de Dados", None, (("Modelo relacional", None, "dominado"), ("SQL", None, "dominado"), ("Normalização", None, "revisar"), ("Índices e transações", None, "estudando"))),
            (ads, "Programação Web", None, (("HTML e CSS", None, "dominado"), ("JavaScript", None, "estudando"), ("APIs REST", None, "nao_iniciado"))),
        ):
            ordem += 1
            acima = novo(Topico, curso=curso, nome=pai, ordem=ordem, peso=peso)
            for nome, peso_filho, situacao in filhos:
                ordem += 1
                topicos[nome] = novo(Topico, curso=curso, nome=nome, ordem=ordem, topico_pai=acima, peso=peso_filho, situacao=situacao)

        livro = novo(Material, curso=ads, titulo="Sistemas de Banco de Dados", tipo="livro", autor="Autora Exemplo", situacao="em_uso")
        novo(Material, curso=ads, titulo="Guia de JavaScript", tipo="site", link="https://example.com/js", situacao="em_uso")
        aulas = novo(Material, curso=nuvem, titulo="Trilha oficial em vídeo", tipo="videoaula", link="https://example.com/aulas", situacao="em_uso")
        novo(Material, curso=nuvem, titulo="Apostila de exercícios", tipo="apostila", situacao="a_ver")

        for d, curso, minutos, topico, material, obs in (
            (0, nuvem, 50, "Custos", aulas, "Parei na aula 14."), (1, ads, 90, "Índices e transações", livro, "Capítulo 8 até a página 212."),
            (2, nuvem, 45, "Armazenamento", aulas, ""), (3, ads, 75, "JavaScript", None, "Exercícios de promessas."),
            (4, ads, 60, "Normalização", livro, ""), (6, nuvem, 60, "Redes", aulas, ""), (8, ads, 120, "SQL", livro, "Lista 3 completa."),
            (9, nuvem, 40, "Computação", aulas, ""), (11, ads, 55, "HTML e CSS", None, ""), (14, nuvem, 80, "Modelos de serviço", aulas, ""),
        ):
            s = novo(Sessao, curso=curso, data_hora=self.momento(-d, 6 if d == 0 else 20, 30), duracao_min=minutos, material=material, observacao=obs)
            s.topicos.add(topicos[topico])

        certificado = novo(Certificado, curso=ingles, data_emissao=self.dia(-195), validade=self.dia(170), codigo="EXEMPLO-0001")
        self.ligada("Renovar certificado: Escrita acadêmica", 80, certificado)
