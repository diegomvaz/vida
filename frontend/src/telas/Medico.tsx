import { useQuery } from "@tanstack/react-query";
import {
  ChartLine,
  Check,
  FileDown,
  FlaskConical,
  ListTodo,
  Pencil,
  Plus,
  Stethoscope,
  X,
} from "lucide-react";
import { useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { AbasSaude } from "../componentes/Abas";
import { Campo, Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { FormRegistro } from "../componentes/FormRegistro";
import { Grafico, textoFaixa } from "../componentes/Grafico";
import { TarefasLigadas } from "../componentes/TarefasLigadas";
import {
  Avatar,
  Azulejo,
  BotaoIcone,
  Cabecalho,
  DataBloco,
  Fatos,
  Painel,
  Partes,
  Selo,
  Situacao,
  Vazio,
} from "../componentes/ui";
import { dataCurta, dataHora, hora, isoEm } from "../formato";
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

function BotaoExportar() {
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState(isoEm(-365));
  const [ate, setAte] = useState(isoEm(0));
  return (
    <>
      <button onClick={() => setAberto(true)}>
        <FileDown aria-hidden="true" />
        Exportar PDF
      </button>
      {aberto && (
        <Folha titulo="Histórico em PDF" aoFechar={() => setAberto(false)}>
          <p className="apoio">
            Reúne as consultas realizadas e os exames do período, com as faixas de cada laudo.
          </p>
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
              <FileDown aria-hidden="true" />
              Baixar PDF
            </a>
          ) : (
            <p className="erro">Escolha um período válido.</p>
          )}
        </Folha>
      )}
    </>
  );
}

const ItensConsultas = ({ consultas }: { consultas: Consulta[] }) => (
  <ul className="itens">
    {consultas.map((c) => (
      <li key={c.id}>
        <DataBloco iso={c.data_hora.slice(0, 10)} modulo="saude" />
        <Link to={`/saude/consultas/${c.id}`} className="corpo">
          {c.profissional_nome}
          <Partes
            itens={[hora(c.data_hora), c.data_hora.slice(0, 4), c.especialidade, c.motivo]}
          />
        </Link>
        <span className="passa">
          <Situacao valor={c.situacao} nomes={CONSULTAS} />
        </span>
      </li>
    ))}
  </ul>
);

