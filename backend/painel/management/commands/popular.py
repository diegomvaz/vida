"""Dados fictícios para ver o app funcionando. Só roda com DEBUG ou DEMO ligado.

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
from painel import cenas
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
        if not (settings.DEBUG or settings.DEMO):
            raise CommandError("Este comando só funciona com DEBUG ou DEMO ligado.")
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
            ("Camila Rocha", "Mila", "relacionamento", 31, 32, "Na fila do cinema, reclamando do ar-condicionado.", "Gosta de flor do campo, não de rosa. Tem medo de altura e não admite."),
            ("Teresa Prado", "Mãe", "familia", 160, 56, "", "Prefere áudio a mensagem. Coleciona receitas de bolo."),
            ("Bruno Tavares", "", "amizade", 5, 35, "Grupo de corrida do parque.", "Corre no mesmo ritmo que eu. Pago o próximo café."),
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
        for quem, *tracos in (
            ("Camila", "#f2c6a0", "#c98d63", "#a2452f", "#3a2219", True),
            ("Marina", "#bcd3c2", "#eac3a4", "#2f6f8f", "#7a3b22", True),
            ("Rafael", "#a9c5a0", "#e2b48f", "#7b2d26", "#5a3a22"),
            ("Helena", "#d8cfc0", "#eac3a4", "#8a5a83", "#d9d9d6", True),
            ("Antônio", "#b9cbd8", "#d9a67e", "#36544f", "#8d8d8a"),
            ("Teresa", "#ecd3a2", "#dca982", "#5d8299", "#6b4a35", True),
            ("Beatriz", "#c9b6e4", "#d9a67e", "#e8b04b", "#2a1b15", True),
            ("Bruno", "#f0b9a0", "#7a4a2f", "#2c3440", "#17110e"),
            ("Júlia", "#f0c987", "#8d5a3b", "#28536b", "#2a1b15", True),
        ):
            arquivos.guardar("pessoa", self.p[quem], "perfil", "perfil.jpg", cenas.rosto(*tracos))
        bairros = {
            "masp": "Bela Vista", "pina": "Luz", "circo": "Lapa", "pelo": "Centro", "bistro": "Pinheiros",
            "clinica": "Vila Mariana", "lab": "Vila Mariana", "campus": "Santana", "cantina": "Bela Vista",
            "cafe": "Pinheiros", "parque": "Moema", "cinema": "Consolação", "praia": "Copacabana", "bar": "Lapa", "porto": "Vitória",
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
                ("paraty", "Paraty", "Cidade", "Paraty", "Brasil", "-23.219800", "-44.713100"),
                ("parque", "Parque Ibirapuera", "Parque", "São Paulo", "Brasil", "-23.587400", "-46.657600"),
                ("mg", "Ouro Preto", "Cidade", "Ouro Preto", "Brasil", "-20.385600", "-43.503500"),
                ("cinema", "Cine Aurora", "Cinema", "São Paulo", "Brasil", None, None),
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

        def lista(*textos, feitos=0):
            return [{"texto": texto, "feito": i < feitos} for i, texto in enumerate(textos)]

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
        t("Comprar ração e areia do gato", 0, itens=lista("Ração de salmão", "Areia fina", "Sachês", feitos=1))
        t("Ligar para a vó", 0, pessoas=("Helena",), **semanal(self.hoje.weekday()))
        filtro = t("Trocar o filtro de água", -4, "manutencao", [(94, "feita", "Refil original"), (186, "feita", "Refil original"), (280, "feita")], prioridade="alta", detalhes="1. Fechar o registro\n2. Girar o refil para a **esquerda**\n3. Deixar correr água por 2 minutos", **apos(90))
        arquivos.guardar("tarefa", filtro, "documento", "modelo-do-filtro.jpg", cenas.sala("#d5e2e6", "#7a8f86"))
        arquivos.guardar("tarefa", filtro, "documento", "garantia.pdf", pdf_simples("Garantia do filtro de água", "Válida por 12 meses. Documento fictício, criado para a demonstração."))
        t("Limpar os armários da cozinha", -2, "limpeza", [(62, "feita"), (121, "feita")], **apos(2, "meses"))
        t("Devolver o livro da Marina", -9, pessoas=("Marina",))
        t("Trocar a roupa de cama", sabado, "roupa", feitas, **semanal(5))
        t("Aspirar a casa", sabado, "limpeza", feitas, itens=lista("Sala", "Quarto", "Corredor", "Embaixo do sofá"), **semanal(5))
        t("Lavar o banheiro", sabado + 1, "limpeza", feitas[:3], **semanal(6))
        t("Pagar o condomínio", 12, "outras", [(18, "feita"), (48, "feita")], **mensal(self.dia(12).day))
        t("Limpar o ar-condicionado", 21, "manutencao", [(69, "feita", "Limpeza completa", jorge)], **apos(90))
        t("Revisar a caixa de gordura", 40, "manutencao", [(140, "feita", "Trocou a vedação", jorge)], **apos(6, "meses"))
        t("Organizar as fotos da viagem", 5, pessoas=("Marina", "Rafael"), itens=lista("Apagar as repetidas", "Separar por cidade", "Escolher vinte para imprimir", "Mandar o álbum para todos", feitos=2))
        t("Reservar a mesa do aniversário da Camila", 9, pessoas=("Camila",), prioridade="alta", detalhes="Mesa para 8, de preferência na varanda.")
        t("Comprar o presente da Marina", 0, pessoas=("Marina",), detalhes="Ideias:\n\n- vaso de cerâmica\n- muda de jiboia\n- café da torrefação nova")
        t("Longão com o Bruno", sabado, "outras", feitas[:4], pessoas=("Bruno",), **semanal(5))
        t("Trocar a corda do violão", 7, "manutencao", [(83, "feita"), (170, "feita")], **apos(3, "meses"))
        t("Comprar as passagens para Ouro Preto", 14, pessoas=("Camila",))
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
            novo(Profissional, pessoa=self.p[nome], especialidade=especialidade, registro="CRM 000000", local=clinica)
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
        pedido = pdf_simples("Pedido de exame", "Solicito teste ergométrico. Documento fictício, criado para a demonstração.")
        arquivos.guardar("exame", ergometrico, "pedido", "pedido-teste-ergometrico.pdf", pedido)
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

        def r(titulo, tipo, inicio, precisao="dia", pessoas=(), locais=(), fotos=(), capa_formato="cortada", **campos):
            # As cenas são desenhos com o assunto no centro: cortadas, preenchem melhor a galeria.
            # Algumas paisagens usam o quadro largo, para mostrar que ele existe.
            nova = novo(
                Recordacao, titulo=titulo, tipo=tipo, inicio=inicio, inicio_precisao=precisao, capa_formato=capa_formato, **campos
            )
            nova.pessoas.set(p[n] for n in pessoas)
            nova.locais.set(l[n] for n in locais)
            for nome, imagem in fotos:
                arquivos.guardar("recordacao", nova, "arquivo", f"{nome}.jpg", imagem)
            return nova

        def ha(anos):
            return self.hoje.replace(year=self.hoje.year - anos, day=min(self.hoje.day, 28))

        def em(anos, mes, dia):
            return self.hoje.replace(year=self.hoje.year - anos, month=mes, day=dia)

        tarde, dia_claro = ("#f2a65a", "#f7d9a8"), ("#6fb4d8", "#e3f1f4")

        # Viagens, com o que aconteceu dentro delas
        portugal = r(
            "Duas semanas em Portugal", "viagem", em(1, 5, 3), pessoas=("Marina", "Rafael"), locais=("lisboa", "porto"),
            fim=em(1, 5, 17), classificacao="bom",
            relato="Lisboa a pé, muito pastel de nata e um trem até o Porto.\n\nA melhor parte foi **se perder em Alfama** sem pressa nenhuma.",
            capa_formato="larga", fotos=(("ribeira", cenas.casario(*tarde, "#3f7590")), ("alfama", cenas.casario("#8ec5e0", "#f6e6c8")), ("cascais", cenas.praia(*dia_claro, sol="#ffffff"))),
        )
        r("Noite de fado em Alfama", "show", em(1, 5, 6), pessoas=("Marina", "Rafael"), locais=("lisboa",), parte_de=portugal, classificacao="bom", relato="Casa minúscula, sem microfone. Todo mundo em silêncio.", fotos=(("fado", cenas.palco("#ffb45e", "#d2553f")),), emojis=["🥹"])
        r("Tarde na Livraria Lello", "passeio", em(1, 5, 12), pessoas=("Marina",), locais=("porto",), parte_de=portugal, relato="Fila de quarenta minutos. A escada vale cada um deles.")
        bahia = r(
            "Bahia com a família", "viagem", em(3, 7, 8), pessoas=("Helena", "Antônio", "Teresa", "Beatriz"), locais=("pelo", "chapada"), fim=em(3, 7, 20), classificacao="bom",
            relato="Primeira viagem da vó de avião. Ela pediu a janela e não falou até pousar.",
            capa_formato="larga", fotos=(("pelourinho", cenas.casario("#5fa8d3", "#e9f3ee")), ("chapada", cenas.montanhas("#f3c58b", "#f8e6c6"))),
        )
        r("Trilha da Fumacinha", "passeio", em(3, 7, 15), pessoas=("Beatriz",), locais=("chapada",), parte_de=bahia, classificacao="bom", relato="Nove horas de caminhada. A Bia cantou nas nove.", fotos=(("trilha", cenas.montanhas("#a9d3e4", "#eef5ee", ("#a3b89a", "#76966f", "#48704f", "#264a37"))),), emojis=["🤩", "💪"])
        r("Fim de semana em Inhotim", "viagem", em(2, 10, 12), pessoas=("Marina",), locais=("inhotim",), fim=em(2, 10, 14), classificacao="bom", relato="Um dia só não dá. Dois também não.", capa_formato="larga", fotos=(("jardim", cenas.montanhas("#bfe0e8", "#f1f6e8", ("#9dbf8f", "#6fa06c", "#3f7a55", "#1f4a38"))),))
        paraty = r("Paraty a dois", "viagem", self.dia(-82), pessoas=("Camila",), locais=("paraty",), fim=self.dia(-79), classificacao="bom", relato="Choveu nos dois primeiros dias. Jogamos baralho, comemos bem e ninguém reclamou.", capa_formato="larga", fotos=(("centro-historico", cenas.casario("#c9d6dc", "#eef0ea")), ("barco", cenas.praia("#8fc1d4", "#f1e2c0", mar="#2b7a78"))))
        r("Passeio de escuna", "passeio", self.dia(-80), pessoas=("Camila",), locais=("paraty",), parte_de=paraty, relato="A Camila mergulhou primeiro. Eu demorei uns quinze minutos para criar coragem.")

        # Shows, exposições e passeios
        r("Maré Alta no Circo Voador", "show", em(1, 3, 14), pessoas=("Rafael", "Júlia"), locais=("circo",), detalhes={"artistas": ["Maré Alta", "Trio Candeeiro"]}, classificacao="bom", relato="Chuva na fila, calor lá dentro. Tocaram o primeiro disco inteiro.", fotos=(("show", cenas.palco()),), emojis=["🔥"])
        r("Roda de samba do Trio Candeeiro", "show", self.dia(-54), pessoas=("Camila", "Júlia"), locais=("bar",), detalhes={"artistas": ["Trio Candeeiro"]}, classificacao="bom", relato="A Júlia ensinou a Camila a sambar. Eu fiquei com as bolsas.", fotos=(("roda", cenas.palco("#f0b27a", "#7fd1ae")),))
        r("Primeiro show que fui sozinho", "show", em(17, 1, 1), "ano", relato="Não lembro o dia, só que voltei de ônibus às 3 da manhã.")
        r("Tarde no MASP", "exposicao", em(1, 9, 21), pessoas=("Júlia",), locais=("masp",), classificacao="medio", relato="Lotado demais, mas os cavaletes de vidro continuam lindos.")
        r("Manhã na Pinacoteca", "exposicao", self.dia(-19), pessoas=("Beatriz",), locais=("pina",), classificacao="bom", relato="A Bia quis ver cada escultura duas vezes.", capa_formato="larga", fotos=(("pinacoteca", cenas.galeria_de_arte()),))
        r("Primeiros 10 km sem parar", "evento", self.dia(-12), pessoas=("Bruno",), locais=("parque",), classificacao="bom", relato="**58 minutos.** O Bruno puxou o ritmo e fingiu que não estava cansado.", capa_formato="larga", fotos=(("parque", cenas.montanhas("#a9d3e4", "#f6efd8", ("#b5cba0", "#86ab7c", "#548a5f", "#2c5a41"))),), emojis=["💪", "🏆"])
        r("Piquenique no Ibirapuera", "encontro", self.dia(-61), pessoas=("Marina", "Rafael", "Camila"), locais=("parque",), relato="Dia em que a Camila conheceu a turma toda.", emojis=["☀️"])

        # Encontros e família
        mudanca = em(5, 2, 9)
        r("Jantar de aniversário da Marina", "encontro", ha(2), pessoas=("Marina", "Rafael", "Júlia"), locais=("bistro",), classificacao="bom", relato="Dividimos quatro sobremesas.", fotos=(("jantar", cenas.mesa("#33426b", "#fbf7ef", "#d98a5f")),), emojis=["🥳", "❤️"])
        r("Mudança para o apartamento novo", "evento", mudanca, pessoas=("Antônio", "Beatriz"), relato="Dormimos no colchão na sala, comendo pizza na caixa.", fotos=(("sala-no-primeiro-mes", cenas.sala("#efe6d2", "#a2452f")),))
        r("Almoço de domingo na casa da vó", "encontro", self.dia(-34), pessoas=("Helena", "Antônio", "Teresa", "Beatriz"), classificacao="bom", relato="Nhoque da vó Lena. Anotei a receita enquanto ela dizia que não tinha receita.", fotos=(("nhoque", cenas.mesa("#7fa7a0", "#fbf7ef", "#c9544b")),), emojis=["🥰"])
        r("Formatura do colégio", "evento", em(16, 12, 1), "mes", pessoas=("Rafael",), relato="A banda tocou três músicas. Sabíamos duas.")
        r("O dia em que conheci a Camila", "encontro", self.dia(-190), pessoas=("Camila",), locais=("cinema",), classificacao="bom", relato="Fila do cinema, ar-condicionado quebrado. Perdemos os trailers conversando.")
        r("Café com o Caio", "encontro", self.dia(-6), pessoas=("Caio",), locais=("cafe",), relato="Conversa boa sobre a mudança de área. Ficou de me mandar um livro.")

        # Filmes, séries e livros. As obras existem; as opiniões são inventadas.
        for titulo, tipo, inicio, detalhes, relato, arte, extra in (
            ("Central do Brasil", "filme", self.dia(-33), {"autoria": ["Walter Salles"], "elenco": ["Fernanda Montenegro", "Vinícius de Oliveira"], "ano": "1998", "genero": ["drama"]}, "Já tinha visto na escola. Bate diferente agora.", ("Central\ndo Brasil", "#20405a", "#d98a5f", "#ffe2a8", "estrada"), {"pessoas": ("Camila",), "locais": ("cinema",)}),
            ("O Auto da Compadecida", "filme", self.dia(-70), {"autoria": ["Guel Arraes"], "elenco": ["Matheus Nachtergaele", "Selton Mello"], "ano": "2000", "genero": ["comédia"]}, "Décima vez. O Rafael fala junto com os personagens.", ("O Auto da\nCompadecida", "#d98a2b", "#f3d08a", "#a2452f", "sol"), {"pessoas": ("Rafael",)}),
            ("Bacurau", "filme", self.dia(-118), {"autoria": ["Kleber Mendonça Filho", "Juliano Dornelles"], "elenco": ["Bárbara Colen", "Sônia Braga"], "ano": "2019", "genero": ["suspense", "drama"]}, "Saímos discutindo o final até em casa.", ("Bacurau", "#a83a24", "#f0a94e", "#ffe9b0", "sol"), {"pessoas": ("Júlia", "Marina")}),
            ("Ainda Estou Aqui", "filme", self.dia(-205), {"autoria": ["Walter Salles"], "elenco": ["Fernanda Torres", "Selton Mello"], "ano": "2024", "genero": ["drama"]}, "Vi com a minha mãe. Ninguém levantou nos créditos.", ("Ainda\nEstou Aqui", "#2f6f8f", "#ecd3a2", "#fff1c9", "sol"), {"pessoas": ("Teresa",)}),
            ("Cidade Invisível", "serie", em(1, 7, 1), {"ano": "2021", "genero": ["fantasia", "suspense"], "temporada": "1ª"}, "Um episódio por noite, com a regra de não ver sozinho.", ("Cidade\nInvisível", "#123c3a", "#0b1f24", "#4fb98a", "folhas"), {"pessoas": ("Beatriz",), "inicio_precisao": "mes"}),
            ("Torto Arado", "livro", self.dia(-58), {"autoria": ["Itamar Vieira Junior"], "ano": "2019", "genero": ["romance"]}, "Li metade em um dia de chuva. Emprestei para a Marina no dia seguinte.", ("Torto\nArado", "#7a3b22", "#d98a4b", "#f3d9a4", "folhas"), {"fim": self.dia(-41)}),
            ("Dom Casmurro", "livro", em(1, 8, 2), {"autoria": ["Machado de Assis"], "ano": "1899", "genero": ["romance", "clássico"]}, "Mudei de lado de novo. Na escola eu tinha certeza.", ("Dom\nCasmurro", "#1f4e5f", "#0f2a36", "#f0c66e", "janelas"), {"fim": em(1, 9, 5)}),
            ("A Hora da Estrela", "livro", self.dia(-140), {"autoria": ["Clarice Lispector"], "ano": "1977", "genero": ["romance", "clássico"]}, "Curto e enorme.", ("A Hora\nda Estrela", "#3b2a5c", "#c9544b", "#ffe2a8", "sol"), {"fim": self.dia(-133)}),
        ):
            precisao = extra.pop("inicio_precisao", "dia")
            r(titulo, tipo, inicio, precisao, detalhes=detalhes, relato=relato, classificacao="bom", fotos=(("capa", cenas.capa(*arte)),), **extra)

        # Restaurantes
        r("Moqueca no Bistrô", "restaurante", self.dia(-48), pessoas=("Marina",), locais=("bistro",), classificacao="bom", detalhes={"pedido": ["Moqueca", "Suco de caju"], "ocasiao": ["Folga", "Almoço"]}, relato="Pedir a farofa à parte.", fotos=(("moqueca", cenas.mesa("#2f6f8f", "#fbf7ef", "#e08a3a")),), emojis=["😋"])
        r("Pizza de aniversário", "restaurante", self.dia(-140), pessoas=("Rafael", "Júlia"), locais=("cantina",), classificacao="medio", detalhes={"pedido": ["Pizza", "Vinho"], "ocasiao": ["Aniversário", "Jantar"]}, relato="A massa é ótima. O barulho, nem tanto.", fotos=(("pizza", cenas.mesa("#c4553b", "#fbf7ef", "#e8b04b")),))
        r("Almoço com pressa", "restaurante", self.dia(-26), classificacao="ruim", detalhes={"pedido": ["Prato do dia"], "ocasiao": ["Trabalho", "Almoço"]}, relato="Cinquenta minutos de espera. Não voltar em dia de semana.", emojis=["😤"])

        # Compras
        r("Fone de ouvido", "compra", self.dia(-95), classificacao="bom", detalhes={"valor": "289.90", "loja": "Casa do Som", "marca": "Timbre One"}, relato="O barulho do ônibus sumiu.", fotos=(("fone", cenas.objeto("fone", "#c7d3da", "#2c3440")),))
        r("Bicicleta usada", "compra", self.dia(-155), classificacao="bom", detalhes={"valor": "850", "loja": "Anúncio do bairro", "marca": "Aro 29"}, relato="Troquei os pneus e a corrente. Está melhor que nova.", fotos=(("bicicleta", cenas.objeto("bicicleta", "#cfe0d6", "#c9443a")),))
        r("Violão novo", "compra", em(1, 11, 20), classificacao="bom", detalhes={"valor": "1150", "loja": "Casa do Som", "marca": "Serenata C40"}, relato="Economizei seis meses para ele.", fotos=(("violao", cenas.objeto("violao", "#d9c7ae", "#c98242")),))
        r("Cafeteira elétrica", "compra", self.dia(-230), classificacao="ruim", detalhes={"valor": "179.90", "loja": "Loja da Esquina"}, relato="Vazou na segunda semana. Voltei para o coador de pano.")

        # Datas comemorativas, músicas e podcasts
        r("Natal na casa da vó", "comemorativa", em(1, 12, 25), pessoas=("Helena", "Antônio", "Teresa", "Beatriz"), classificacao="bom", detalhes={"comemoracao": "Natal"}, relato="Amigo secreto com limite de trinta reais. Ninguém respeitou o limite.", fotos=(("ceia", cenas.mesa("#8a2f2b", "#fbf7ef", "#4f8a4b")),), emojis=["❤️", "😂"])
        r("Páscoa em família", "comemorativa", em(1, 4, 20), detalhes={"comemoracao": "Páscoa"}, pessoas=("Beatriz",), relato="A Bia escondeu os ovos tão bem que um só apareceu em junho.")
        r("Réveillon em Copacabana", "comemorativa", em(2, 12, 31), pessoas=("Marina", "Rafael"), locais=("praia",), classificacao="medio", detalhes={"comemoracao": "Ano-Novo"}, relato="Lindo até a hora de voltar para casa.", capa_formato="larga", fotos=(("orla", cenas.praia("#1b2350", "#7b4a7a", mar="#1a2747", areia="#8d7a6b", sol="#f4e7c0")),))
        r("Elis & Tom", "musica", self.dia(-44), pessoas=("Camila",), classificacao="bom", detalhes={"formato": ["Álbum"], "artistas": ["Elis Regina", "Tom Jobim"], "ano": "1974", "genero": ["bossa nova"]}, links=["https://www.youtube.com/watch?v=E1tOV7y94DY"], relato="Domingo de chuva, o disco inteiro duas vezes. Os dois rindo no fim de *Águas de Março* é a melhor parte.", emojis=["😌"])
        ensaio = r("Minha primeira música no violão", "musica", self.dia(-15), classificacao="medio", detalhes={"formato": ["Música", "Ao vivo"], "artistas": ["Eu mesmo"], "ano": str(self.dia(-15).year)}, relato="Ainda tropeço na troca de acordes, mas já dá para reconhecer.", fotos=(("violao", cenas.objeto("violao", "#cfe0d6", "#a8672f")),))
        arquivos.guardar("recordacao", ensaio, "arquivo", "ensaio.wav", cenas.dedilhado())
        r("Como a gente aprende depois dos 30", "podcast", self.dia(-10), classificacao="bom", detalhes={"podcast": "Conversa de Varanda", "convidados": ["Lúcia Amaral"]}, relato="Ouvi correndo. Anotei a ideia de estudar pouco, mas todo dia.")
        r("O que as cidades fazem com o tempo", "podcast", self.dia(-66), detalhes={"podcast": "Conversa de Varanda", "convidados": ["Davi Moura", "Inês Paiva"]}, relato="Indicação do Caio.")

        # Teatro e diário
        r("A Casa das Marés", "teatro", self.dia(-33), pessoas=("Marina",), classificacao="bom", detalhes={"elenco": ["Lívia Torres", "Otto Ramalho"], "autoria": ["Cecília Prado"], "genero": ["drama"]}, relato="Dois atores, uma mesa e nenhum cenário. Não fez falta.", fotos=(("palco", cenas.palco("#ffd27a", "#8a2f2b")),), emojis=["👏"])
        r("Um dia bom", "diario", self.dia(-4), detalhes={"sentimento": ["Feliz", "Com gratidão"]}, relato="Acordei cedo sem despertador e terminei o que vinha adiando. À noite, **jantar demorado** e conversa boa.", emojis=["😊", "🙏"])
        r("Saudade do vô", "diario", self.dia(-27), detalhes={"sentimento": ["Triste", "Com saudade"]}, relato="Achei a caixa de ferramentas dele na garagem. Fiquei um tempo ali, só olhando.", emojis=["😢"])

        # Onde morei e fotos soltas
        r("República da faculdade", "moradia", em(9, 2, 1), "ano", pessoas=("Rafael",), fim=em(6, 12, 1), fim_precisao="ano", relato="Quatro pessoas, um banheiro e uma planilha de louça que ninguém seguia.")
        r("Apartamento da Vila Mariana", "moradia", mudanca, relato="O primeiro lugar só meu.", fotos=(("sala", cenas.sala("#dfe6df", "#3f6d7a")),))
        r("Fim de tarde na praia", "midia", self.dia(-27), pessoas=("Marina",), locais=("praia",), capa_formato="larga", fotos=(("praia-1", cenas.praia(*tarde)), ("praia-2", cenas.praia("#b0567a", "#f7d08a", mar="#4b3f6b", areia="#d9b08c")), ("praia-3", cenas.praia(*dia_claro, sol="#ffffff"))), emojis=["😍"])
        r("Serra no feriado", "midia", self.dia(-108), pessoas=("Camila",), fotos=(("amanhecer", cenas.montanhas("#e9a6a6", "#f8e6c6", ("#a58fa8", "#74658c", "#4a4670", "#272a4a"))), ("neblina", cenas.montanhas("#dfe7ea", "#f7f7f2"))))

    def estudos(self):
        ads = novo(
            Curso, nome="Análise e Desenvolvimento de Sistemas", tipo="graduacao", instituicao="Faculdade Jequitibá",
            inicio=self.dia(-500), fim_previsto=self.dia(400), meta_semanal_min=360, link="https://example.com",
            detalhes={"matricula": "2025-0000", "carga_horaria": "2.000 h"},
        )
        nuvem = novo(
            Curso, nome="Fundamentos de Nuvem", tipo="certificacao", instituicao="Certificadora Nimbus", inicio=self.dia(-45),
            fim_previsto=self.dia(30), meta_semanal_min=180, detalhes={"codigo_prova": "FN-100"},
        )
        ingles = novo(Curso, nome="Escrita acadêmica", tipo="curso_livre", instituicao="Oficina de Texto", situacao="concluido", inicio=self.dia(-300), fim=self.dia(-200))
        novo(Curso, nome="Especialização em Dados", tipo="pos_graduacao", instituicao="Faculdade Jequitibá", situacao="planejado")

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
        p1 = prova(ads, "P1 de Banco de Dados", -35, nota="8.5", disciplina=bd, peso=3, local=campus)
        prova(ads, "Projeto de modelagem", -14, nota="9", disciplina=bd, peso=2, tipo="trabalho")
        prova(ads, "P2 de Banco de Dados", 6, disciplina=bd, peso=5, local=campus)
        prova(ads, "Entrega do site responsivo", 2, 23, disciplina=web, peso=4, tipo="trabalho")
        prova(ads, "P1 de Programação Web", -28, nota="6.5", disciplina=web, peso=6, local=campus)
        prova(ads, "Seminário de Engenharia", 13, disciplina=eng, peso=4, tipo="trabalho", local=campus)
        prova(nuvem, "Simulado 1", -12, 10, nota=62, nota_maxima=100, nota_minima=70, tipo="simulado")
        prova(nuvem, "Simulado 2", -3, 10, nota=78, nota_maxima=100, nota_minima=70, tipo="simulado")
        oficial = prova(nuvem, "Prova FN-100", 20, 9, nota_maxima=100, nota_minima=70, tipo="prova_certificacao")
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

        livro = novo(Material, curso=ads, titulo="Sistemas de Banco de Dados", tipo="livro", autor="Regina Falcão", situacao="em_uso")
        novo(Material, curso=ads, titulo="Guia de JavaScript", tipo="site", link="https://example.com/js", situacao="em_uso")
        aulas = novo(Material, curso=nuvem, titulo="Trilha oficial em vídeo", tipo="videoaula", link="https://example.com/aulas", situacao="em_uso")
        apostila = novo(Material, curso=nuvem, titulo="Apostila de exercícios", tipo="apostila", situacao="a_ver")

        def sessao(d, curso, minutos, topico, material=None, obs=""):
            s = novo(Sessao, curso=curso, data_hora=self.momento(-d, 6 if d == 0 else 20, 30), duracao_min=minutos, material=material, observacao=obs)
            s.topicos.add(topico)

        for d, curso, minutos, topico, material, obs in (
            (0, nuvem, 50, "Custos", aulas, "Parei na aula 14."), (1, ads, 90, "Índices e transações", livro, "Capítulo 8 até a página 212."),
            (2, nuvem, 45, "Armazenamento", aulas, ""), (3, ads, 75, "JavaScript", None, "Exercícios de promessas."),
            (4, ads, 60, "Normalização", livro, ""), (6, nuvem, 60, "Redes", aulas, ""), (8, ads, 120, "SQL", livro, "Lista 3 completa."),
            (9, nuvem, 40, "Computação", aulas, ""), (11, ads, 55, "HTML e CSS", None, ""), (14, nuvem, 80, "Modelos de serviço", aulas, ""),
        ):
            sessao(d, curso, minutos, topicos[topico], material, obs)
        # O histórico mais antigo dá corpo aos gráficos.
        antigos = {nuvem: ["Modelos de serviço", "Nuvem pública e privada", "Computação"], ads: ["Modelo relacional", "SQL", "HTML e CSS", "JavaScript"]}
        for d in range(15, 120):
            if self.sorteio.random() < 0.5:
                curso = nuvem if d < 45 and self.sorteio.random() < 0.45 else ads
                sessao(d, curso, self.sorteio.choice((30, 45, 50, 60, 75, 90)), topicos[self.sorteio.choice(antigos[curso])])

        certificado = novo(Certificado, curso=ingles, data_emissao=self.dia(-195), validade=self.dia(170), codigo="OT-0457")
        for tipo, item, nome, titulo in (
            ("disciplina", bd, "plano-de-ensino.pdf", "Plano de ensino: Banco de Dados"),
            ("avaliacao", p1, "p1-corrigida.pdf", "P1 de Banco de Dados, corrigida"),
            ("topico", topicos["Normalização"], "resumo-normalizacao.pdf", "Resumo: formas normais"),
            ("material", apostila, "apostila.pdf", "Apostila de exercícios"),
            ("certificado", certificado, "certificado.pdf", "Certificado: Escrita acadêmica"),
        ):
            arquivos.guardar(tipo, item, "arquivo", nome, pdf_simples(titulo, "Documento fictício, criado para a demonstração."))
        self.ligada("Renovar certificado: Escrita acadêmica", 80, certificado)
