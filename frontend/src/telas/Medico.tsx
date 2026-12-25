import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { useAba } from "../componentes/Abas";
import { Campo, Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { FormRegistro } from "../componentes/FormRegistro";
import { Grafico, textoFaixa } from "../componentes/Grafico";
import { TarefasLigadas } from "../componentes/TarefasLigadas";
import { dataCurta, dataHora, isoEm } from "../formato";
import {
  camposConsulta,
  camposDepoisDaConsulta,
  camposExame,
  camposNovoProfissional,
  camposProfissional,
  CONSULTAS,
  EXAMES,
  novaConsulta,
  novoExame,
} from "../modulos/saude";
import type { Consulta, Exame, Marcador, Profissional } from "../tipos";

const ABAS = {
  consultas: "Consultas",
  exames: "Exames",
  resultados: "Resultados",
  profissionais: "Profissionais",
};

export function Medico() {
  const [aba, barra] = useAba(ABAS);
  const [exportando, setExportando] = useState(false);
  return (
    <>
      <h1>Acompanhamento médico</h1>
      {barra}
      {aba === "consultas" && <Consultas />}
      {aba === "exames" && <Exames />}
      {aba === "resultados" && <Resultados />}
      {aba === "profissionais" && <Profissionais />}
      <div className="rodape">
        <button onClick={() => setExportando(true)}>Exportar PDF</button>
      </div>
      {exportando && (
        <Folha titulo="Histórico em PDF" aoFechar={() => setExportando(false)}>
          <Exportar />
        </Folha>
      )}
    </>
  );
}

function Exportar() {
  const [de, setDe] = useState(isoEm(-365));
  const [ate, setAte] = useState(isoEm(0));
  return (
    <div className="grupo">
      <p>Consultas realizadas e exames do período, com as faixas de cada laudo.</p>
      <div className="dupla">
        <Campo rotulo="De">
          <input type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} />
        </Campo>
        <Campo rotulo="Até">
          <input type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} />
        </Campo>
      </div>
      {de && ate && de <= ate ? (
        <a className="botao principal" href={`/api/historico.pdf?de=${de}&ate=${ate}`} download>
          Baixar PDF
        </a>
      ) : (
        <p className="erro">Escolha um período válido.</p>
      )}
    </div>
  );
}

const LinhasConsultas = ({ consultas }: { consultas: Consulta[] }) => (
  <ul className="simples">
    {consultas.map((c) => (
      <li key={c.id}>
        <Link to={`/saude/consultas/${c.id}`}>
          {c.profissional_nome}
          <small className="bloco">{[c.especialidade, c.motivo].filter(Boolean).join(", ")}</small>
        </Link>
        <small>
          {dataHora(c.data_hora)}
          <span className="bloco">{CONSULTAS[c.situacao].toLowerCase()}</span>
        </small>
      </li>
    ))}
  </ul>
);