export function Consultas() {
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
      <Cabecalho titulo="Consultas">
        <BotaoExportar />
        <button className="principal" onClick={() => setCriando(true)}>
          <Plus aria-hidden="true" />
          Nova consulta
        </button>
      </Cabecalho>
      <AbasSaude />
      {consulta.data.length === 0 && (
        <Vazio icone={Stethoscope} titulo="Nenhuma consulta cadastrada">
          <p>Anote a data, prepare as perguntas e guarde as orientações no mesmo lugar.</p>
        </Vazio>
      )}
      {proximas.length > 0 && (
        <Painel titulo="Próximas" total={proximas.length}>
          <ItensConsultas consultas={proximas} />
        </Painel>
      )}
      {outras.length > 0 && (
        <Painel titulo="Anteriores" total={outras.length}>
          <ItensConsultas consultas={outras} />
        </Painel>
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

const quandoExame = (e: Exame) =>
  e.data_realizacao
    ? dataCurta(e.data_realizacao)
    : e.situacao === "agendado" && e.data_agendada
      ? dataHora(e.data_agendada)
      : "";

const ItensExames = ({ exames }: { exames: Exame[] }) => (
  <ul className="itens">
    {exames.map((e) => (
      <li key={e.id}>
        <Azulejo modulo="saude" icone={FlaskConical} />
        <Link to={`/saude/exames/${e.id}`} className="corpo">
          {e.nome}
          <Partes
            itens={[
              quandoExame(e),
              e.local_nome,
              e.resultados.length > 0 && `${e.resultados.length} resultados`,
            ]}
          />
        </Link>
        <span className="passa">
          <Situacao valor={e.situacao} nomes={EXAMES} />
        </span>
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

export function Exames() {
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Exame[]>({ queryKey: ["exames"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const abertos = consulta.data.filter((e) => ["pedido", "agendado"].includes(e.situacao));
  const feitos = consulta.data.filter((e) => !abertos.includes(e));
  return (
    <>
      <Cabecalho titulo="Exames">
        <button className="principal" onClick={() => setCriando(true)}>
          <Plus aria-hidden="true" />
          Novo exame
        </button>
      </Cabecalho>
      <AbasSaude />
      {consulta.data.length === 0 && (
        <Vazio icone={FlaskConical} titulo="Nenhum exame cadastrado">
          <p>Acompanhe do pedido ao resultado.</p>
        </Vazio>
      )}
      {abertos.length > 0 && (
        <Painel titulo="Para fazer" total={abertos.length}>
          <ItensExames exames={abertos} />
        </Painel>
      )}
      {feitos.length > 0 && (
        <Painel titulo="Feitos" total={feitos.length}>
          <ItensExames exames={feitos} />
        </Painel>
      )}
      {criando && <NovoExame aoFechar={() => setCriando(false)} />}
    </>
  );
}

export function Resultados() {
  const consulta = useQuery<Marcador[]>({ queryKey: ["marcadores"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  return (
    <>
      <Cabecalho titulo="Resultados" sub="A coluna clara é a faixa de referência impressa em cada laudo." />
      <AbasSaude />
      {consulta.data.length ? (
        <div className="grade">
          {consulta.data.map((m) => (
            <Grafico key={`${m.marcador}|${m.unidade}`} dados={m} />
          ))}
        </div>
      ) : (
        <Vazio icone={ChartLine} titulo="Ainda não há gráficos">
          <p>Eles aparecem quando um exame tem resultados numéricos.</p>
        </Vazio>
      )}
    </>
  );
}

export function Profissionais() {
  const [aberto, setAberto] = useState<Profissional | "novo" | null>(null);
  const consulta = useQuery<Profissional[]>({ queryKey: ["profissionais"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const fechar = () => setAberto(null);
  return (
    <>
      <Cabecalho titulo="Profissionais">
        <button className="principal" onClick={() => setAberto("novo")}>
          <Plus aria-hidden="true" />
          Novo profissional
        </button>
      </Cabecalho>
      <AbasSaude />
      {consulta.data.length ? (
        <Painel>
          <ul className="itens">
            {consulta.data.map((p) => (
              <li key={p.id}>
                <Avatar nome={p.nome} />
                <button className="corpo" onClick={() => setAberto(p)}>
                  {p.nome}
                  <Partes itens={[p.especialidade, p.registro]} />
                </button>
                {!p.ativo && <Selo>inativo</Selo>}
              </li>
            ))}
          </ul>
        </Painel>
      ) : (
        <Vazio icone={Stethoscope} titulo="Nenhum profissional cadastrado" />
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
          <p>
            <Link to={`/pessoas/${aberto.pessoa}`}>Telefone e outros dados</Link>
          </p>
          <FormRegistro
            rota="profissionais"
            id={aberto.id}
            campos={camposProfissional}
            inicial={aberto}
            aoSalvar={fechar}
            aoExcluir={fechar}
          />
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
      <Cabecalho
        titulo={c.profissional_nome}
        sub={[c.especialidade, c.motivo].filter(Boolean).join(", ")}
        voltar={["/saude/consultas", "Consultas"]}
        icone={<Avatar nome={c.profissional_nome} grande />}
      >
        <button onClick={() => setFolha("editar")}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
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
            <Check aria-hidden="true" />
            Marcar como realizada
          </button>
        )}
      </Cabecalho>
      <div className="colunas">
        <div className="pilha">
          <Painel titulo="Perguntas para levar" total={c.perguntas.length}>
            {c.perguntas.length > 0 && (
              <ul className="itens">
                {c.perguntas.map((p, i) => (
                  <li key={i}>
                    <label className="caixa" style={{ flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={p.respondida}
                        disabled={enviando}
                        onChange={() =>
                          gravarPerguntas(
                            c.perguntas.map((q, j) =>
                              j === i ? { ...q, respondida: !q.respondida } : q,
                            ),
                          )
                        }
                      />
                      {p.texto}
                    </label>
                    <BotaoIcone
                      icone={X}
                      rotulo={`Remover pergunta ${i + 1}`}
                      disabled={enviando}
                      onClick={() => gravarPerguntas(c.perguntas.filter((_, j) => j !== i))}
                    />
                  </li>
                ))}
              </ul>
            )}
            <form
              className="rapida"
              onSubmit={(e) => {
                e.preventDefault();
                if (!pergunta.trim() || enviando) return;
                gravarPerguntas([...c.perguntas, { texto: pergunta.trim(), respondida: false }]);
                setPergunta("");
              }}
            >
              <Plus aria-hidden="true" />
              <input
                aria-label="Nova pergunta"
                placeholder="Adicionar pergunta"
                maxLength={500}
                value={pergunta}
                onChange={(e) => setPergunta(e.target.value)}
              />
              {pergunta.trim() && (
                <button className="principal" disabled={enviando}>
                  Adicionar
                </button>
              )}
            </form>
          </Painel>
          <Painel
            titulo="Orientações recebidas"
            acao={
              <button className="discreto" onClick={() => setFolha("depois")}>
                {c.anotacoes ? "Editar" : "Anotar"}
              </button>
            }
          >
            <div className="recheio markdown">
              {c.anotacoes ? <Markdown>{c.anotacoes}</Markdown> : <p>Nada anotado ainda.</p>}
            </div>
          </Painel>
          <Painel
            titulo="Exames pedidos"
            total={exames.length}
            acao={
              <button className="discreto" onClick={() => setFolha("exame")}>
                <Plus aria-hidden="true" />
                Novo exame
              </button>
            }
          >
            {exames.length > 0 ? (
              <ItensExames exames={exames} />
            ) : (
              <div className="recheio apoio">Nenhum exame ligado a esta consulta.</div>
            )}
          </Painel>
        </div>
        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  ["Situação", <Situacao valor={c.situacao} nomes={CONSULTAS} />],
                  ["Quando", dataHora(c.data_hora)],
                  ["Local", c.local_nome],
                  ["Retorno", c.retorno_previsto && dataCurta(c.retorno_previsto)],
                ]}
              />
              {c.retorno_previsto ? (
                <button
                  disabled={enviando}
                  onClick={() =>
                    enviar({ rota: `consultas/${id}/gerar-tarefa`, aviso: "Tarefa criada." })
                  }
                >
                  <ListTodo aria-hidden="true" />
                  Lembrar de marcar o retorno
                </button>
              ) : (
                <button onClick={() => setFolha("depois")}>Definir retorno</button>
              )}
            </div>
          </Painel>
          <TarefasLigadas origem={c.id} />
        </div>
      </div>

      {folha === "editar" && (
        <Folha titulo="Editar consulta" aoFechar={fechar}>
          <FormRegistro
            rota="consultas"
            id={c.id}
            campos={camposConsulta}
            inicial={c}
            aoSalvar={fechar}
            aoExcluir={() => navegar("/saude/consultas", { replace: true })}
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
  const limite = (v: string | number | null) => (v === null ? null : Number(v));
  return (
    <>
      <Cabecalho
        titulo={e.nome}
        sub={quandoExame(e)}
        voltar={["/saude/exames", "Exames"]}
        icone={<Azulejo modulo="saude" icone={FlaskConical} grande />}
      >
        {e.situacao === "pedido" && (
          <button
            disabled={enviando}
            onClick={() => enviar({ rota: `exames/${id}/gerar-tarefa`, aviso: "Tarefa criada." })}
          >
            <ListTodo aria-hidden="true" />
            Criar tarefa para agendar
          </button>
        )}
        <button className="principal" onClick={() => setEditando(true)}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
      </Cabecalho>
      <div className="colunas">
        <Painel titulo="Resultados" total={e.resultados.length}>
          {e.resultados.length ? (
            <div className="rolagem">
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
                        <strong>{r.valor}</strong> {r.unidade}
                      </td>
                      <td>
                        {textoFaixa(limite(r.referencia_min), limite(r.referencia_max))}{" "}
                        {r.referencia_texto}
                      </td>
                      <td>
                        {r.dentro_da_faixa !== null && (
                          <Selo tom={r.dentro_da_faixa ? "neutro" : "alerta"}>
                            {r.dentro_da_faixa ? "dentro" : "fora"}
                          </Selo>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Vazio icone={ChartLine} titulo="Sem resultados ainda">
              <p>Quando o laudo sair, edite o exame e copie os valores.</p>
            </Vazio>
          )}
        </Painel>
        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  ["Situação", <Situacao valor={e.situacao} nomes={EXAMES} />],
                  ["Local", e.local_nome],
                  ["Observação", e.observacao],
                  [
                    "Pedido em",
                    e.consulta && <Link to={`/saude/consultas/${e.consulta}`}>Ver a consulta</Link>,
                  ],
                ]}
              />
            </div>
          </Painel>
          <TarefasLigadas origem={e.id} />
        </div>
      </div>
      {editando && (
        <Folha titulo="Editar exame" aoFechar={() => setEditando(false)}>
          <FormRegistro
            rota="exames"
            id={e.id}
            campos={camposExame}
            inicial={e}
            aoSalvar={() => setEditando(false)}
            aoExcluir={() => navegar("/saude/exames", { replace: true })}
          />
        </Folha>
      )}
    </>
  );
}
