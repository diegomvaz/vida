from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from estudos.api import SerializadorSessao
from estudos.models import Avaliacao, Sessao
from nucleo.api import data_valida
from nucleo.busca import rota_de
from nucleo.models import Pessoa
from recordacoes.api import SerializadorRecordacao
from recordacoes.models import LONGOS, Recordacao
from saude.api import SerializadorAtividade, SerializadorPeso, SerializadorRefeicao
from saude.models import Atividade, Consulta, Exame, Peso, Refeicao
from tarefas.api import SerializadorTarefa, tarefas_com_ultima_vez
from tarefas.models import Execucao, Tarefa
from tarefas.repeticao import dia_do_mes

DIAS_DE_ANIVERSARIOS = 7
DIAS_DE_COMPROMISSOS = 14
MAXIMO_DA_AGENDA = timedelta(days=62)


def aniversarios(de, ate):
    """Em anos não bissextos, 29 de fevereiro é lembrado no dia 28."""
    lista = []
    for pessoa in Pessoa.objects.filter(aniversario_dia__isnull=False, ocultar_no_painel=False):
        for ano in range(de.year, ate.year + 1):
            data = dia_do_mes(ano, pessoa.aniversario_mes, pessoa.aniversario_dia)
            if de <= data <= ate:
                nascimento = pessoa.aniversario_ano
                lista.append(
                    {
                        "pessoa": pessoa.pk,
                        "nome": str(pessoa),
                        "data": data,
                        "idade": ano - nascimento if nascimento else None,
                    }
                )
    return sorted(lista, key=lambda a: (a["data"], a["nome"]))


def compromissos(de, ate, so_pendentes):
    """Consultas, exames agendados, provas e entregas do período."""
    consultas = Consulta.objects.filter(data_hora__date__range=(de, ate)).select_related(
        "profissional__pessoa", "local"
    )
    avaliacoes = Avaliacao.objects.filter(data_hora__date__range=(de, ate)).select_related(
        "curso", "local"
    )
    if so_pendentes:
        consultas = consultas.filter(situacao="agendada")
        avaliacoes = avaliacoes.filter(situacao="prevista")
    exames = Exame.objects.filter(
        situacao="agendado", data_agendada__date__range=(de, ate)
    ).select_related("local")

    lista = [
        *(("consulta", c, c.data_hora, c.local) for c in consultas.exclude(situacao="cancelada")),
        *(("exame", e, e.data_agendada, e.local) for e in exames),
        *(
            (a.tipo, a, a.data_hora, a.curso)
            for a in avaliacoes.exclude(situacao="cancelada")
        ),
    ]
    lista.sort(key=lambda item: item[2])
    return [
        {
            "id": objeto.pk,
            "tipo": tipo,
            "titulo": str(objeto),
            "detalhe": str(detalhe or ""),
            "data": timezone.localdate(momento),
            "hora": f"{timezone.localtime(momento):%H:%M}",
            "rota": rota_de(objeto),
        }
        for tipo, objeto, momento, detalhe in lista
    ]


def registros_do_dia(hoje):
    execucoes = Execucao.objects.filter(data=hoje).select_related("tarefa")
    lista = [(e.pk, e.tarefa, e.resultado) for e in execucoes]
    lista += [
        (r.pk, r, f"{r.calorias} kcal" if r.calorias else r.get_tipo_display().lower())
        for r in Refeicao.objects.filter(data_hora__date=hoje)
    ]
    lista += [(a.pk, a, "exercício") for a in Atividade.objects.filter(data=hoje)]
    lista += [(p.pk, p, "peso do dia") for p in Peso.objects.filter(data=hoje)]
    lista += [
        (s.pk, s, f"{s.duracao_min} min") for s in Sessao.objects.filter(data_hora__date=hoje)
    ]
    lista += [
        (r.pk, r, "recordação") for r in Recordacao.objects.filter(inicio=hoje, inicio_precisao="dia")
    ]
    return [
        {"id": pk, "titulo": str(objeto), "detalhe": detalhe, "rota": rota_de(objeto)}
        for pk, objeto, detalhe in lista
    ]


