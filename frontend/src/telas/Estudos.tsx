import { useQuery } from "@tanstack/react-query";
import {
  Award,
  BookOpen,
  ClipboardList,
  Clock,
  ExternalLink,
  GraduationCap,
  ListTodo,
  ListTree,
  type LucideIcon,
  Paperclip,
  Pencil,
  Plus,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { useAba } from "../componentes/Abas";
import { Anexos, contarArquivos } from "../componentes/Anexos";
import { Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { type CampoDef, type Dados, FormRegistro } from "../componentes/FormRegistro";
import { TarefasLigadas } from "../componentes/TarefasLigadas";
import {
  Azulejo,
  BotaoIcone,
  Cabecalho,
  DataBloco,
  Fatos,
  Painel,
  Partes,
  Situacao,
  Vazio,
} from "../componentes/ui";
import type { Dono } from "../envio";
import { dataCurta, dataHora, diasAte, duracao, hora, isoEm, numero, prazo } from "../formato";
import {
  camposAvaliacao,
  camposCertificado,
  camposCurso,
  camposDisciplina,
  camposMaterial,
  camposSessao,
  camposTopico,
  Cronometro,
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
  Arquivo,
  Avaliacao,
  Certificado,
  Curso,
  Disciplina,
  Material,
  Sessao,
  Topico,
} from "../tipos";

const Barra = (props: { nome: string; valor: string; atual: number; maximo: number }) => (
  <div className="progresso mod-estudos">
    <span>
      {props.nome} <b>{props.valor}</b>
    </span>
    <progress max={props.maximo} value={Math.min(props.atual, props.maximo)} aria-label={props.nome} />
  </div>
);

function Andamento({ curso: c }: { curso: Curso }) {
  return (
    <>
      {c.progresso !== null && (
        <Barra
          nome="Tópicos dominados"
          valor={`${numero(c.progresso)}%`}
          atual={c.progresso}
          maximo={100}
        />
      )}
      {c.meta_semanal_min ? (
        <Barra
          nome="Estudo na semana"
          valor={`${duracao(c.minutos_semana)} de ${duracao(c.meta_semanal_min)}`}
          atual={c.minutos_semana}
          maximo={c.meta_semanal_min}
        />
      ) : null}
    </>
  );
}

const itensProvas = (provas: Avaliacao[]) =>
  provas.map((a) => (
    <li key={a.id}>
      <DataBloco iso={a.data_hora.slice(0, 10)} modulo="estudos" />
      <Link to={`/estudos/${a.curso}?aba=avaliacoes`} className="corpo">
        {a.titulo}
        <Partes itens={[TIPOS_AVALIACAO[a.tipo], hora(a.data_hora), a.disciplina_nome ?? a.curso_nome]} />
      </Link>
      {diasAte(a.data_hora.slice(0, 10)) < 7 && (
        <span className="lado passa">{prazo(a.data_hora.slice(0, 10))}</span>
      )}
    </li>
  ));

export function Estudos() {
  const navegar = useNavigate();
  const [folha, setFolha] = useState<"curso" | number | null>(null);
  const consulta = useQuery<Curso[]>({ queryKey: ["cursos"] });
  const provas =
    useQuery<Avaliacao[]>({ queryKey: [`avaliacoes?de=${isoEm(0)}`] }).data?.filter(
      (a) => a.situacao === "prevista",
    ) ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const cursos = consulta.data;
  const andamento = cursos.filter((c) => c.situacao === "em_andamento");
  const outros = cursos.filter((c) => c.situacao !== "em_andamento");
  const total = cursos.reduce((s, c) => s + c.minutos_semana, 0);

  return (
    <>
      <Cabecalho
        titulo="Estudos"
        sub={total ? `${duracao(total)} de estudo nesta semana` : "Nenhum estudo registrado nesta semana"}
      >
        {cursos.length > 0 && <Cronometro aoParar={setFolha} />}
        <button className="principal" onClick={() => setFolha("curso")}>
          <Plus aria-hidden="true" />
          Novo curso
        </button>
      </Cabecalho>
      {cursos.length === 0 && (
        <Vazio icone={GraduationCap} titulo="Nenhum curso ainda">
          <p>Cadastre uma graduação, uma certificação ou outro curso para começar.</p>
        </Vazio>
      )}
      <div className="colunas">
        <div className="pilha">
          {andamento.length > 0 && (
            <div className="grade">
              {andamento.map((c) => (
                <article key={c.id} className="cartao">
                  <Link to={`/estudos/${c.id}`} className="titulo">
                    <Azulejo modulo="estudos" icone={c.tipo === "certificacao" ? Award : GraduationCap} />
                    <span>
                      <b>{c.nome}</b>
                      <small>{[TIPOS_CURSO[c.tipo], c.instituicao].filter(Boolean).join(", ")}</small>
                    </span>
                  </Link>
                  <Andamento curso={c} />
                </article>
              ))}
            </div>
          )}
          {outros.length > 0 && (
            <Painel titulo="Outros cursos" total={outros.length}>
              <ul className="itens">
                {outros.map((c) => (
                  <li key={c.id}>
                    <Azulejo modulo="estudos" />
                    <Link to={`/estudos/${c.id}`} className="corpo">
                      {c.nome}
                      <Partes itens={[TIPOS_CURSO[c.tipo], c.instituicao]} />
                    </Link>
                    <span className="passa">
                      <Situacao valor={c.situacao} nomes={SITUACOES_CURSO} />
                    </span>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
        </div>
        {cursos.length > 0 && (
          <Painel titulo="Próximas provas e entregas" total={provas.length}>
            {provas.length ? (
              <ul className="itens">{itensProvas(provas.slice(0, 6))}</ul>
            ) : (
              <Vazio icone={ClipboardList} titulo="Nada marcado" />
            )}
          </Painel>
        )}
      </div>
      {folha === "curso" && (
        <Folha titulo="Novo curso" aoFechar={() => setFolha(null)}>
          <FormRegistro<Curso>
            rota="cursos"
            campos={camposCurso}
            inicial={novoCurso()}
            aoSalvar={(c) => navegar(`/estudos/${c.id}`)}
          />
        </Folha>
      )}
      {typeof folha === "number" && (
        <Folha titulo="Salvar sessão de estudo" aoFechar={() => setFolha(null)} firme>
          <FormRegistro
            rota="sessoes"
            campos={camposSessao()}
            inicial={{ ...novaSessao(andamento.length === 1 ? andamento[0].id : null), duracao_min: folha }}
            aoSalvar={() => setFolha(null)}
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
      <Cabecalho
        titulo={c.nome}
        sub={[TIPOS_CURSO[c.tipo], c.instituicao].filter(Boolean).join(", ")}
        voltar={["/estudos", "Estudos"]}
        icone={<Azulejo modulo="estudos" icone={c.tipo === "certificacao" ? Award : undefined} grande />}
      >
        {c.link && (
          <a className="botao" href={c.link} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden="true" />
            Página do curso
          </a>
        )}
        <button onClick={() => setEditando(true)}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
      </Cabecalho>
      {barra}
      <div className="colunas">
        <div className="pilha">
      {aba === "disciplinas" && <Disciplinas curso={c.id} />}
      {aba === "avaliacoes" && <Avaliacoes curso={c.id} />}
      {aba === "topicos" && <Topicos curso={c.id} />}
      {aba === "materiais" && <Materiais curso={c.id} />}
      {aba === "sessoes" && <Sessoes curso={c.id} />}
      {aba === "certificados" && <Certificados curso={c.id} />}
        </div>
        <div className="pilha">
          <Painel titulo="Andamento">
            <div className="recheio">
              <Andamento curso={c} />
              <Fatos
                itens={[
                  ["Situação", <Situacao valor={c.situacao} nomes={SITUACOES_CURSO} />],
                  ["Início", c.inicio && dataCurta(c.inicio)],
                  c.fim
                    ? ["Fim", dataCurta(c.fim)]
                    : ["Fim previsto", c.fim_previsto && dataCurta(c.fim_previsto)],
                  ["Matrícula", c.detalhes.matricula],
                  ["Carga horária", c.detalhes.carga_horaria],
                  ["Prova", [c.detalhes.codigo_prova, c.detalhes.versao_prova].filter(Boolean).join(", ")],
                ]}
              />
            </div>
          </Painel>
          {c.observacoes && (
            <Painel titulo="Observações">
              <div className="recheio markdown">
                <Markdown>{c.observacoes}</Markdown>
              </div>
            </Painel>
          )}
        </div>
      </div>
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
function ItensDoCurso<T extends { id: string; nome?: string; titulo?: string; arquivos?: Arquivo[] }>(props: {
  curso: string;
  rota: string;
  novo: string;
  titulo: string;
  icone: LucideIcon;
  vazio: string;
  inicial: (itens: T[]) => Dados;
  campos: (id?: string) => CampoDef[];
  ordenar?: (itens: T[]) => T[];
  linha: (item: T, abrir: () => void) => ReactNode;
  rodapeDaFolha?: (item: T) => ReactNode;
  /** Só para os itens que aceitam arquivos. */
  anexos?: { dono: Dono["tipo"]; vazio: string };
}) {
  const { anexos } = props;
  /** O id do item, ou "novo". */
  const [aberto, setAberto] = useState<string | null>(null);
  const [vendo, setVendo] = useState<string | null>(null);
  const consulta = useQuery<T[]>({ queryKey: [`${props.rota}?curso=${props.curso}`] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const itens = props.ordenar?.(consulta.data) ?? consulta.data;
  const fechar = () => setAberto(null);
  const item = itens.find((i) => i.id === aberto);
  const comArquivos = itens.find((i) => i.id === vendo);
  const osAnexos = (i: T) =>
    anexos && (
      // Os arquivos são gravados na hora: não contam como mudança a salvar no formulário.
      <div onInput={(e) => e.stopPropagation()}>
        <Anexos
          dono={{ tipo: anexos.dono, id: i.id }}
          arquivos={i.arquivos ?? []}
          papel="arquivo"
          titulo="Arquivos"
          vazio={anexos.vazio}
          galeria
        />
      </div>
    );
  return (
    <>
      <Painel
        titulo={props.titulo}
        total={itens.length}
        acao={
          <button className="discreto" onClick={() => setAberto("novo")}>
            <Plus aria-hidden="true" />
            {props.novo}
          </button>
        }
      >
        {itens.length === 0 ? (
          <Vazio icone={props.icone} titulo="Nada por aqui ainda">
            <p>{props.vazio}</p>
          </Vazio>
        ) : (
          <ul className="itens">
            {itens.map((i) => (
              <li key={i.id}>
                {props.linha(i, () => setAberto(i.id))}
                {!!i.arquivos?.length && (
                  <button
                    className="discreto clipe"
                    aria-label={`Ver ${contarArquivos(i.arquivos.length)}`}
                    title={`Ver ${contarArquivos(i.arquivos.length)}`}
                    onClick={() => setVendo(i.id)}
                  >
                    <Paperclip aria-hidden="true" />
                    {i.arquivos.length}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Painel>
      {comArquivos && (
        <Folha
          titulo={comArquivos.nome ?? comArquivos.titulo ?? props.titulo}
          aoFechar={() => setVendo(null)}
        >
          {osAnexos(comArquivos)}
        </Folha>
      )}
      {(item || aberto === "novo") && (
        <Folha key={aberto} titulo={item ? "Editar" : props.novo} aoFechar={fechar}>
          <FormRegistro<T>
            rota={props.rota}
            id={item?.id}
            campos={[
              ...props.campos(item?.id),
              // Ao editar, os arquivos ficam logo abaixo do formulário.
              ...(anexos && !item
                ? [{ nome: "novos", rotulo: "Arquivos", tipo: "arquivos", dono: anexos.dono, papel: "arquivo" } as CampoDef]
                : []),
            ]}
            inicial={item ?? { ...props.inicial(itens), curso: props.curso }}
            aoSalvar={fechar}
            aoExcluir={fechar}
            aoFaltarAnexo={(i) => setAberto(i.id)}
          />
          {item && osAnexos(item)}
          {item && props.rodapeDaFolha?.(item)}
        </Folha>
      )}
    </>
  );
}

const Titulo = (props: { abrir: () => void; texto: string; detalhe?: ReactNode[] }) => (
  <button className="corpo" onClick={props.abrir}>
    {props.texto}
    {props.detalhe && <Partes itens={props.detalhe} />}
  </button>
);

const Disciplinas = ({ curso }: { curso: string }) => (
  <ItensDoCurso<Disciplina>
    curso={curso}
    rota="disciplinas"
    anexos={{ dono: "disciplina", vazio: "Plano de ensino, cronograma ou anotações de aula." }}
    titulo="Disciplinas"
    icone={BookOpen}
    novo="Nova disciplina"
    vazio="Nenhuma disciplina. Certificações e cursos livres podem ficar sem."
    inicial={() => ({ nome: "", situacao: "cursando", periodo: "" })}
    campos={() => camposDisciplina}
    linha={(d, abrir) => (
      <>
        <Titulo
          abrir={abrir}
          texto={d.nome}
          detalhe={[
            d.periodo,
            d.professor_nome,
            d.faltas !== null &&
              `${d.faltas}${d.limite_faltas !== null ? ` de ${d.limite_faltas}` : ""} faltas`,
          ]}
        />
        <span className="lado passa">
          {d.nota_final !== null
            ? `nota final ${numero(d.nota_final)}`
            : d.media_parcial !== null && `média ${numero(d.media_parcial)}`}
          {d.media_minima !== null && (
            <span>mínima {numero(d.media_minima)}</span>
          )}
        </span>
        <span className="passa">
          <Situacao valor={d.situacao} nomes={SITUACOES_DISCIPLINA} />
        </span>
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
        anexos={{ dono: "avaliacao", vazio: "Enunciado, prova corrigida ou o trabalho entregue." }}
    titulo="Provas e entregas"
    icone={ClipboardList}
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
              detalhe={[
                TIPOS_AVALIACAO[a.tipo],
                a.disciplina_nome,
                a.situacao !== "prevista" && SITUACOES_AVALIACAO[a.situacao].toLowerCase(),
              ]}
            />
            <span className="lado passa">
              {dataHora(a.data_hora)}
              {a.nota !== null && (
                <span>
                  nota {numero(a.nota)} de {numero(a.nota_maxima)}
                </span>
              )}
            </span>
            {a.situacao === "prevista" && (
              <BotaoIcone
                icone={ListTodo}
                rotulo="Criar tarefa de preparação"
                onClick={() => setPreparar(a)}
              />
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
              { nome: "titulo", rotulo: "Tarefa (ex.: fazer simulado)", obrigatorio: true },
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

type TopicoComNivel = Topico & { nivel: number; subtopicos: Topico[] };

/** Coloca cada subtópico logo abaixo do seu tópico. */
function emArvore(topicos: TopicoComNivel[]): TopicoComNivel[] {
  const descer = (pai: string | null, nivel: number): TopicoComNivel[] =>
    topicos
      .filter((t) => t.topico_pai === pai)
      .flatMap((t) => [
        { ...t, nivel, subtopicos: topicos.filter((s) => s.topico_pai === t.id) },
        ...descer(t.id, nivel + 1),
      ]);
  return descer(null, 0);
}

function Topicos({ curso }: { curso: string }) {
  const { enviar, enviando } = useEnviar();
  return (
    <ItensDoCurso<TopicoComNivel>
      curso={curso}
      rota="topicos"
      anexos={{ dono: "topico", vazio: "Resumos, exercícios ou fotos do caderno." }}
    titulo="Tópicos"
    icone={ListTree}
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
          <Titulo abrir={abrir} texto={t.nome} detalhe={t.peso ? [`peso ${numero(t.peso)}%`] : undefined} />
          {t.subtopicos.length > 0 ? (
            // O progresso conta só os subtópicos, então a situação fica neles.
            <span className="lado passa">
              {t.subtopicos.filter((s) => s.situacao === "dominado").length} de {t.subtopicos.length}
            </span>
          ) : (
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
          )}
        </>
      )}
    />
  );
}

const Materiais = ({ curso }: { curso: string }) => (
  <ItensDoCurso<Material>
    curso={curso}
    rota="materiais"
    anexos={{ dono: "material", vazio: "O livro ou a apostila em PDF, por exemplo." }}
    titulo="Materiais"
    icone={BookOpen}
    novo="Novo material"
    vazio="Nenhum livro, videoaula, apostila ou site."
    inicial={() => ({ titulo: "", tipo: "livro", situacao: "a_ver", autor: "", link: "" })}
    campos={() => camposMaterial}
    linha={(m, abrir) => (
      <>
        <Titulo
          abrir={abrir}
          texto={m.titulo}
          detalhe={[TIPOS_MATERIAL[m.tipo], m.autor, SITUACOES_MATERIAL[m.situacao].toLowerCase()]}
        />
        {m.link && (
          <a className="botao discreto" href={m.link} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden="true" />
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
    titulo="Sessões de estudo"
    icone={Clock}
    novo="Nova sessão"
    vazio="Nenhuma sessão de estudo registrada."
    inicial={() => novaSessao(curso)}
    campos={() => camposSessao(curso)}
    linha={(s, abrir) => (
      <>
        <Titulo abrir={abrir} texto={duracao(s.duracao_min)} detalhe={[s.observacao]} />
        <span className="lado passa">{dataHora(s.data_hora)}</span>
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
      anexos={{ dono: "certificado", vazio: "O diploma ou o certificado em PDF ou foto." }}
    titulo="Certificados"
    icone={Award}
      novo="Novo certificado"
      vazio="Guarde aqui o diploma ou a certificação quando sair."
      inicial={novoCertificado}
      campos={() => camposCertificado}
      linha={(c, abrir) => (
        <>
          <Titulo
            abrir={abrir}
            texto={`Emitido em ${dataCurta(c.data_emissao)}`}
            detalhe={[c.validade && `válido até ${dataCurta(c.validade)}`, c.codigo]}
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
