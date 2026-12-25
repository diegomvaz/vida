import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { useAba } from "../componentes/Abas";
import { Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { type CampoDef, type Dados, FormRegistro } from "../componentes/FormRegistro";
import { TarefasLigadas } from "../componentes/TarefasLigadas";
import { dataCurta, dataHora, duracao, isoEm, numero } from "../formato";
import {
  camposAvaliacao,
  camposCertificado,
  camposCurso,
  camposDisciplina,
  camposMaterial,
  camposSessao,
  camposTopico,
  novaSessao,
  novoCertificado,
  novoCurso,
  SITUACOES_AVALIACAO,
  SITUACOES_CURSO,
  SITUACOES_DISCIPLINA,
  SITUACOES_MATERIAL,
  SITUACOES_TOPICO,
  TIPOS_AVALIACAO,
  TIPOS_CURSO,
  TIPOS_MATERIAL,
} from "../modulos/estudos";
import type {
  Avaliacao,
  Certificado,
  Curso,
  Disciplina,
  Material,
  Sessao,
  Topico,
} from "../tipos";
import { Fatos } from "./Medico";

function Progresso({ curso }: { curso: Curso }) {
  if (curso.progresso === null) return null;
  return (
    <span className="progresso">
      <progress max={100} value={curso.progresso} aria-label="Tópicos dominados" />
      <small>{numero(curso.progresso)}% dominado</small>
    </span>
  );
}

const semana = (c: Curso) =>
  c.meta_semanal_min
    ? `${duracao(c.minutos_semana)} de ${duracao(c.meta_semanal_min)} nesta semana`
    : c.minutos_semana
      ? `${duracao(c.minutos_semana)} nesta semana`
      : "";

export function Estudos() {
  const navegar = useNavigate();
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Curso[]>({ queryKey: ["cursos"] });
  const provas =
    useQuery<Avaliacao[]>({ queryKey: [`avaliacoes?de=${isoEm(0)}`] }).data?.filter(
      (a) => a.situacao === "prevista",
    ) ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const cursos = consulta.data;
  const total = cursos.reduce((s, c) => s + c.minutos_semana, 0);

  return (
    <>
      <header className="topo">
        <h1>Estudos</h1>
        <button onClick={() => setCriando(true)}>Novo curso</button>
      </header>
      {cursos.length === 0 && (
        <p className="vazio">Cadastre uma graduação, uma certificação ou outro curso para começar.</p>
      )}
      {total > 0 && <p>Você estudou {duracao(total)} nesta semana.</p>}
      {provas.length > 0 && (
        <section>
          <h2>Próximas provas e entregas</h2>
          <ul className="simples">
            {provas.slice(0, 5).map((a) => (
              <li key={a.id}>
                <Link to={`/estudos/${a.curso}?aba=avaliacoes`}>
                  {a.titulo}
                  <small className="bloco">{a.disciplina_nome ?? a.curso_nome}</small>
                </Link>
                <small>{dataHora(a.data_hora)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {Object.entries(SITUACOES_CURSO).map(([situacao, nome]) => {
        const grupo = cursos.filter((c) => c.situacao === situacao);
        return (
          grupo.length > 0 && (
            <section key={situacao}>
              <h2>{nome}</h2>
              <ul className="simples">
                {grupo.map((c) => (
                  <li key={c.id}>
                    <Link to={`/estudos/${c.id}`}>
                      {c.nome}
                      <small className="bloco">
                        {[TIPOS_CURSO[c.tipo], c.instituicao, semana(c)].filter(Boolean).join(", ")}
                      </small>
                      <Progresso curso={c} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      {criando && (
        <Folha titulo="Novo curso" aoFechar={() => setCriando(false)}>
          <FormRegistro<Curso>
            rota="cursos"
            campos={camposCurso}
            inicial={novoCurso()}
            aoSalvar={(c) => navegar(`/estudos/${c.id}`)}
          />
        </Folha>
      )}
    </>
  );
}

const ABAS = {
  disciplinas: "Disciplinas",
  avaliacoes: "Provas e entregas",
  topicos: "Tópicos",
  materiais: "Materiais",
  sessoes: "Sessões",
  certificados: "Certificado",
};

export function PaginaCurso() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [editando, setEditando] = useState(false);
  const [aba, barra] = useAba(ABAS);
  const consulta = useQuery<Curso>({ queryKey: ["cursos", id] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const c = consulta.data;
  return (
    <>
      <header className="topo">
        <h1>{c.nome}</h1>
        <button className="discreto" onClick={() => setEditando(true)}>
          Editar
        </button>
      </header>
      <Fatos
        itens={[
          ["Tipo", TIPOS_CURSO[c.tipo]],
          ["Instituição", c.instituicao],
          ["Situação", SITUACOES_CURSO[c.situacao]],
          ["Início", c.inicio && dataCurta(c.inicio)],
          c.fim ? ["Fim", dataCurta(c.fim)] : ["Fim previsto", c.fim_previsto && dataCurta(c.fim_previsto)],
          ["Estudo", semana(c)],
          ["Matrícula", c.detalhes.matricula],
          ["Carga horária", c.detalhes.carga_horaria],
          ["Prova", [c.detalhes.codigo_prova, c.detalhes.versao_prova].filter(Boolean).join(", ")],
        ]}
      />
      <Progresso curso={c} />
      {c.link && (
        <p>
          <a href={c.link} target="_blank" rel="noreferrer">
            Abrir a página do curso
          </a>
        </p>
      )}
      {c.observacoes && (
        <section className="markdown">
          <Markdown>{c.observacoes}</Markdown>
        </section>
      )}
      {barra}
      {aba === "disciplinas" && <Disciplinas curso={c.id} />}
      {aba === "avaliacoes" && <Avaliacoes curso={c.id} />}
      {aba === "topicos" && <Topicos curso={c.id} />}
      {aba === "materiais" && <Materiais curso={c.id} />}
      {aba === "sessoes" && <Sessoes curso={c.id} />}
      {aba === "certificados" && <Certificados curso={c.id} />}
      {editando && (
        <Folha titulo="Editar curso" aoFechar={() => setEditando(false)}>
          <FormRegistro
            rota="cursos"
            id={c.id}
            campos={camposCurso}
            inicial={c}
            aoSalvar={() => setEditando(false)}
            aoExcluir={() => navegar("/estudos", { replace: true })}
          />
        </Folha>
      )}
    </>
  );
}

/** Lista de itens do curso, com criação e edição na mesma folha. */
function ItensDoCurso<T extends { id: string }>(props: {
  curso: string;
  rota: string;
  novo: string;
  vazio: string;
  inicial: (itens: T[]) => Dados;
  campos: (id?: string) => CampoDef[];
  ordenar?: (itens: T[]) => T[];
  linha: (item: T, abrir: () => void) => ReactNode;
  rodapeDaFolha?: (item: T) => ReactNode;
}) {
  const [aberto, setAberto] = useState<T | "novo" | null>(null);
  const consulta = useQuery<T[]>({ queryKey: [`${props.rota}?curso=${props.curso}`] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const itens = props.ordenar?.(consulta.data) ?? consulta.data;
  const fechar = () => setAberto(null);
  const item = aberto === "novo" ? null : aberto;
  return (
    <>
      <div>
        <button onClick={() => setAberto("novo")}>{props.novo}</button>
      </div>
      {itens.length === 0 ? (
        <p className="vazio">{props.vazio}</p>
      ) : (
        <ul className="simples">
          {itens.map((i) => (
            <li key={i.id}>{props.linha(i, () => setAberto(i))}</li>
          ))}
        </ul>
      )}
      {aberto && (
        <Folha titulo={item ? "Editar" : props.novo} aoFechar={fechar}>
          <FormRegistro
            rota={props.rota}
            id={item?.id}
            campos={props.campos(item?.id)}
            inicial={item ?? { ...props.inicial(itens), curso: props.curso }}
            aoSalvar={fechar}
            aoExcluir={fechar}
          />
          {item && props.rodapeDaFolha?.(item)}
        </Folha>
      )}
    </>
  );
}

const Titulo = (props: { abrir: () => void; texto: string; detalhe: ReactNode }) => (
  <button className="abrir" onClick={props.abrir}>
    {props.texto}
    <small className="bloco">{props.detalhe}</small>
  </button>
);
const juntar = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join(", ");

const Disciplinas = ({ curso }: { curso: string }) => (
  <ItensDoCurso<Disciplina>
    curso={curso}
    rota="disciplinas"
    novo="Nova disciplina"
    vazio="Nenhuma disciplina. Certificações e cursos livres podem ficar sem."
    inicial={() => ({ nome: "", situacao: "cursando", periodo: "" })}
    campos={() => camposDisciplina}
    linha={(d, abrir) => (
      <>
        <Titulo
          abrir={abrir}
          texto={d.nome}
          detalhe={juntar(
            d.periodo,
            SITUACOES_DISCIPLINA[d.situacao].toLowerCase(),
            d.professor_nome,
            d.faltas !== null &&
              `${d.faltas}${d.limite_faltas !== null ? ` de ${d.limite_faltas}` : ""} faltas`,
          )}
        />
        <small>
          {d.nota_final !== null
            ? `nota final ${numero(d.nota_final)}`
            : d.media_parcial !== null && `média ${numero(d.media_parcial)}`}
          {d.media_minima !== null && (
            <span className="bloco">mínima {numero(d.media_minima)}</span>
          )}
        </small>
      </>
    )}
  />
);

function Avaliacoes({ curso }: { curso: string }) {
  const [preparar, setPreparar] = useState<Avaliacao | null>(null);
  return (
    <>
      <ItensDoCurso<Avaliacao>
        curso={curso}
        rota="avaliacoes"
        novo="Nova prova ou entrega"
        vazio="Nenhuma prova ou entrega."
        inicial={() => ({
          titulo: "",
          tipo: "prova",
          situacao: "prevista",
          data_hora: "",
          nota_maxima: 10,
        })}
        campos={() => camposAvaliacao(curso)}
        linha={(a, abrir) => (
          <>
            <Titulo
              abrir={abrir}
              texto={a.titulo}
              detalhe={juntar(
                TIPOS_AVALIACAO[a.tipo],
                a.disciplina_nome,
                a.situacao !== "prevista" && SITUACOES_AVALIACAO[a.situacao].toLowerCase(),
              )}
            />
            <small>
              {dataHora(a.data_hora)}
              {a.nota !== null && (
                <span className="bloco">
                  nota {numero(a.nota)} de {numero(a.nota_maxima)}
                </span>
              )}
            </small>
            {a.situacao === "prevista" && (
              <button className="discreto" onClick={() => setPreparar(a)}>
                Preparar
              </button>
            )}
          </>
        )}
        rodapeDaFolha={(a) => <TarefasLigadas origem={a.id} />}
      />
      {preparar && (
        <Folha titulo={`Preparar: ${preparar.titulo}`} aoFechar={() => setPreparar(null)}>
          <FormRegistro
            rota={`avaliacoes/${preparar.id}/gerar-tarefa`}
            campos={[
              { nome: "titulo", rotulo: "Tarefa (ex.: fazer simulado)", obrigatorio: true, foco: true },
              { nome: "prazo", rotulo: "Prazo (em branco, o dia da prova)", tipo: "data" },
            ]}
            inicial={{ titulo: "", prazo: null }}
            botao="Criar tarefa"
            aoSalvar={() => setPreparar(null)}
          />
        </Folha>
      )}
    </>
  );
}

type TopicoComNivel = Topico & { nivel: number };

/** Coloca cada subtópico logo abaixo do seu tópico. */
function emArvore(topicos: TopicoComNivel[]): TopicoComNivel[] {
  const descer = (pai: string | null, nivel: number): TopicoComNivel[] =>
    topicos
      .filter((t) => t.topico_pai === pai)
      .flatMap((t) => [{ ...t, nivel }, ...descer(t.id, nivel + 1)]);
  return descer(null, 0);
}

function Topicos({ curso }: { curso: string }) {
  const { enviar, enviando } = useEnviar();
  return (
    <ItensDoCurso<TopicoComNivel>
      curso={curso}
      rota="topicos"
      novo="Novo tópico"
      vazio="Liste a ementa ou os domínios da prova para acompanhar o progresso."
      ordenar={emArvore}
      inicial={(itens) => ({
        nome: "",
        situacao: "nao_iniciado",
        ordem: Math.max(0, ...itens.map((t) => t.ordem)) + 1,
      })}
      campos={(id) => camposTopico(curso, id)}
      linha={(t, abrir) => (
        <>
          <span className="recuo" style={{ width: `${t.nivel}rem` }} />
          <Titulo abrir={abrir} texto={t.nome} detalhe={t.peso && `peso ${numero(t.peso)}%`} />
          <select
            aria-label={`Situação de ${t.nome}`}
            disabled={enviando}
            value={t.situacao}
            onChange={(e) =>
              enviar({ rota: `topicos/${t.id}`, metodo: "PATCH", dados: { situacao: e.target.value } })
            }
          >
            {Object.entries(SITUACOES_TOPICO).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
              </option>
            ))}
          </select>
        </>
      )}
    />
  );
}

const Materiais = ({ curso }: { curso: string }) => (
  <ItensDoCurso<Material>
    curso={curso}
    rota="materiais"
    novo="Novo material"
    vazio="Nenhum livro, videoaula, apostila ou site."
    inicial={() => ({ titulo: "", tipo: "livro", situacao: "a_ver", autor: "", link: "" })}
    campos={() => camposMaterial}
    linha={(m, abrir) => (
      <>
        <Titulo
          abrir={abrir}
          texto={m.titulo}
          detalhe={juntar(TIPOS_MATERIAL[m.tipo], m.autor, SITUACOES_MATERIAL[m.situacao].toLowerCase())}
        />
        {m.link && (
          <a className="externo" href={m.link} target="_blank" rel="noreferrer">
            Abrir
          </a>
        )}
      </>
    )}
  />
);

const Sessoes = ({ curso }: { curso: string }) => (
  <ItensDoCurso<Sessao>
    curso={curso}
    rota="sessoes"
    novo="Nova sessão"
    vazio="Nenhuma sessão de estudo registrada."
    inicial={() => novaSessao(curso)}
    campos={() => camposSessao(curso)}
    linha={(s, abrir) => (
      <>
        <Titulo abrir={abrir} texto={duracao(s.duracao_min)} detalhe={s.observacao} />
        <small>{dataHora(s.data_hora)}</small>
      </>
    )}
  />
);

function Certificados({ curso }: { curso: string }) {
  const { enviar, enviando } = useEnviar();
  return (
    <ItensDoCurso<Certificado>
      curso={curso}
      rota="certificados"
      novo="Novo certificado"
      vazio="Guarde aqui o diploma ou a certificação quando sair."
      inicial={novoCertificado}
      campos={() => camposCertificado}
      linha={(c, abrir) => (
        <>
          <Titulo
            abrir={abrir}
            texto={`Emitido em ${dataCurta(c.data_emissao)}`}
            detalhe={juntar(c.validade && `válido até ${dataCurta(c.validade)}`, c.codigo)}
          />
          {c.validade && (
            <button
              className="discreto"
              disabled={enviando}
              onClick={() =>
                enviar({ rota: `certificados/${c.id}/gerar-tarefa`, aviso: "Tarefa de renovação criada." })
              }
            >
              Lembrar de renovar
            </button>
          )}
        </>
      )}
      rodapeDaFolha={(c) => <TarefasLigadas origem={c.id} />}
    />
  );
}