function Consultas() {
  const navegar = useNavigate();
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Consulta[]>({ queryKey: ["consultas"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const proximas = consulta.data
    .filter((c) => c.situacao === "agendada" && c.data_hora.slice(0, 10) >= isoEm(0))
    .reverse();
  const outras = consulta.data.filter((c) => !proximas.includes(c));
  return (
    <>
      <div>
        <button onClick={() => setCriando(true)}>Nova consulta</button>
      </div>
      {consulta.data.length === 0 && <p className="vazio">Nenhuma consulta cadastrada.</p>}
      {proximas.length > 0 && (
        <section>
          <h2>Próximas</h2>
          <LinhasConsultas consultas={proximas} />
        </section>
      )}
      {outras.length > 0 && (
        <section>
          <h2>Anteriores</h2>
          <LinhasConsultas consultas={outras} />
        </section>
      )}
      {criando && (
        <Folha titulo="Nova consulta" aoFechar={() => setCriando(false)}>
          <FormRegistro<Consulta>
            rota="consultas"
            campos={camposConsulta}
            inicial={novaConsulta()}
            aoSalvar={(c) => navegar(`/saude/consultas/${c.id}`)}
          />
        </Folha>
      )}
    </>
  );
}

const dataExame = (e: Exame) =>
  e.data_realizacao
    ? dataCurta(e.data_realizacao)
    : e.situacao === "agendado" && e.data_agendada
      ? dataHora(e.data_agendada)
      : "";

const LinhasExames = ({ exames }: { exames: Exame[] }) => (
  <ul className="simples">
    {exames.map((e) => (
      <li key={e.id}>
        <Link to={`/saude/exames/${e.id}`}>
          {e.nome}
          <small className="bloco">{EXAMES[e.situacao].toLowerCase()}</small>
        </Link>
        <small>{dataExame(e)}</small>
      </li>
    ))}
  </ul>
);

function NovoExame({ consulta, aoFechar }: { consulta?: string; aoFechar: () => void }) {
  const navegar = useNavigate();
  return (
    <Folha titulo="Novo exame" aoFechar={aoFechar}>
      <FormRegistro<Exame>
        rota="exames"
        campos={camposExame}
        inicial={novoExame(consulta)}
        aoSalvar={(e) => (consulta ? aoFechar() : navegar(`/saude/exames/${e.id}`))}
      />
    </Folha>
  );
}

function Exames() {
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Exame[]>({ queryKey: ["exames"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  return (
    <>
      <div>
        <button onClick={() => setCriando(true)}>Novo exame</button>
      </div>
      {consulta.data.length ? (
        <LinhasExames exames={consulta.data} />
      ) : (
        <p className="vazio">Nenhum exame cadastrado.</p>
      )}
      {criando && <NovoExame aoFechar={() => setCriando(false)} />}
    </>
  );
}

function Resultados() {
  const consulta = useQuery<Marcador[]>({ queryKey: ["marcadores"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  if (!consulta.data.length)
    return <p className="vazio">Os gráficos aparecem quando um exame tem resultados numéricos.</p>;
  return (
    <>
      <small>A barra clara é a faixa de referência impressa em cada laudo.</small>
      {consulta.data.map((m) => (
        <Grafico key={`${m.marcador}|${m.unidade}`} dados={m} />
      ))}
    </>
  );
}

function Profissionais() {
  const [aberto, setAberto] = useState<Profissional | "novo" | null>(null);
  const consulta = useQuery<Profissional[]>({ queryKey: ["profissionais"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const fechar = () => setAberto(null);
  return (
    <>
      <div>
        <button onClick={() => setAberto("novo")}>Novo profissional</button>
      </div>
      {consulta.data.length ? (
        <ul className="simples">
          {consulta.data.map((p) => (
            <li key={p.id}>
              <button className="abrir" onClick={() => setAberto(p)}>
                {p.nome}
                <small className="bloco">{p.especialidade}</small>
              </button>
              <small>{p.ativo ? "" : "inativo"}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="vazio">Nenhum profissional cadastrado.</p>
      )}
      {aberto === "novo" && (
        <Folha titulo="Novo profissional" aoFechar={fechar}>
          <FormRegistro
            rota="profissionais"
            campos={camposNovoProfissional}
            inicial={{ pessoa: null, especialidade: "", registro: "", local: null }}
            aoSalvar={fechar}
          />
        </Folha>
      )}
      {aberto && aberto !== "novo" && (
        <Folha titulo={aberto.nome} aoFechar={fechar}>
          <FormRegistro
            rota="profissionais"
            id={aberto.id}
            campos={camposProfissional}
            inicial={aberto}
            aoSalvar={fechar}
            aoExcluir={fechar}
          />
          <p>
            <Link to={`/pessoas/${aberto.pessoa}`}>Telefone e outros dados</Link>
          </p>
        </Folha>
      )}
    </>
  );
}

export function PaginaConsulta() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { enviar, enviando } = useEnviar();
  const [folha, setFolha] = useState<"editar" | "depois" | "exame" | null>(null);
  const [pergunta, setPergunta] = useState("");
  const consulta = useQuery<Consulta>({ queryKey: ["consultas", id] });
  const exames = useQuery<Exame[]>({ queryKey: [`exames?consulta=${id}`] }).data ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const c = consulta.data;
  const fechar = () => setFolha(null);
  const gravarPerguntas = (perguntas: Consulta["perguntas"]) =>
    enviar({ rota: `consultas/${id}`, metodo: "PATCH", dados: { perguntas } });

  return (
    <>
      <header className="topo">
        <h1>{c.profissional_nome}</h1>
        <button className="discreto" onClick={() => setFolha("editar")}>
          Editar
        </button>
      </header>
      <Fatos
        itens={[
          ["Quando", dataHora(c.data_hora)],
          ["Situação", CONSULTAS[c.situacao]],
          ["Especialidade", c.especialidade],
          ["Local", c.local_nome],
          ["Motivo", c.motivo],
          ["Retorno previsto", c.retorno_previsto && dataCurta(c.retorno_previsto)],
        ]}
      />
      <div className="linha">
        {c.situacao === "agendada" && (
          <button
            className="principal"
            disabled={enviando}
            onClick={() =>
              enviar(
                { rota: `consultas/${id}`, metodo: "PATCH", dados: { situacao: "realizada" } },
                { onSuccess: () => setFolha("depois") },
              )
            }
          >
            Marcar como realizada
          </button>
        )}
        <button onClick={() => setFolha("depois")}>Orientações e retorno</button>
        {c.retorno_previsto && (
          <button
            disabled={enviando}
            onClick={() => enviar({ rota: `consultas/${id}/gerar-tarefa`, aviso: "Tarefa criada." })}
          >
            Criar tarefa para marcar o retorno
          </button>
        )}
      </div>

      <section>
        <h2>Perguntas para levar</h2>
        {c.perguntas.length > 0 && (
          <ul className="simples">
            {c.perguntas.map((p, i) => (
              <li key={i}>
                <label className="caixa">
                  <input
                    type="checkbox"
                    checked={p.respondida}
                    disabled={enviando}
                    onChange={() =>
                      gravarPerguntas(
                        c.perguntas.map((q, j) => (j === i ? { ...q, respondida: !q.respondida } : q)),
                      )
                    }
                  />
                  {p.texto}
                </label>
                <button
                  className="discreto"
                  aria-label={`Remover pergunta ${i + 1}`}
                  disabled={enviando}
                  onClick={() => gravarPerguntas(c.perguntas.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="linha estica"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pergunta.trim() || enviando) return;
            gravarPerguntas([...c.perguntas, { texto: pergunta.trim(), respondida: false }]);
            setPergunta("");
          }}
        >
          <input
            aria-label="Nova pergunta"
            placeholder="Nova pergunta"
            maxLength={500}
            value={pergunta}
            onChange={(e) => setPergunta(e.target.value)}
          />
          <button disabled={enviando}>Adicionar</button>
        </form>
      </section>

      {c.anotacoes && (
        <section>
          <h2>Orientações recebidas</h2>
          <div className="markdown">
            <Markdown>{c.anotacoes}</Markdown>
          </div>
        </section>
      )}
      <section>
        <header className="topo">
          <h2>Exames pedidos</h2>
          <button className="discreto" onClick={() => setFolha("exame")}>
            Novo exame
          </button>
        </header>
        {exames.length > 0 && <LinhasExames exames={exames} />}
      </section>
      <TarefasLigadas origem={c.id} />

      {folha === "editar" && (
        <Folha titulo="Editar consulta" aoFechar={fechar}>
          <FormRegistro
            rota="consultas"
            id={c.id}
            campos={camposConsulta}
            inicial={c}
            aoSalvar={fechar}
            aoExcluir={() => navegar("/saude/medico", { replace: true })}
          />
        </Folha>
      )}
      {folha === "depois" && (
        <Folha titulo="Orientações e retorno" aoFechar={fechar}>
          <FormRegistro
            rota="consultas"
            id={c.id}
            campos={camposDepoisDaConsulta}
            inicial={c}
            aoSalvar={fechar}
          />
        </Folha>
      )}
      {folha === "exame" && <NovoExame consulta={c.id} aoFechar={fechar} />}
    </>
  );
}

export function PaginaExame() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { enviar, enviando } = useEnviar();
  const [editando, setEditando] = useState(false);
  const consulta = useQuery<Exame>({ queryKey: ["exames", id] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const e = consulta.data;
  return (
    <>
      <header className="topo">
        <h1>{e.nome}</h1>
        <button className="discreto" onClick={() => setEditando(true)}>
          Editar
        </button>
      </header>
      <Fatos
        itens={[
          ["Situação", EXAMES[e.situacao]],
          [e.data_realizacao ? "Feito em" : "Marcado para", dataExame(e)],
          ["Local", e.local_nome],
          ["Observação", e.observacao],
        ]}
      />
      {e.consulta && (
        <p>
          <Link to={`/saude/consultas/${e.consulta}`}>Ver a consulta que pediu</Link>
        </p>
      )}
      <div className="linha">
        {e.situacao === "pedido" && (
          <button
            disabled={enviando}
            onClick={() => enviar({ rota: `exames/${id}/gerar-tarefa`, aviso: "Tarefa criada." })}
          >
            Criar tarefa para agendar
          </button>
        )}
        <button className="principal" onClick={() => setEditando(true)}>
          {e.resultados.length ? "Editar resultados" : "Atualizar situação ou resultados"}
        </button>
      </div>
      {e.resultados.length > 0 && (
        <section>
          <h2>Resultados</h2>
          <div className="rolagem cartao">
            <table>
              <thead>
                <tr>
                  <th>Marcador</th>
                  <th>Valor</th>
                  <th>Faixa do laudo</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {e.resultados.map((r, i) => (
                  <tr key={i}>
                    <td>{r.marcador}</td>
                    <td>
                      {r.valor} {r.unidade}
                    </td>
                    <td>
                      {textoFaixa(
                        r.referencia_min === null ? null : Number(r.referencia_min),
                        r.referencia_max === null ? null : Number(r.referencia_max),
                      )}{" "}
                      {r.referencia_texto}
                    </td>
                    <td>
                      {r.dentro_da_faixa === null ? "" : r.dentro_da_faixa ? "dentro" : "fora"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <TarefasLigadas origem={e.id} />
      {editando && (
        <Folha titulo="Editar exame" aoFechar={() => setEditando(false)}>
          <FormRegistro
            rota="exames"
            id={e.id}
            campos={camposExame}
            inicial={e}
            aoSalvar={() => setEditando(false)}
            aoExcluir={() => navegar("/saude/medico?aba=exames", { replace: true })}
          />
        </Folha>
      )}
    </>
  );
}

export function Fatos({ itens }: { itens: [string, string | null | undefined | false][] }) {
  return (
    <dl className="fatos">
      {itens
        .filter(([, valor]) => valor)
        .map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
    </dl>
  );
}
