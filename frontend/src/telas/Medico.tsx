import { useQuery } from "@tanstack/react-query";
import {
  ChartLine,
  Check,
  FileDown,
  FlaskConical,
  ListTodo,
  Pencil,
  Plus,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import { useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { AbasSaude } from "../componentes/Abas";
import { atualizarDados } from "../api";
import { enviarArquivo } from "../envio";
import { Anexos, AnexosDe, CampoPedido } from "../componentes/Anexos";
import { Campo, Carregando, Folha, useAviso } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { FormRegistro } from "../componentes/FormRegistro";
import { Grafico, textoFaixa } from "../componentes/Grafico";
import { LinhaTempo } from "../componentes/LinhaTempo";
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
  Segmentado,
  Selo,
  Situacao,
  Vazio,
} from "../componentes/ui";
import { dataCurta, dataHora, hora, isoEm, numero, plural, semAcento } from "../formato";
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

const quandoExame = (e: Exame) =>
  e.data_realizacao
    ? dataCurta(e.data_realizacao)
    : e.situacao === "agendado" && e.data_agendada
      ? dataHora(e.data_agendada)
      : "";

const ItensExames = ({ exames, comEspecialidade }: { exames: Exame[]; comEspecialidade?: boolean }) => (
  <ul className="itens">
    {exames.map((e) => (
      <li key={e.id}>
        <Azulejo modulo="saude" icone={FlaskConical} />
        <Link to={`/saude/exames/${e.id}`} className="corpo">
          {e.nome}
          <Partes
            itens={[
              quandoExame(e), comEspecialidade && e.especialidades.join(", "), e.local_nome,
              e.anexos.some((a) => a.papel === "pedido") && "pedido anexado",
            ]}
          />
          {e.resultados.length > 0 && (
            <span className="valores">
              {e.resultados.map((r, i) => (
                <Selo key={i} tom={r.dentro_da_faixa === false ? "alerta" : "neutro"}>
                  {r.marcador} {r.valor} {r.unidade}
                  {r.dentro_da_faixa === false && ", fora da faixa"}
                </Selo>
              ))}
            </span>
          )}
        </Link>
        <span className="passa">
          <Situacao valor={e.situacao} nomes={EXAMES} />
        </span>
      </li>
    ))}
  </ul>
);

const ItensConsultas = ({ consultas }: { consultas: Consulta[] }) => (
  <ul className="itens">
    {consultas.map((c) => (
      <li key={c.id}>
        <DataBloco iso={c.data_hora.slice(0, 10)} modulo="saude" />
        <Link to={`/saude/consultas/${c.id}`} className="corpo">
          {c.profissional_nome}
          <Partes itens={[hora(c.data_hora), c.especialidade]} />
        </Link>
      </li>
    ))}
  </ul>
);

/** A partir de uma consulta, também dá para ligar um exame que já existe. */
function AdicionarExame(props: { consulta?: string; especialidade?: string; aoFechar: () => void }) {
  const { consulta, aoFechar } = props;
  const [modo, setModo] = useState<"novo" | "existente">("novo");
  const [pedido, setPedido] = useState<File | null>(null);
  const navegar = useNavigate();
  const avisar = useAviso();
  const { enviar, enviando } = useEnviar();
  const exames = useQuery<Exame[]>({ queryKey: ["exames"], enabled: !!consulta }).data ?? [];
  const outros = consulta ? exames.filter((e) => !e.consultas.includes(consulta)) : [];
  return (
    <Folha titulo={consulta ? "Adicionar exame à consulta" : "Novo exame"} aoFechar={aoFechar}>
      {outros.length > 0 && (
        <Segmentado
          rotulo="Origem do exame"
          opcoes={{ novo: "Exame novo", existente: "Já cadastrado" }}
          valor={modo}
          aoMudar={setModo}
        />
      )}
      {modo === "novo" ? (
        <FormRegistro<Exame>
          rota="exames"
          campos={[
            ...camposExame,
            {
              nome: "pedido",
              rotulo: "Pedido do exame",
              tipo: "livre",
              render: () => <CampoPedido arquivo={pedido} aoMudar={setPedido} />,
            },
          ]}
          inicial={novoExame(consulta ? [consulta] : [], props.especialidade)}
          aoSalvar={async (exame) => {
            aoFechar();
            if (!pedido) return;
            try {
              await enviarArquivo({ tipo: "exame", id: exame.id }, "pedido", pedido);
              atualizarDados();
            } catch (erro) {
              // O exame já está salvo: leva até ele para tentar o anexo de novo.
              avisar({ texto: `Exame salvo, mas o pedido não foi: ${(erro as Error).message}` });
              navegar(`/saude/exames/${exame.id}`);
            }
          }}
        />
      ) : (
        <Painel>
          <ul className="itens">
            {outros.map((e) => (
              <li key={e.id}>
                <Azulejo modulo="saude" icone={FlaskConical} />
                <button
                  className="corpo"
                  disabled={enviando}
                  onClick={() =>
                    enviar(
                      {
                        rota: `exames/${e.id}`,
                        metodo: "PATCH",
                        dados: { consultas: [...e.consultas, consulta] },
                        aviso: `“${e.nome}” ligado à consulta.`,
                      },
                      { onSuccess: aoFechar },
                    )
                  }
                >
                  {e.nome}
                  <Partes itens={[quandoExame(e), e.especialidades.join(", ") || "avulso"]} />
                </button>
              </li>
            ))}
          </ul>
        </Painel>
      )}
    </Folha>
  );
}

/** Consultas do mesmo grupo diferem só em acentos ou maiúsculas. */
const chaveDe = (especialidade: string) =>
  semAcento(especialidade).trim().replace(/\s+/g, "-") || "sem-especialidade";
const rotaDaEspecialidade = (especialidade: string) =>
  `/saude/especialidades/${encodeURIComponent(chaveDe(especialidade))}`;

type Especialidade = {
  chave: string;
  nome: string;
  profissionais: Profissional[];
  consultas: Consulta[];
  exames: Exame[];
};

/** Um exame ligado a consultas de áreas diferentes aparece em cada uma delas. */
function agrupar(consultas: Consulta[], exames: Exame[], profissionais: Profissional[]) {
  const grupos = new Map<string, Especialidade>();
  const grupo = (especialidade: string) => {
    const chave = chaveDe(especialidade);
    if (!grupos.has(chave))
      grupos.set(chave, {
        chave,
        nome: especialidade.trim() || "Sem especialidade",
        profissionais: [],
        consultas: [],
        exames: [],
      });
    return grupos.get(chave)!;
  };
  for (const p of profissionais) grupo(p.especialidade).profissionais.push(p);
  for (const c of consultas) grupo(c.especialidade).consultas.push(c);
  for (const e of exames)
    for (const g of new Set(e.especialidades.map(grupo))) g.exames.push(e);
  return [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function useMedico() {
  const consultas = useQuery<Consulta[]>({ queryKey: ["consultas"] });
  const exames = useQuery<Exame[]>({ queryKey: ["exames"] });
  const profissionais = useQuery<Profissional[]>({ queryKey: ["profissionais"] });
  const pendente = [consultas, exames, profissionais].find((q) => !q.data);
  return {
    pendente,
    consultas: consultas.data ?? [],
    exames: exames.data ?? [],
    grupos: pendente ? [] : agrupar(consultas.data!, exames.data!, profissionais.data!),
  };
}

const agendadas = (consultas: Consulta[]) =>
  consultas
    .filter((c) => c.situacao === "agendada" && c.data_hora.slice(0, 10) >= isoEm(0))
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
const paraFazer = (exames: Exame[]) =>
  exames.filter((e) => e.situacao === "pedido" || e.situacao === "agendado");

function NovaConsulta({ profissional, aoFechar }: { profissional?: string; aoFechar: () => void }) {
  const navegar = useNavigate();
  return (
    <Folha titulo="Nova consulta" aoFechar={aoFechar}>
      <FormRegistro<Consulta>
        rota="consultas"
        campos={camposConsulta}
        inicial={{ ...novaConsulta(), profissional: profissional ?? null }}
        aoSalvar={(c) => navegar(`/saude/consultas/${c.id}`)}
      />
    </Folha>
  );
}

const VISOES = {
  "/saude/medico": "Por especialidade",
  "/saude/exames": "Exames",
  "/saude/resultados": "Resultados",
};

function Visoes({ atual }: { atual: keyof typeof VISOES }) {
  const navegar = useNavigate();
  return (
    <div>
      <Segmentado rotulo="Como ver" opcoes={VISOES} valor={atual} aoMudar={(rota) => navegar(rota)} />
    </div>
  );
}

/** Filtro de especialidade, guardado no endereço. */
function useArea(grupos: Especialidade[]) {
  const [params, setParams] = useSearchParams();
  const area = params.get("area") ?? "";
  const seletor = grupos.length > 1 && (
    <select
      aria-label="Especialidade"
      value={area}
      onChange={(e) =>
        setParams(
          (p) => {
            if (e.target.value) p.set("area", e.target.value);
            else p.delete("area");
            return p;
          },
          { replace: true },
        )
      }
    >
      <option value="">Todas as especialidades</option>
      {grupos.map((g) => (
        <option key={g.chave} value={g.chave}>
          {g.nome}
        </option>
      ))}
    </select>
  );
  const pertence = (e: Exame) => !area || e.especialidades.some((n) => chaveDe(n) === area);
  return { seletor, pertence };
}

const anoDoExame = (e: Exame) => e.data_realizacao!.slice(0, 4);

/** Todos os exames, de qualquer especialidade ou sem nenhuma. */
export function Exames() {
  const [filtro, setFiltro] = useState("");
  const [criando, setCriando] = useState(false);
  const { pendente, exames, grupos } = useMedico();
  const { seletor, pertence } = useArea(grupos);
  if (pendente) return <Carregando consulta={pendente} />;

  const termo = semAcento(filtro.trim());
  const visiveis = exames.filter(
    (e) =>
      pertence(e) &&
      semAcento([e.nome, e.local_nome, ...e.resultados.map((r) => r.marcador)].join(" ")).includes(termo),
  );
  const abertos = paraFazer(visiveis);
  const feitos = visiveis.filter((e) => !abertos.includes(e));

  return (
    <>
      <Cabecalho titulo="Acompanhamento Médico">
        <BotaoExportar />
        <button className="principal" onClick={() => setCriando(true)}>
          <Plus aria-hidden="true" />
          Novo exame
        </button>
      </Cabecalho>
      <AbasSaude />
      <Visoes atual="/saude/exames" />
      {exames.length === 0 ? (
        <Vazio icone={FlaskConical} titulo="Nenhum exame cadastrado">
          <p>Guarde aqui o pedido, o laudo e os valores. Eles viram gráficos em Resultados.</p>
        </Vazio>
      ) : (
        <>
          <div className="ferramentas">
            <span className="com-lupa">
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Filtrar exames"
                placeholder="Exame, marcador ou laboratório"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
              />
            </span>
            {seletor}
          </div>
          {abertos.length > 0 && (
            <Painel titulo="Para fazer" total={abertos.length}>
              <ItensExames exames={abertos} comEspecialidade />
            </Painel>
          )}
          {[...new Set(feitos.map(anoDoExame))].map((ano) => {
            const doAno = feitos.filter((e) => anoDoExame(e) === ano);
            return (
              <Painel key={ano} titulo={`Feitos em ${ano}`} total={doAno.length}>
                <ItensExames exames={doAno} comEspecialidade />
              </Painel>
            );
          })}
          {visiveis.length === 0 && (
            <Vazio icone={FlaskConical} titulo="Nenhum exame com esse filtro" />
          )}
        </>
      )}
      {criando && <AdicionarExame aoFechar={() => setCriando(false)} />}
    </>
  );
}

const chaveMarcador = (m: Marcador) => `${m.marcador}|${m.unidade}`;
const SeloFaixa = ({ dentro }: { dentro: boolean | null }) =>
  dentro === null ? null : (
    <Selo tom={dentro ? "bom" : "alerta"}>{dentro ? "dentro da faixa" : "fora da faixa"}</Selo>
  );

/** Um marcador por vez, em destaque; a lista ao lado mostra o último valor de cada um. */
export function Resultados() {
  const [params, setParams] = useSearchParams();
  const { pendente, exames, grupos } = useMedico();
  const { seletor, pertence } = useArea(grupos);
  const consulta = useQuery<Marcador[]>({ queryKey: ["marcadores"] });
  if (pendente) return <Carregando consulta={pendente} />;
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const visiveis = new Map(exames.filter(pertence).map((e) => [e.id, e]));
  const marcadores = consulta.data
    .map((m) => ({ ...m, pontos: m.pontos.filter((p) => visiveis.has(p.exame)) }))
    .filter((m) => m.pontos.length > 0);
  const escolhido =
    marcadores.find((m) => chaveMarcador(m) === params.get("marcador")) ?? marcadores[0];
  const escolher = (chave: string) =>
    setParams((p) => (p.set("marcador", chave), p), { replace: true });

  return (
    <>
      <Cabecalho titulo="Acompanhamento Médico">
        <BotaoExportar />
      </Cabecalho>
      <AbasSaude />
      <Visoes atual="/saude/resultados" />
      {consulta.data.length > 0 && seletor && <div className="ferramentas">{seletor}</div>}
      {!escolhido ? (
        <Vazio icone={ChartLine} titulo="Nenhum resultado para mostrar">
          <p>Os gráficos aparecem quando um exame tem resultados numéricos.</p>
        </Vazio>
      ) : (
        <div className="mestre">
          <Painel titulo="Marcadores" total={marcadores.length} className="mestre-lista">
            <ul className="itens">
              {marcadores.map((m) => {
                const ultimo = m.pontos.at(-1)!;
                return (
                  <li key={chaveMarcador(m)}>
                    <button
                      className="corpo"
                      aria-pressed={m === escolhido}
                      onClick={() => escolher(chaveMarcador(m))}
                    >
                      {m.marcador}
                      <small>{dataCurta(ultimo.data)}</small>
                    </button>
                    <span className="lado passa">
                      <strong>
                        {numero(ultimo.valor)} {m.unidade}
                      </strong>
                      {ultimo.dentro === false && <Selo tom="alerta">fora</Selo>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Painel>
          <label className="campo mestre-escolha">
            <span>Marcador</span>
            <select value={chaveMarcador(escolhido)} onChange={(e) => escolher(e.target.value)}>
              {marcadores.map((m) => (
                <option key={chaveMarcador(m)} value={chaveMarcador(m)}>
                  {m.marcador} {m.unidade && `(${m.unidade})`}
                </option>
              ))}
            </select>
          </label>
          <DetalheMarcador
            key={`${chaveMarcador(escolhido)}|${escolhido.pontos.length}`}
            marcador={escolhido}
            exames={visiveis}
          />
        </div>
      )}
    </>
  );
}

function DetalheMarcador({ marcador: m, exames }: { marcador: Marcador; exames: Map<string, Exame> }) {
  const [ativo, setAtivo] = useState(m.pontos.length - 1);
  const p = m.pontos[ativo];
  const anterior = m.pontos[ativo - 1];
  const diferenca = anterior ? p.valor - anterior.valor : null;
  const algumFora = m.pontos.some((q) => q.dentro === false);
  const algumaFaixa = m.pontos.some((q) => q.minimo !== null || q.maximo !== null);
  return (
    <div className="pilha">
      <Painel>
        <div className="recheio">
          <div className="destaque">
            <div>
              <h2>{m.marcador}</h2>
              <small>
                {[
                  dataCurta(p.data),
                  textoFaixa(p.minimo, p.maximo) && `faixa do laudo: ${textoFaixa(p.minimo, p.maximo)}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </small>
            </div>
            <div className="lado">
              <strong style={{ color: "var(--tinta)" }}>
                {numero(p.valor)} <small>{m.unidade}</small>
              </strong>
              <span className="linha">
                {diferenca !== null &&
                  `${diferenca > 0 ? "+" : diferenca < 0 ? "−" : ""}${numero(Math.abs(diferenca))} desde ${dataCurta(anterior.data)}`}
                <SeloFaixa dentro={p.dentro} />
              </span>
            </div>
          </div>
          <LinhaTempo
            grande
            pontos={m.pontos.map((q) => ({ ...q, fora: q.dentro === false }))}
            rotulo={`${m.marcador} ao longo do tempo; os valores estão na tabela abaixo`}
            ativo={ativo}
            aoAtivar={setAtivo}
          />
          {algumaFaixa && (
            <small>
              A coluna clara é a faixa impressa em cada laudo.
              {algumFora && " Os pontos vazados ficaram fora dela."}
            </small>
          )}
        </div>
      </Painel>
      <Painel titulo="Todos os valores" total={m.pontos.length}>
        <div className="rolagem">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Valor</th>
                <th>Faixa do laudo</th>
                <th>Situação</th>
                <th>Exame</th>
              </tr>
            </thead>
            <tbody>
              {[...m.pontos].reverse().map((q, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: "nowrap" }}>{dataCurta(q.data)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <strong>{numero(q.valor)}</strong> {m.unidade}
                  </td>
                  <td>{textoFaixa(q.minimo, q.maximo)}</td>
                  <td>
                    <SeloFaixa dentro={q.dentro} />
                  </td>
                  <td>
                    <Link to={`/saude/exames/${q.exame}`}>{exames.get(q.exame)?.nome}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Painel>
    </div>
  );
}

export function Medico() {
  const [criando, setCriando] = useState<"consulta" | "exame" | null>(null);
  const { pendente, consultas, exames, grupos } = useMedico();
  if (pendente) return <Carregando consulta={pendente} />;
  const proximas = agendadas(consultas);
  const abertos = paraFazer(exames);
  return (
    <>
      <Cabecalho titulo="Acompanhamento Médico">
        <Link to="/saude/profissionais" className="botao">
          <Stethoscope aria-hidden="true" />
          Profissionais
        </Link>
        <BotaoExportar />
        <button onClick={() => setCriando("exame")}>
          <FlaskConical aria-hidden="true" />
          Novo exame
        </button>
        <button className="principal" onClick={() => setCriando("consulta")}>
          <Plus aria-hidden="true" />
          Nova consulta
        </button>
      </Cabecalho>
      <AbasSaude />
      <Visoes atual="/saude/medico" />
      {grupos.length === 0 ? (
        <Vazio icone={Stethoscope} titulo="Nenhuma especialidade ainda">
          <p>Elas aparecem conforme você cadastra consultas. Os exames ficam todos em Exames.</p>
        </Vazio>
      ) : (
        <div className="colunas">
          <div className="grade">
            {grupos.map((g) => {
              const [proxima] = agendadas(g.consultas);
              const ultima = g.consultas.find((c) => c.situacao === "realizada");
              const pendentes = paraFazer(g.exames).length;
              return (
                <article key={g.chave} className="cartao">
                  <Link to={`/saude/especialidades/${encodeURIComponent(g.chave)}`} className="titulo">
                    <Azulejo modulo="saude" icone={Stethoscope} />
                    <span>
                      <b>{g.nome}</b>
                      <small>{g.profissionais.map((p) => p.nome).join(", ")}</small>
                    </span>
                  </Link>
                  <Fatos
                    itens={[
                      ["Próxima", proxima ? dataHora(proxima.data_hora) : "nada marcado"],
                      ["Última", ultima ? dataCurta(ultima.data_hora.slice(0, 10)) : "nenhuma ainda"],
                    ]}
                  />
                  <span className="linha">
                    <Selo>{plural(g.consultas.length, "consulta", "consultas")}</Selo>
                    <Selo>{plural(g.exames.length, "exame", "exames")}</Selo>
                    {pendentes > 0 && <Selo tom="alerta">{pendentes} para fazer</Selo>}
                  </span>
                </article>
              );
            })}
          </div>
          <div className="pilha">
            <Painel titulo="Próximas consultas" total={proximas.length}>
              {proximas.length ? (
                <ItensConsultas consultas={proximas} />
              ) : (
                <div className="recheio apoio">Nada marcado.</div>
              )}
            </Painel>
            {abertos.length > 0 && (
              <Painel titulo="Exames para fazer" total={abertos.length}>
                <ItensExames exames={abertos} comEspecialidade />
              </Painel>
            )}
          </div>
        </div>
      )}
      {criando === "consulta" && <NovaConsulta aoFechar={() => setCriando(null)} />}
      {criando === "exame" && <AdicionarExame aoFechar={() => setCriando(null)} />}
    </>
  );
}

export function PaginaEspecialidade() {
  const { chave } = useParams();
  const [folha, setFolha] = useState<"consulta" | { consulta?: string } | null>(null);
  const { pendente, grupos } = useMedico();
  const marcadores = useQuery<Marcador[]>({ queryKey: ["marcadores"] }).data ?? [];
  if (pendente) return <Carregando consulta={pendente} />;
  const g = grupos.find((x) => x.chave === chave);
  if (!g)
    return (
      <Vazio icone={Stethoscope} titulo="Especialidade não encontrada">
        <Link to="/saude/medico">Ver todas</Link>
      </Vazio>
    );
  const daqui = new Set(g.exames.map((e) => e.id));
  const graficos = marcadores
    .map((m) => ({ ...m, pontos: m.pontos.filter((p) => daqui.has(p.exame)) }))
    .filter((m) => m.pontos.length > 0);
  const semConsulta = g.exames.filter((e) => e.consultas.length === 0);
  const fechar = () => setFolha(null);
  return (
    <>
      <Cabecalho
        titulo={g.nome}
        sub={`${plural(g.consultas.length, "consulta", "consultas")} e ${plural(g.exames.length, "exame", "exames")}`}
        voltar={["/saude/medico", "Acompanhamento Médico"]}
        icone={<Azulejo modulo="saude" icone={Stethoscope} grande />}
      >
        <button onClick={() => setFolha({})}>
          <FlaskConical aria-hidden="true" />
          Novo exame
        </button>
        <button className="principal" onClick={() => setFolha("consulta")}>
          <Plus aria-hidden="true" />
          Nova consulta
        </button>
      </Cabecalho>
      <div className="colunas">
        <div className="pilha">
          <Painel titulo="Consultas e seus exames">
            {g.consultas.length === 0 && (
              <Vazio icone={Stethoscope} titulo="Nenhuma consulta ainda" />
            )}
            {g.consultas.map((c) => {
              const exames = g.exames.filter((e) => e.consultas.includes(c.id));
              return (
                <div key={c.id} className="grupo-consulta">
                  <ul className="itens">
                    <li>
                      <DataBloco iso={c.data_hora.slice(0, 10)} modulo="saude" />
                      <Link to={`/saude/consultas/${c.id}`} className="corpo">
                        {c.motivo || "Consulta"}
                        <Partes itens={[c.data_hora.slice(0, 4), hora(c.data_hora), c.profissional_nome]} />
                      </Link>
                      <span className="passa">
                        <Situacao valor={c.situacao} nomes={CONSULTAS} />
                      </span>
                      <BotaoIcone
                        icone={FlaskConical}
                        rotulo="Adicionar exame a esta consulta"
                        onClick={() => setFolha({ consulta: c.id })}
                      />
                    </li>
                  </ul>
                  {exames.length > 0 && (
                    <div className="aninhados">
                      <ItensExames exames={exames} />
                    </div>
                  )}
                </div>
              );
            })}
          </Painel>
          {semConsulta.length > 0 && (
            <Painel titulo="Exames sem consulta" total={semConsulta.length}>
              <ItensExames exames={semConsulta} />
            </Painel>
          )}
          {graficos.length > 0 && (
            <>
              <h2>Resultados ao longo do tempo</h2>
              <div className="grade">
                {graficos.map((m) => (
                  <Grafico key={`${m.marcador}|${m.unidade}`} dados={m} />
                ))}
              </div>
              <small>A coluna clara é a faixa de referência impressa em cada laudo.</small>
            </>
          )}
        </div>
        <Painel titulo="Profissionais" total={g.profissionais.length}>
          <ul className="itens">
            {g.profissionais.map((p) => (
              <li key={p.id}>
                <Avatar nome={p.nome} pessoa={p.pessoa} />
                <Link to={`/pessoas/${p.pessoa}`} className="corpo">
                  {p.nome}
                  {p.registro && <small>{p.registro}</small>}
                </Link>
                {!p.ativo && <Selo>inativo</Selo>}
              </li>
            ))}
          </ul>
        </Painel>
      </div>
      {folha === "consulta" && (
        <NovaConsulta
          profissional={g.profissionais.length === 1 ? g.profissionais[0].id : undefined}
          aoFechar={fechar}
        />
      )}
      {folha && folha !== "consulta" && (
        <AdicionarExame
          consulta={folha.consulta}
          especialidade={g.chave === "sem-especialidade" ? "" : g.nome}
          aoFechar={fechar}
        />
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
      <Cabecalho titulo="Profissionais" voltar={["/saude/medico", "Acompanhamento Médico"]}>
        <button className="principal" onClick={() => setAberto("novo")}>
          <Plus aria-hidden="true" />
          Novo profissional
        </button>
      </Cabecalho>
      {consulta.data.length ? (
        <Painel>
          <ul className="itens">
            {consulta.data.map((p) => (
              <li key={p.id}>
                <Avatar nome={p.nome} pessoa={p.pessoa} />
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
        sub={c.motivo}
        voltar={[rotaDaEspecialidade(c.especialidade), c.especialidade || "Sem especialidade"]}
        icone={<Avatar nome={c.profissional_nome} pessoa={c.profissional_pessoa} grande />}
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
            titulo="Exames"
            total={exames.length}
            acao={
              <button className="discreto" onClick={() => setFolha("exame")}>
                <Plus aria-hidden="true" />
                Adicionar exame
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
          <AnexosDe
            dono={{ tipo: "consulta", id: c.id }}
            papel="documento"
            titulo="Documentos"
            vazio="Receitas, pedidos e atestados desta consulta."
          />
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
      {folha === "exame" && <AdicionarExame consulta={c.id} aoFechar={fechar} />}
    </>
  );
}

export function PaginaExame() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { enviar, enviando } = useEnviar();
  const [editando, setEditando] = useState(false);
  const consulta = useQuery<Exame>({ queryKey: ["exames", id] });
  const consultas = useQuery<Consulta[]>({ queryKey: ["consultas"] }).data ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const e = consulta.data;
  const ligadas = consultas.filter((c) => e.consultas.includes(c.id));
  const limite = (v: string | number | null) => (v === null ? null : Number(v));
  return (
    <>
      <Cabecalho
        titulo={e.nome}
        sub={quandoExame(e)}
        voltar={
          e.especialidades.length === 1
            ? [rotaDaEspecialidade(e.especialidades[0]), e.especialidades[0] || "Sem especialidade"]
            : ["/saude/exames", "Exames"]
        }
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
        <div className="pilha">
        <Anexos
          dono={{ tipo: "exame", id: e.id }}
          arquivos={e.anexos}
          papel="pedido"
          titulo="Pedido do exame"
          vazio="Guarde aqui o pedido do médico, para ter à mão na hora de fazer o exame."
        />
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
        <Anexos
          dono={{ tipo: "exame", id: e.id }}
          arquivos={e.anexos}
          papel="laudo"
          titulo="Laudo" vazio="Guarde aqui o laudo completo." />
        </div>
        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  ["Situação", <Situacao valor={e.situacao} nomes={EXAMES} />],
                  ["Local", e.local_nome],
                  ["Observação", e.observacao],
                  ["Especialidade", e.especialidades.filter(Boolean).join(", ")],
                ]}
              />
            </div>
          </Painel>
          <Painel titulo="Consultas ligadas" total={ligadas.length}>
            {ligadas.length ? (
              <ItensConsultas consultas={ligadas} />
            ) : (
              <div className="recheio apoio">Exame avulso. Edite para ligar a uma ou mais consultas.</div>
            )}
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
