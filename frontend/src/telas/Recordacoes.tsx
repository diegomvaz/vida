import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { Carregando, Folha } from "../componentes/base";
import { FormRegistro } from "../componentes/FormRegistro";
import { ListaRecordacoes, Nota } from "../componentes/ListaRecordacoes";
import { dataAproximada } from "../formato";
import {
  camposRecordacao,
  DETALHES,
  nomeTipo,
  novaRecordacao,
  prepararRecordacao,
} from "../modulos/recordacoes";
import type { Local, Pessoa, Recordacao } from "../tipos";
import { Fatos } from "./Medico";

const MapaLeaflet = lazy(() => import("../componentes/Mapa"));

function useNomes() {
  const pessoas = useQuery<Pessoa[]>({ queryKey: ["pessoas"] }).data ?? [];
  const locais = useQuery<Local[]>({ queryKey: ["locais"] }).data ?? [];
  const nomes = new Map([...pessoas, ...locais].map((i) => [i.id, i.nome]));
  return { pessoas, locais, nomes: (ids: string[]) => ids.map((i) => nomes.get(i)).filter(Boolean).join(", ") };
}

export function Recordacoes() {
  const [params, setParams] = useSearchParams();
  const { pessoas, locais, nomes } = useNomes();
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

  return (
    <>
      <header className="topo">
        <h1>Recordações</h1>
        <Link to="/mapa" className="botao">
          Mapa
        </Link>
      </header>
      {todas.length === 0 ? (
        <p className="vazio">
          Shows, viagens, encontros: toque em + para guardar o primeiro. Vale também o que é antigo,
          mesmo sem lembrar o dia.
        </p>
      ) : (
        <div className="filtros">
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
                <option value="">{rotulo}: todos</option>
                {opcoes.map(([valor, texto]) => (
                  <option key={valor} value={valor}>
                    {texto}
                  </option>
                ))}
              </select>
            ))}
        </div>
      )}
      {todas.length > 0 && visiveis.length === 0 && (
        <p className="vazio">Nada com esses filtros.</p>
      )}
      {[...new Set(visiveis.map(ano))].map((a) => (
        <section key={a}>
          <h2>{a}</h2>
          <ListaRecordacoes
            recordacoes={visiveis.filter((r) => ano(r) === a)}
            resumo={(r) => nomes([...r.locais, ...r.pessoas])}
          />
        </section>
      ))}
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
  const ligacoes = (ids: string[], itens: { id: string; nome: string }[], rota: string) => (
    <div className="linha">
      {itens
        .filter((i) => ids.includes(i.id))
        .map((i) => (
          <Link key={i.id} className="ficha" to={`/${rota}/${i.id}`}>
            {i.nome}
          </Link>
        ))}
    </div>
  );

  return (
    <>
      <header className="topo">
        <h1>{r.titulo}</h1>
        <button className="discreto" onClick={() => setFolha("editar")}>
          Editar
        </button>
      </header>
      {r.parte_de && (
        <p>
          Parte de <Link to={`/recordacoes/${r.parte_de}`}>{r.parte_de_titulo}</Link>
        </p>
      )}
      <Fatos
        itens={[
          ["Tipo", nomeTipo(r.tipo)],
          ["Quando", dataAproximada(r.inicio, r.inicio_precisao)],
          ["Até", r.fim && dataAproximada(r.fim, r.fim_precisao)],
          ...Object.entries(DETALHES[r.tipo] ?? {}).map(
            ([campo, rotulo]) => [rotulo, r.detalhes[campo]] as [string, string],
          ),
        ]}
      />
      {r.nota && (
        <p>
          <Nota valor={r.nota} />
        </p>
      )}
      {r.relato && (
        <section className="markdown">
          <Markdown>{r.relato}</Markdown>
        </section>
      )}
      {r.pessoas.length > 0 && (
        <section>
          <h2>Com quem</h2>
          {ligacoes(r.pessoas, pessoas, "pessoas")}
        </section>
      )}
      {r.locais.length > 0 && (
        <section>
          <h2>Onde</h2>
          {ligacoes(r.locais, locais, "locais")}
        </section>
      )}
      <section>
        <header className="topo">
          <h2>O que fez parte</h2>
          <button className="discreto" onClick={() => setFolha("parte")}>
            Adicionar
          </button>
        </header>
        {partes.length > 0 && <ListaRecordacoes recordacoes={[...partes].reverse()} />}
      </section>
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
  const recordacoes = useQuery<Recordacao[]>({ queryKey: ["recordacoes"] });
  const locais = useQuery<Local[]>({ queryKey: ["locais"] });
  if (!locais.data) return <Carregando consulta={locais} />;
  if (!recordacoes.data) return <Carregando consulta={recordacoes} />;
  const visitados = new Set(recordacoes.data.flatMap((r) => r.locais));
  const lista = locais.data.filter((l) => visitados.has(l.id));
  const semPonto = lista.filter((l) => !l.latitude);
  return (
    <>
      <h1>Mapa</h1>
      <Suspense fallback={<p className="vazio">Carregando o mapa…</p>}>
        <MapaLeaflet
          pontos={lista
            .filter((l) => l.latitude)
            .map((l) => ({ id: l.id, nome: l.nome, lat: +l.latitude!, lon: +l.longitude! }))}
          aoAbrir={(id) => navegar(`/locais/${id}`)}
        />
      </Suspense>
      {lista.length === 0 && (
        <p className="vazio">O mapa mostra os locais das suas recordações. Ainda não há nenhum.</p>
      )}
      {semPonto.length > 0 && (
        <section>
          <h2>Ainda sem ponto no mapa</h2>
          <ul className="simples">
            {semPonto.map((l) => (
              <li key={l.id}>
                <Link to={`/locais/${l.id}`}>{l.nome}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