def recordacoes_do_dia(dia):
    """O que foi vivido no dia e, depois, na mesma data em outros anos."""
    exatas = Recordacao.objects.filter(inicio_precisao="dia").prefetch_related("locais", "pessoas")
    # Uma viagem aparece em todos os dias entre o início e o fim.
    vividas = exatas.filter(
        Q(inicio=dia)
        | Q(inicio__lt=dia, fim__gte=dia, fim_precisao="dia") & ~Q(tipo__in=LONGOS)
    )
    de_outros_anos = exatas.filter(
        inicio__month=dia.month,
        inicio__day=dia.day,
        inicio__year__lt=dia.year,
        ocultar_no_painel=False,
    ).exclude(pk__in=vividas.values("pk"))
    return {
        "recordacoes": SerializadorRecordacao(vividas, many=True).data,
        "neste_dia": SerializadorRecordacao(de_outros_anos, many=True).data,
    }


class Hoje(APIView):
    def get(self, request):
        hoje = timezone.localdate()
        pendentes = tarefas_com_ultima_vez().filter(situacao="ativa", proximo_prazo__lte=hoje)
        limite = hoje + timedelta(days=DIAS_DE_COMPROMISSOS)
        return Response(
            {
                "data": hoje,
                "atrasadas": SerializadorTarefa(
                    pendentes.filter(proximo_prazo__lt=hoje), many=True
                ).data,
                "do_dia": SerializadorTarefa(pendentes.filter(proximo_prazo=hoje), many=True).data,
                "compromissos": compromissos(hoje, limite, so_pendentes=True),
                "registros": registros_do_dia(hoje),
                "aniversarios": aniversarios(hoje, hoje + timedelta(days=DIAS_DE_ANIVERSARIOS)),
                **recordacoes_do_dia(hoje),
            }
        )


class Dia(APIView):
    """Tudo o que aconteceu, ou está marcado, em um dia qualquer."""

    def get(self, request, data):
        dia = data_valida(data)
        contexto = {"request": request}
        execucoes = Execucao.objects.filter(data=dia).select_related("tarefa")
        peso = Peso.objects.filter(data=dia).first()

        def lista(serializador, consulta):
            return serializador(consulta, many=True, context=contexto).data

        return Response(
            {
                "data": dia,
                "execucoes": [
                    {
                        "id": e.pk,
                        "titulo": e.tarefa.titulo,
                        "resultado": e.resultado,
                        "observacao": e.observacao,
                        "rota": rota_de(e.tarefa),
                    }
                    for e in execucoes
                ],
                "tarefas": lista(
                    SerializadorTarefa,
                    tarefas_com_ultima_vez().filter(situacao="ativa", proximo_prazo=dia),
                ),
                "compromissos": compromissos(dia, dia, so_pendentes=False),
                "refeicoes": lista(
                    SerializadorRefeicao, Refeicao.objects.filter(data_hora__date=dia).order_by("data_hora")
                ),
                "peso": SerializadorPeso(peso).data if peso else None,
                "atividades": lista(
                    SerializadorAtividade,
                    Atividade.objects.filter(data=dia).prefetch_related("series"),
                ),
                "sessoes": lista(
                    SerializadorSessao,
                    Sessao.objects.filter(data_hora__date=dia)
                    .select_related("curso")
                    .prefetch_related("topicos")
                    .order_by("data_hora"),
                ),
                **recordacoes_do_dia(dia),
                "aniversarios": aniversarios(dia, dia),
            }
        )


class Agenda(APIView):
    def get(self, request):
        de = data_valida(request.query_params.get("de"))
        ate = data_valida(request.query_params.get("ate"))
        if not timedelta(0) <= ate - de <= MAXIMO_DA_AGENDA:
            raise serializers.ValidationError({"detail": "Período inválido."})
        tarefas = Tarefa.objects.filter(situacao="ativa", proximo_prazo__range=(de, ate))
        eventos = compromissos(de, ate, so_pendentes=False)
        eventos += [
            {
                "id": t.pk,
                "tipo": "tarefa",
                "titulo": t.titulo,
                "detalhe": "",
                "data": t.proximo_prazo,
                "hora": "",
                "rota": rota_de(t),
            }
            for t in tarefas
        ]
        eventos += [
            {
                "id": a["pessoa"],
                "tipo": "aniversario",
                "titulo": a["nome"],
                "detalhe": f"{a['idade']} anos" if a["idade"] else "",
                "data": a["data"],
                "hora": "",
                "rota": f"/pessoas/{a['pessoa']}",
            }
            for a in aniversarios(de, ate)
        ]
        return Response(sorted(eventos, key=lambda e: (e["data"], e["hora"], e["titulo"])))
