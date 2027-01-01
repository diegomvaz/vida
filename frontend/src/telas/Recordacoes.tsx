import { useQuery } from "@tanstack/react-query";
import { BookHeart, Map as IconeMapa, MapPin, Pencil, Plus } from "lucide-react";
import { lazy, type ReactNode, Suspense, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { Anexos, capaDe } from "../componentes/Anexos";
import { Carregando, Folha } from "../componentes/base";
import { FiltrosRecordacoes, useFiltrosRecordacoes } from "../componentes/FiltrosRecordacoes";
import { FormRegistro } from "../componentes/FormRegistro";
import {
  GaleriaRecordacoes,
  ListaRecordacoes,
  PainelCapa,
  SeloClassificacao,
  useAjustarCapa,
} from "../componentes/ListaRecordacoes";
import { PainelLinks } from "../componentes/Links";
import { useNomes } from "../componentes/nomes";
import { ReagirRecordacao } from "../componentes/Reacoes";
import {
  Avatar,
  Azulejo,
  Cabecalho,
  Fatos,
  Painel,
  Segmentado,
  Selo,
  Vazio,
} from "../componentes/ui";
import { dinheiro, MESES, plural, rotaDoDia } from "../formato";
import {
  camposRecordacao,
  novaRecordacao,
  periodoDe,
  prepararRecordacao,
} from "../modulos/recordacoes";
import {
  anexosDo,
  detalhesDoTipo,
  iconeDoTipo,
  nomeTipo,
  rotaFiltrada,
  ehSimples,
  soMidia,
  TIPOS,
  valoresDe,
} from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";

const Mapa = lazy(() => import("../componentes/Mapa"));

const VISTAS = { galeria: "Galeria", lista: "Lista" };
type Vista = keyof typeof VISTAS;
const CHAVE_VISTA = "vida.recordacoes";
function lerVista(): Vista {
  try {
    return localStorage.getItem(CHAVE_VISTA) === "lista" ? "lista" : "galeria";
  } catch {
    return "galeria";
  }
}
function guardarVista(vista: Vista) {
  try {
    localStorage.setItem(CHAVE_VISTA, vista);
  } catch {
    // Sem armazenamento, a escolha vale até recarregar.
  }
}

/** Na ordem recebida, da mais nova para a mais antiga; o que só tem o ano fica no fim. */
function porMes(recordacoes: Recordacao[]) {
  const meses = new Map<string, Recordacao[]>();
  const semMes: Recordacao[] = [];
  for (const r of recordacoes) {
    if (r.inicio_precisao === "ano") {
      semMes.push(r);
      continue;
    }
    const mes = MESES[Number(r.inicio.slice(5, 7)) - 1];
    meses.set(mes, [...(meses.get(mes) ?? []), r]);
  }
  if (semMes.length) meses.set("sem mês definido", semMes);
  return [...meses];
}

export function Recordacoes() {
  const [criando, setCriando] = useState(false);
  const [vista, setVista] = useState(lerVista);
  const mudarVista = (nova: Vista) => {
    guardarVista(nova);
    setVista(nova);
  };
  const consulta = useQuery<Recordacao[]>({ queryKey: ["recordacoes"] });
  const todas = consulta.data ?? [];
  const filtro = useFiltrosRecordacoes(todas);
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const { visiveis } = filtro;
  const ano = (r: Recordacao) => r.inicio.slice(0, 4);

  return (
    <>
      <Cabecalho
        titulo="Recordações"
        sub={todas.length > 0 && plural(todas.length, "momento guardado", "momentos guardados")}
      >
        <Link to="/mapa" className="botao">
          <IconeMapa aria-hidden="true" />
          Mapa
        </Link>
        <button className="principal" onClick={() => setCriando(true)}>
          <Plus aria-hidden="true" />
          Nova recordação
        </button>
      </Cabecalho>
      {todas.length === 0 ? (
        <Vazio icone={BookHeart} titulo="Guarde o primeiro momento">
          <p>Shows, viagens, encontros. Vale também o que é antigo, mesmo sem lembrar o dia.</p>
        </Vazio>
      ) : (
        <FiltrosRecordacoes todas={todas} filtro={filtro}>
          <Segmentado rotulo="Mostrar como" opcoes={VISTAS} valor={vista} aoMudar={mudarVista} />
        </FiltrosRecordacoes>
      )}
      {todas.length > 0 && visiveis.length === 0 && (
        <Vazio icone={BookHeart} titulo="Nada com esses filtros" />
      )}
      {[...new Set(visiveis.map(ano))].map((a) => (
        <section key={a} className="ano">
          <h2>{a}</h2>
          <div className="meses">
            {porMes(visiveis.filter((r) => ano(r) === a)).map(([mes, doMes]) => (
              <section key={mes}>
                <h3>
                  {/* No celular, esta linha fica presa no alto e precisa dizer também o ano. */}
                  <b aria-hidden="true">{a}</b>
                  <span className="maiuscula">{mes}</span> <span>{doMes.length}</span>
                </h3>
                {vista === "galeria" ? (
                  <GaleriaRecordacoes recordacoes={doMes} grupos={filtro.tipos} />
                ) : (
                  <Painel>
                    <ListaRecordacoes recordacoes={doMes} grupos={filtro.tipos} />
                  </Painel>
                )}
              </section>
            ))}
          </div>
        </section>
      ))}
      {criando && (
        <Folha titulo="Nova recordação" aoFechar={() => setCriando(false)}>
          <FormRegistro
            rota="recordacoes"
            campos={camposRecordacao()}
            // Dentro de um grupo, a nova recordação já nasce nele.
            inicial={{ ...novaRecordacao(), ...(filtro.tipos.length === 1 && { tipo: filtro.tipos[0] }) }}
            preparar={prepararRecordacao}
            aoSalvar={() => setCriando(false)}
          />
        </Folha>
      )}
    </>
  );
}

/** Cada valor leva às outras recordações do grupo que também o têm. */
function Detalhe({ r, campo }: { r: Recordacao; campo: string }) {
  const valores = valoresDe(r.detalhes[campo]);
  if (campo === "valor") return <>{dinheiro(valores[0])}</>;
  return (
    <span className="linha">
      {valores.map((valor) => (
        <Link key={valor} to={rotaFiltrada(r.tipo, campo, valor)} className="botao ficha">
          {valor}
        </Link>
      ))}
    </span>
  );
}

/** A data de um dia só leva à visão dele; períodos, meses e anos ficam como texto. */
function Quando({ r }: { r: Recordacao }) {
  const diaUnico = r.inicio_precisao === "dia" && !r.fim && r.tipo !== "moradia";
  return diaUnico ? <Link to={rotaDoDia(r.inicio)}>{periodoDe(r)}</Link> : <>{periodoDe(r)}</>;
}

export function PaginaRecordacao() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [folha, setFolha] = useState<"editar" | "parte" | null>(null);
  const { pessoas, locais } = useNomes();
  const ajustarCapa = useAjustarCapa(id);
  const consulta = useQuery<Recordacao>({ queryKey: ["recordacoes", id] });
  const partes = useQuery<Recordacao[]>({ queryKey: [`recordacoes?parte_de=${id}`] }).data ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const r = consulta.data;
  const fechar = () => setFolha(null);
  const comQuem = pessoas.filter((p) => r.pessoas.includes(p.id));
  const onde = locais.filter((l) => r.locais.includes(l.id));

  return (
    <>
      <Cabecalho
        titulo={r.titulo}
        sub={<Quando r={r} />}
        voltar={
          r.parte_de
            ? [`/recordacoes/${r.parte_de}`, r.parte_de_titulo ?? "Voltar"]
            : ["/recordacoes", "Recordações"]
        }
        icone={<Azulejo modulo="recordacoes" icone={iconeDoTipo(r.tipo)} grande />}
      >
        <button onClick={() => setFolha("editar")}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
      </Cabecalho>
      <ReagirRecordacao key={r.id} r={r} />
      <div className="colunas">
        <div className="pilha">
          <Anexos
            dono={{ tipo: "recordacao", id: r.id }}
            arquivos={r.arquivos}
            papel="arquivo"
            titulo={anexosDo(r.tipo)}
            vazio="Guarde fotos, vídeos, áudios, ingressos ou qualquer documento desta lembrança."
            galeria
            semPdf={soMidia(r.tipo)}
            capa={{ atual: capaDe(r)?.id, escolher: (a) => ajustarCapa({ capa: a.id }) }}
          />
          <PainelLinks links={r.links} />
          {(r.relato || !soMidia(r.tipo)) && (
            <Painel titulo={TIPOS[r.tipo]?.relato ?? "Como foi"}>
              <div className="recheio markdown">
                {r.relato ? <Markdown>{r.relato}</Markdown> : <p>Sem relato ainda.</p>}
              </div>
            </Painel>
          )}
          {r.resumo && (
            <Painel titulo="Sobre a obra">
              <div className="recheio">
                <p className="apoio">{r.resumo}</p>
                {r.fonte && (
                  <small>
                    Texto da{" "}
                    <a href={r.fonte} target="_blank" rel="noreferrer">
                      Wikipédia
                    </a>
                    , licença CC BY-SA.
                  </small>
                )}
              </div>
            </Painel>
          )}
          {(partes.length > 0 || !ehSimples(r.tipo)) && (
            <Painel
              titulo="O que fez parte"
              total={partes.length}
              acao={
                <button className="discreto" onClick={() => setFolha("parte")}>
                  <Plus aria-hidden="true" />
                  Adicionar
                </button>
              }
            >
              {partes.length > 0 ? (
                <ListaRecordacoes recordacoes={[...partes].reverse()} />
              ) : (
                <div className="recheio apoio">
                  Passeios, shows e encontros que aconteceram dentro deste momento.
                </div>
              )}
            </Painel>
          )}
        </div>
        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  ["Grupo", <Selo>{nomeTipo(r.tipo)}</Selo>],
                  ["Classificação", r.classificacao && <SeloClassificacao r={r} />],
                  ...Object.entries(detalhesDoTipo(r.tipo))
                    .filter(([campo]) => valoresDe(r.detalhes[campo]).length > 0)
                    .map(
                    ([campo, rotulo]): [string, ReactNode] => [rotulo, <Detalhe r={r} campo={campo} />],
                  ),
                ]}
              />
            </div>
          </Painel>
          {comQuem.length > 0 && (
            <Painel titulo="Com quem">
              <ul className="itens">
                {comQuem.map((p) => (
                  <li key={p.id}>
                    <Avatar nome={p.nome} pessoa={p.id} />
                    <Link to={`/pessoas/${p.id}`} className="corpo">
                      {p.nome}
                    </Link>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
          {onde.length > 0 && (
            <Painel titulo="Onde">
              <ul className="itens">
                {onde.map((l) => (
                  <li key={l.id}>
                    <Azulejo modulo="pessoas" icone={MapPin} />
                    <Link to={`/locais/${l.id}`} className="corpo">
                      {l.nome}
                      {l.cidade && l.cidade !== l.nome && <small>{l.cidade}</small>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
          <PainelCapa r={r} />
        </div>
      </div>
      {folha === "editar" && (
        <Folha titulo="Editar recordação" aoFechar={fechar}>
          <FormRegistro
            rota="recordacoes"
            id={r.id}
            campos={camposRecordacao(r.id)}
            inicial={r}
            preparar={prepararRecordacao}
            aoSalvar={fechar}
            aoExcluir={() => navegar("/recordacoes", { replace: true })}
          />
        </Folha>
      )}
      {folha === "parte" && (
        <Folha titulo={`Parte de ${r.titulo}`} aoFechar={fechar}>
          <FormRegistro
            rota="recordacoes"
            campos={camposRecordacao()}
            inicial={{ ...novaRecordacao(r.id), inicio: r.inicio, inicio_precisao: r.inicio_precisao }}
            preparar={prepararRecordacao}
            aoSalvar={fechar}
          />
        </Folha>
      )}
    </>
  );
}

export function PaginaMapa() {
  const navegar = useNavigate();
  const { locais } = useNomes();
  const recordacoes = useQuery<Recordacao[]>({ queryKey: ["recordacoes"] });
  if (!recordacoes.data) return <Carregando consulta={recordacoes} />;
  const visitas = (id: string) => recordacoes.data.filter((r) => r.locais.includes(id)).length;
  const lista = locais.filter((l) => visitas(l.id) > 0);
  return (
    <>
      <Cabecalho titulo="Mapa" sub="Os lugares das suas recordações." />
      <div className="colunas">
        <Suspense fallback={<div className="mapa alto" />}>
          <Mapa
            alto
            pontos={lista
              .filter((l) => l.latitude)
              .map((l) => ({ id: l.id, nome: l.nome, lat: +l.latitude!, lon: +l.longitude! }))}
            aoAbrir={(id) => navegar(`/locais/${id}`)}
          />
        </Suspense>
        <Painel titulo="Lugares visitados" total={lista.length}>
          {lista.length ? (
            <ul className="itens">
              {lista.map((l) => (
                <li key={l.id}>
                  <Azulejo modulo="recordacoes" icone={MapPin} />
                  <Link to={`/locais/${l.id}`} className="corpo">
                    {l.nome}
                    <small>{plural(visitas(l.id), "visita", "visitas")}</small>
                  </Link>
                  {!l.latitude && <Selo>fora do mapa</Selo>}
                </li>
              ))}
            </ul>
          ) : (
            <Vazio icone={MapPin} titulo="Nenhum lugar ainda">
              <p>Escolha um local ao guardar uma recordação.</p>
            </Vazio>
          )}
        </Painel>
      </div>
    </>
  );
}
