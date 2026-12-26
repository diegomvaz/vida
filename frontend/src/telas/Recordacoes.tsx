import { useQuery } from "@tanstack/react-query";
import { BookHeart, Map, MapPin, Pencil, Plus } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { Anexos } from "../componentes/Anexos";
import { Carregando, Folha } from "../componentes/base";
import { FormRegistro } from "../componentes/FormRegistro";
import { iconeDoTipo, ListaRecordacoes } from "../componentes/ListaRecordacoes";
import { useNomes } from "../componentes/nomes";
import {
  Avatar,
  Azulejo,
  Cabecalho,
  Fatos,
  Painel,
  Selo,
  Vazio,
} from "../componentes/ui";
import { dataAproximada, plural } from "../formato";
import {
  camposRecordacao,
  DETALHES,
  nomeTipo,
  novaRecordacao,
  prepararRecordacao,
} from "../modulos/recordacoes";
import type { Recordacao } from "../tipos";

const Mapa = lazy(() => import("../componentes/Mapa"));

export function Recordacoes() {
  const [params, setParams] = useSearchParams();
  const [criando, setCriando] = useState(false);
  const { pessoas, locais } = useNomes();
  const consulta = useQuery<Recordacao[]>({ queryKey: ["recordacoes"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const todas = consulta.data;
  const ano = (r: Recordacao) => r.inicio.slice(0, 4);
  const filtro = (nome: string) => params.get(nome) ?? "";
  const visiveis = todas.filter(
    (r) =>
      (!filtro("tipo") || r.tipo === filtro("tipo")) &&
      (!filtro("ano") || ano(r) === filtro("ano")) &&
      (!filtro("pessoa") || r.pessoas.includes(filtro("pessoa"))) &&
      (!filtro("local") || r.locais.includes(filtro("local"))),
  );
  const usados = (ids: string[], itens: { id: string; nome: string }[]) =>
    itens.filter((i) => ids.includes(i.id)).map((i) => [i.id, i.nome]);
  const filtros: [string, string, string[][]][] = [
    ["tipo", "Tipo", [...new Set(todas.map((r) => r.tipo))].map((t) => [t, nomeTipo(t)])],
    ["ano", "Ano", [...new Set(todas.map(ano))].map((a) => [a, a])],
    ["pessoa", "Pessoa", usados(todas.flatMap((r) => r.pessoas), pessoas)],
    ["local", "Local", usados(todas.flatMap((r) => r.locais), locais)],
  ];
  const filtrando = filtros.some(([nome]) => filtro(nome));

  return (
    <>
      <Cabecalho
        titulo="Recordações"
        sub={todas.length > 0 && plural(todas.length, "momento guardado", "momentos guardados")}
      >
        <Link to="/mapa" className="botao">
          <Map aria-hidden="true" />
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
        <div className="ferramentas">
          {filtros
            .filter(([, , opcoes]) => opcoes.length > 0)
            .map(([nome, rotulo, opcoes]) => (
              <select
                key={nome}
                aria-label={rotulo}
                value={filtro(nome)}
                onChange={(e) =>
                  setParams(
                    (p) => {
                      if (e.target.value) p.set(nome, e.target.value);
                      else p.delete(nome);
                      return p;
                    },
                    { replace: true },
                  )
                }
              >
                <option value="">{rotulo}</option>
                {opcoes.map(([valor, texto]) => (
                  <option key={valor} value={valor}>
                    {texto}
                  </option>
                ))}
              </select>
            ))}
          {filtrando && (
            <button className="discreto" onClick={() => setParams({}, { replace: true })}>
              Limpar filtros
            </button>
          )}
        </div>
      )}
      {todas.length > 0 && visiveis.length === 0 && (
        <Vazio icone={BookHeart} titulo="Nada com esses filtros" />
      )}
      {[...new Set(visiveis.map(ano))].map((a) => (
        <section key={a} className="ano">
          <h2>{a}</h2>
          <Painel>
            <ListaRecordacoes recordacoes={visiveis.filter((r) => ano(r) === a)} />
          </Painel>
        </section>
      ))}
      {criando && (
        <Folha titulo="Nova recordação" aoFechar={() => setCriando(false)}>
          <FormRegistro
            rota="recordacoes"
            campos={camposRecordacao()}
            inicial={novaRecordacao()}
            preparar={prepararRecordacao}
            aoSalvar={() => setCriando(false)}
          />
        </Folha>
      )}
    </>
  );
}

export function PaginaRecordacao() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [folha, setFolha] = useState<"editar" | "parte" | null>(null);
  const { pessoas, locais } = useNomes();
  const consulta = useQuery<Recordacao>({ queryKey: ["recordacoes", id] });
  const partes = useQuery<Recordacao[]>({ queryKey: [`recordacoes?parte_de=${id}`] }).data ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const r = consulta.data;
  const fechar = () => setFolha(null);
  const quando = [
    dataAproximada(r.inicio, r.inicio_precisao),
    r.fim && dataAproximada(r.fim, r.fim_precisao),
  ]
    .filter(Boolean)
    .join(" até ");
  const comQuem = pessoas.filter((p) => r.pessoas.includes(p.id));
  const onde = locais.filter((l) => r.locais.includes(l.id));

  return (
    <>
      <Cabecalho
        titulo={r.titulo}
        sub={quando}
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
      <div className="colunas">
        <div className="pilha">
          <Anexos
            dono={{ tipo: "recordacao", id: r.id }}
            arquivos={r.arquivos}
            papel="arquivo"
            titulo="Fotos e ingressos"
            vazio="Guarde as fotos, o ingresso ou o mapa da viagem."
            galeria
          />
          <Painel titulo="Como foi">
            <div className="recheio markdown">
              {r.relato ? <Markdown>{r.relato}</Markdown> : <p>Sem relato ainda.</p>}
            </div>
          </Painel>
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
        </div>
        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  ["Tipo", <Selo>{nomeTipo(r.tipo)}</Selo>],
                  ...Object.entries(DETALHES[r.tipo] ?? {}).map(
                    ([campo, rotulo]) => [rotulo, r.detalhes[campo]] as [string, string],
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
                    <Avatar nome={p.nome} />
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
