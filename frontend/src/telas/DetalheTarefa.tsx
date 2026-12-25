import { useMutation, useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { api, atualizarDados, consultas } from "../api";
import { useAcoesTarefa } from "../componentes/acoes";
import { BotaoExcluir, Campo, Carregando, Erro, Folha, useAviso } from "../componentes/base";
import { FormTarefa } from "../componentes/FormTarefa";
import { mesmoNome, SeletorPessoa } from "../componentes/SeletorPessoa";
import { dataCurta, descreverRepeticao, isoEm, nomeArea, prazo } from "../formato";
import type { Execucao, Pessoa, Tarefa } from "../tipos";

export function DetalheTarefa() {
  const { id } = useParams();
  const consulta = useQuery<Tarefa>({ queryKey: ["tarefas", id] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  return <Conteudo key={id} tarefa={consulta.data} />;
}

function Conteudo({ tarefa }: { tarefa: Tarefa }) {
  const navegar = useNavigate();
  const avisar = useAviso();
  const [folha, setFolha] = useState<"editar" | "registrar" | null>(null);
  const historico = useQuery<Execucao[]>({ queryKey: ["tarefas", tarefa.id, "execucoes"] });
  const { executar, ocupado } = useAcoesTarefa(tarefa);
  const rota = `tarefas/${tarefa.id}`;

  const mudarSituacao = useMutation({
    mutationFn: (situacao: Tarefa["situacao"]) => api(rota, "PATCH", { situacao }),
    onError: (e) => avisar({ texto: e.message }),
    onSettled: atualizarDados,
  });
  const excluir = useMutation({
    mutationFn: () => api(rota, "DELETE"),
    onSuccess: () => {
      navegar("/tarefas", { replace: true });
      consultas.removeQueries({ queryKey: ["tarefas", tarefa.id] });
      atualizarDados();
    },
    onError: (e) => avisar({ texto: e.message }),
  });

  const ativa = tarefa.situacao === "ativa";
  const fatos = [
    ["Prazo", tarefa.proximo_prazo ? prazo(tarefa.proximo_prazo) : "sem prazo"],
    ["Repetição", descreverRepeticao(tarefa.repeticao, tarefa.regra_repeticao)],
    ["Última vez", tarefa.ultima_vez ? dataCurta(tarefa.ultima_vez) : "ainda não feita"],
    ["Área", nomeArea(tarefa.area)],
    ["Cômodo", tarefa.comodo],
    ["Prioridade", tarefa.prioridade === "normal" ? "" : tarefa.prioridade],
    ["Situação", ativa ? "" : tarefa.situacao.replace("concluida", "concluída")],
  ].filter(([, valor]) => valor);

  return (
    <>
      <header className="topo">
        <h1>{tarefa.titulo}</h1>
        <button className="discreto" onClick={() => setFolha("editar")}>
          Editar
        </button>
      </header>
      <dl className="fatos">
        {fatos.map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      {tarefa.origem?.rota && (
        <p>
          Ligada a <Link to={tarefa.origem.rota}>{tarefa.origem.titulo}</Link>
        </p>
      )}

      {ativa && (
        <div className="linha">
          <button className="principal" disabled={ocupado} onClick={() => executar("feita")}>
            Concluir
          </button>
          <button disabled={ocupado} onClick={() => setFolha("registrar")}>
            Concluir com detalhes
          </button>
          <button disabled={ocupado} onClick={() => executar("pulada")}>
            Pular
          </button>
          <label className="adiar">
            Adiar para
            <input
              type="date"
              min={isoEm(0)}
              disabled={ocupado}
              value=""
              onChange={(e) => e.target.value && executar({ adiarPara: e.target.value })}
            />
          </label>
        </div>
      )}

      {tarefa.detalhes && (
        <section className="markdown">
          <Markdown>{tarefa.detalhes}</Markdown>
        </section>
      )}

      <section>
        <h2>Histórico</h2>
        {!historico.data ? (
          <Carregando consulta={historico} />
        ) : historico.data.length === 0 ? (
          <p className="vazio">As conclusões aparecem aqui.</p>
        ) : (
          <>
            <ul className="simples">
              {historico.data.map((e) => (
                <li key={e.id}>
                  <span>
                    {dataCurta(e.data)}
                    {(e.observacao || e.profissional_nome) && (
                      <small className="bloco">
                        {[e.observacao, e.profissional_nome && `por ${e.profissional_nome}`]
                          .filter(Boolean)
                          .join(", ")}
                      </small>
                    )}
                  </span>
                  <small>{e.resultado}</small>
                </li>
              ))}
            </ul>
            <button className="discreto" disabled={ocupado} onClick={() => executar("desfazer")}>
              Desfazer o último registro
            </button>
          </>
        )}
      </section>

      <footer className="linha rodape">
        {ativa ? (
          <>
            <button className="discreto" onClick={() => mudarSituacao.mutate("pausada")}>
              Pausar
            </button>
            <button className="discreto" onClick={() => mudarSituacao.mutate("cancelada")}>
              Cancelar tarefa
            </button>
          </>
        ) : (
          <button onClick={() => mudarSituacao.mutate("ativa")}>Reativar</button>
        )}
        <BotaoExcluir aoConfirmar={() => excluir.mutate()} />
      </footer>

      {folha === "editar" && (
        <Folha titulo="Editar tarefa" aoFechar={() => setFolha(null)}>
          <FormTarefa tarefa={tarefa} aoSalvar={() => setFolha(null)} />
        </Folha>
      )}
      {folha === "registrar" && (
        <Folha titulo="Concluir com detalhes" aoFechar={() => setFolha(null)}>
          <FormExecucao tarefa={tarefa} aoSalvar={() => setFolha(null)} />
        </Folha>
      )}
    </>
  );
}

function FormExecucao({ tarefa, aoSalvar }: { tarefa: Tarefa; aoSalvar: () => void }) {
  const [data, setData] = useState(isoEm(0));
  const [observacao, setObservacao] = useState("");
  const [nome, setNome] = useState("");

  const salvar = useMutation({
    mutationFn: async () => {
      let profissional: string | null = null;
      if (nome.trim()) {
        const pessoas = await consultas.fetchQuery<Pessoa[]>({ queryKey: ["pessoas"], staleTime: 0 });
        const existente = pessoas.find((p) => mesmoNome(p.nome, nome));
        const pessoa =
          existente ??
          (await api<Pessoa>("pessoas", "POST", { nome: nome.trim(), vinculo: "profissional" }));
        profissional = pessoa.id;
      }
      return api(`tarefas/${tarefa.id}/execucoes`, "POST", {
        resultado: "feita",
        data,
        observacao,
        profissional,
      });
    },
    onSuccess: aoSalvar,
    onSettled: atualizarDados,
  });

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!salvar.isPending) salvar.mutate();
      }}
    >
      <Campo rotulo="Quando foi feita">
        <input
          type="date"
          required
          max={isoEm(0)}
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
      </Campo>
      <Campo rotulo="Observação">
        <textarea rows={3} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
      </Campo>
      <Campo rotulo="Quem fez o serviço">
        <SeletorPessoa valor={nome} aoMudar={setNome} />
      </Campo>
      <Erro>{salvar.error?.message}</Erro>
      <button className="principal" disabled={salvar.isPending}>
        Concluir
      </button>
    </form>
  );
}
