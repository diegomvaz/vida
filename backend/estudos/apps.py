from django.apps import AppConfig


class EstudosConfig(AppConfig):
    name = "estudos"

    def ready(self):
        from nucleo import arquivos
        from nucleo.busca import registrar

        from .models import Avaliacao, Certificado, Curso, Disciplina, Material, Sessao, Topico

        for modelo, pasta, extras in (
            (Disciplina, "Disciplinas", {}),
            (Avaliacao, "Provas e entregas", {"ano": lambda a: a.data_hora.year}),
            (Topico, "Tópicos", {}),
            (Material, "Materiais", {}),
            (Certificado, "Certificados", {"ano": lambda c: c.data_emissao.year}),
        ):
            arquivos.registrar(
                modelo._meta.model_name, modelo, pasta=f"Estudos/{pasta}", papeis=("arquivo",), **extras
            )
        registrar(
            Curso,
            "Cursos",
            rota=lambda c: f"/estudos/{c.pk}",
            textos=lambda c: [c.instituicao, c.observacoes, *c.detalhes.values()],
            detalhe=lambda c: c.get_situacao_display().lower(),
        )
        for modelo, nome, aba, textos in (
            (Disciplina, "Disciplinas", "disciplinas", lambda d: [d.periodo]),
            (Avaliacao, "Avaliações", "avaliacoes", lambda a: [a.get_tipo_display()]),
            (Topico, "Tópicos", "topicos", lambda t: []),
            (Material, "Materiais", "materiais", lambda m: [m.autor]),
            (Sessao, "Sessões de estudo", "sessoes", lambda s: [s.observacao]),
            (Certificado, "Certificados", "certificados", lambda c: [c.codigo]),
        ):
            registrar(
                modelo,
                nome,
                rota=lambda o, aba=aba: f"/estudos/{o.curso_id}?aba={aba}",
                textos=textos,
                detalhe=lambda o: o.curso.nome,
                relacionados=("curso",),
            )
