from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.utils import timezone

from . import repeticao
from .models import Execucao, Tarefa


class OperacaoInvalida(Exception):
    pass


def _travar(tarefa):
    return Tarefa.objects.select_for_update().get(pk=tarefa.pk)


@transaction.atomic
def registrar(tarefa, resultado, data=None, observacao="", profissional=None):
    tarefa = _travar(tarefa)
    if tarefa.situacao != Tarefa.Situacao.ATIVA:
        raise OperacaoInvalida("Só é possível concluir ou pular uma tarefa ativa.")
    hoje = timezone.localdate()
    data = data or hoje
    if data > hoje:
        raise OperacaoInvalida("A data não pode ser futura.")

    # Um registro mais antigo que o último só completa o histórico.
    so_historico = tarefa.execucoes.filter(data__gt=data).exists()
    execucao = Execucao.objects.create(
        tarefa=tarefa,
        data=data,
        resultado=resultado,
        observacao=observacao,
        profissional=profissional,
        prazo_anterior=tarefa.proximo_prazo,
    )
    if tarefa.repeticao == Tarefa.Repeticao.NENHUMA:
        tarefa.situacao = Tarefa.Situacao.CONCLUIDA
    elif not so_historico:
        tarefa.proximo_prazo = repeticao.proximo_prazo(
            tarefa.repeticao, tarefa.regra_repeticao, tarefa.proximo_prazo, data
        )
        # A próxima vez começa com a lista por fazer.
        execucao.marcados = [i["texto"] for i in tarefa.itens if i["feito"]]
        execucao.save(update_fields=["marcados"])
        tarefa.itens = [{**i, "feito": False} for i in tarefa.itens]
    tarefa.save()
    return execucao


@transaction.atomic
def gerar_da_origem(origem, titulo, prazo, repetir=False):
    """Cria uma tarefa ligada a uma consulta, exame, avaliação ou certificado."""
    tipo = ContentType.objects.get_for_model(origem)
    ligadas = Tarefa.objects.filter(origem_tipo=tipo, origem_id=origem.pk, situacao="ativa")
    if not repetir and ligadas.exists():
        raise OperacaoInvalida("Já existe uma tarefa ativa para isto.")
    return Tarefa.objects.create(
        titulo=titulo[:200], proximo_prazo=max(prazo, timezone.localdate()), origem=origem
    )


@transaction.atomic
def desfazer(tarefa):
    tarefa = _travar(tarefa)
    ultima = tarefa.execucoes.order_by("-criado_em").first()
    if ultima is None:
        raise OperacaoInvalida("Não há execução para desfazer.")
    tarefa.proximo_prazo = ultima.prazo_anterior
    if tarefa.situacao == Tarefa.Situacao.CONCLUIDA:
        tarefa.situacao = Tarefa.Situacao.ATIVA
    # Só devolve as marcas: o que mudou na lista depois disso fica.
    tarefa.itens = [{**i, "feito": i["feito"] or i["texto"] in ultima.marcados} for i in tarefa.itens]
    tarefa.save()
    ultima.delete()
    return tarefa


@transaction.atomic
def adiar(tarefa, data):
    tarefa = _travar(tarefa)
    if tarefa.situacao != Tarefa.Situacao.ATIVA:
        raise OperacaoInvalida("Só é possível adiar uma tarefa ativa.")
    if data < timezone.localdate():
        raise OperacaoInvalida("Escolha hoje ou uma data futura.")
    tarefa.proximo_prazo = data
    tarefa.save()
    return tarefa
