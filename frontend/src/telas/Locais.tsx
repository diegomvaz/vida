import { useQuery } from "@tanstack/react-query";
import { Map as IconeMapa, MapPin, Pencil, Plus, Search } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { Carregando, Folha } from "../componentes/base";
import { FormRegistro } from "../componentes/FormRegistro";
import { Azulejo, Cabecalho, type Fato, Fatos, Painel, Partes, Segmentado, Selo, Vazio } from "../componentes/ui";
import { useVividoCom, VividoCom } from "../componentes/VividoCom";
import { dataAproximada, plural, semAcento } from "../formato";
import { camposLocal, novoLocal } from "../modulos/cadastros";
import type { Local } from "../tipos";

const Mapa = lazy(() => import("../componentes/Mapa"));
const onde = (l: Local) => [l.bairro, l.cidade, l.pais].filter(Boolean).join(", ");

const VISOES = { cidade: "Cidade", bairro: "Bairro", categoria: "Tipo" };
type Campo = keyof typeof VISOES;
const TODOS: Record<Campo, string> = {
  cidade: "Todas as cidades",
  bairro: "Todos os bairros",
  categoria: "Todos os tipos",
};
const SEM: Record<Campo, string> = {
  cidade: "Sem cidade",
  bairro: "Sem bairro",
  categoria: "Sem tipo",
};

/** O mesmo nome de bairro em cidades diferentes são bairros diferentes. */
const nomeDoGrupo = (l: Local, por: Campo) =>
  l[por].trim() && por === "bairro" && l.cidade.trim() ? `${l.bairro}, ${l.cidade}` : l[por];
/** “são paulo” e “Sao Paulo” caem no mesmo grupo. */
const chave = (texto: string) => semAcento(texto.trim());

/** Entre grafias do mesmo nome, fica a que tem mais acentos. */
const melhorGrafia = (a: string, b: string) =>
  b.normalize("NFD").length > a.normalize("NFD").length ? b : a;

function agrupar(locais: Local[], por: Campo) {
  const grupos = new Map<string, { nome: string; locais: Local[] }>();
  for (const l of locais) {
    const nome = nomeDoGrupo(l, por).trim();
    const grupo = grupos.get(chave(nome)) ?? { nome: nome || SEM[por], locais: [] };
    if (nome) grupo.nome = melhorGrafia(grupo.nome, nome);
    grupo.locais.push(l);
    grupos.set(chave(nome), grupo);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b))
    .map(([, grupo]) => grupo);
}

export function ListaLocais() {
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filtro, setFiltro] = useState("");
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Local[]>({ queryKey: ["locais"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const locais = consulta.data;
  const pedida = params.get("por") as Campo;
  const por = pedida in VISOES ? pedida : "cidade";
  const campos = Object.keys(VISOES) as Campo[];
  const escolhido = (campo: Campo) => params.get(campo) ?? "";
  const passa = (l: Local, exceto?: Campo) =>
    campos.every((c) => c === exceto || !escolhido(c) || chave(l[c]) === escolhido(c));
  const visiveis = locais.filter(
    (l) => passa(l) && semAcento(`${l.nome} ${l.categoria} ${onde(l)}`).includes(semAcento(filtro)),
  );
  const filtrando = filtro !== "" || campos.some(escolhido);

  function mudar(nome: string, valor: string) {
    setParams(
      (p) => {
        if (valor) p.set(nome, valor);
        else p.delete(nome);
        // Um bairro só faz sentido dentro da cidade em que foi escolhido.
        if (nome === "cidade") p.delete("bairro");
        return p;
      },
      { replace: true },
    );
  }

  return (
    <>
      <Cabecalho titulo="Locais" sub={plural(locais.length, "local", "locais")}>
        <Link to="/mapa" className="botao">
          <IconeMapa aria-hidden="true" />
          Mapa
        </Link>
        <button className="principal" onClick={() => setCriando(true)}>
          <Plus aria-hidden="true" />
          Novo local
        </button>
      </Cabecalho>
      <div className="ferramentas">
        <span className="com-lupa">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Filtrar locais"
            placeholder="Nome, tipo, bairro ou cidade"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          />
        </span>
        {campos.map((campo) => {
          // Cada lista mostra só o que existe com os outros filtros já escolhidos.
          const opcoes = new Map<string, string>();
          for (const l of locais) {
            const nome = l[campo].trim();
            if (nome && passa(l, campo))
              opcoes.set(chave(nome), melhorGrafia(opcoes.get(chave(nome)) ?? nome, nome));
          }
          return (
            <select
              key={campo}
              aria-label={VISOES[campo]}
              value={escolhido(campo)}
              onChange={(e) => mudar(campo, e.target.value)}
            >
              <option value="">{TODOS[campo]}</option>
              {[...opcoes]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([valor, nome]) => (
                  <option key={valor} value={valor}>
                    {nome}
                  </option>
                ))}
            </select>
          );
        })}
        {filtrando && (
          <button
            className="discreto"
            onClick={() => {
              setFiltro("");
              setParams({ por }, { replace: true });
            }}
          >
            Limpar filtros
          </button>
        )}
      </div>
      <div className="linha">
        <small>Agrupar por</small>
        <Segmentado rotulo="Agrupar por" opcoes={VISOES} valor={por} aoMudar={(v) => mudar("por", v)} />
      </div>
      {agrupar(visiveis, por).map((g) => (
        <Painel key={g.nome} titulo={g.nome} total={g.locais.length}>
          <ul className="itens">
            {g.locais.map((l) => (
              <li key={l.id}>
                <Azulejo modulo="pessoas" icone={MapPin} />
                <Link to={`/locais/${l.id}`} className="corpo">
                  {l.nome}
                  <Partes
                    itens={[
                      por !== "bairro" && l.bairro,
                      // O título do grupo por bairro também já traz a cidade.
                      (por === "categoria" || (por === "bairro" && !l.bairro)) && l.cidade,
                      l.pais,
                    ]}
                  />
                </Link>
                {l.categoria && (
                  <span className="passa">
                    <Selo>{l.categoria}</Selo>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Painel>
      ))}
      {visiveis.length === 0 && (
        <Vazio icone={MapPin} titulo="Nenhum local por aqui">
          <p>
            {filtrando
              ? "Tente outro filtro."
              : "Museus, restaurantes, clínicas e cidades. Só o nome é obrigatório."}
          </p>
        </Vazio>
      )}
      {criando && (
        <Folha titulo="Novo local" aoFechar={() => setCriando(false)}>
          <FormRegistro<Local>
            rota="locais"
            campos={camposLocal(locais)}
            inicial={novoLocal()}
            aoSalvar={(l) => navegar(`/locais/${l.id}`)}
          />
        </Folha>
      )}
    </>
  );
}

export function PaginaLocal() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [editando, setEditando] = useState(false);
  const consulta = useQuery<Local>({ queryKey: ["locais", id] });
  const todos = useQuery<Local[]>({ queryKey: ["locais"] }).data ?? [];
  const ultima = useVividoCom(`local=${id}`).data?.[0];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const l = consulta.data;
  return (
    <>
      <Cabecalho
        titulo={l.nome}
        sub={[l.categoria, onde(l)].filter(Boolean).join(", ")}
        voltar={["/locais", "Locais"]}
        icone={<Azulejo modulo="pessoas" icone={MapPin} grande />}
      >
        <button onClick={() => setEditando(true)}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
      </Cabecalho>
      <div className="colunas">
        <VividoCom filtro={`local=${l.id}`} titulo="Visitas" vazio="Nenhuma visita guardada" />
        <div className="pilha">
          {l.latitude && l.longitude && (
            <Suspense fallback={<div className="mapa" />}>
              <Mapa pontos={[{ id: l.id, nome: l.nome, lat: +l.latitude, lon: +l.longitude }]} />
            </Suspense>
          )}
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  [
                    "Última visita",
                    ultima ? dataAproximada(ultima.inicio, ultima.inicio_precisao) : "nenhuma",
                  ],
                  ["Tipo", l.categoria],
                  ["Endereço", l.endereco],
                  ["Bairro", l.bairro],
                  ["Cidade", l.cidade],
                  ["Cozinha", l.cozinha],
                  ["Horário", l.horario],
                  ["Telefone", l.telefone && <a href={`tel:${l.telefone.split(",")[0].replace(/[^\d+]/g, "")}`}>{l.telefone}</a>],
                  ...(
                    [
                      ["Site", l.site],
                      ["Cardápio", l.cardapio],
                      ["Instagram", l.instagram],
                    ] as const
                  ).map(([nome, url]): Fato => [
                    nome,
                    url && (
                      <a href={url} target="_blank" rel="noreferrer">
                        {url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                      </a>
                    ),
                  ]),
                  ["No mapa", !l.latitude && "Edite e busque o endereço para marcar o ponto"],
                ]}
              />
            </div>
          </Painel>
          {l.observacoes && (
            <Painel titulo="Observações">
              <div className="recheio markdown">
                <Markdown>{l.observacoes}</Markdown>
              </div>
            </Painel>
          )}
        </div>
      </div>
      {editando && (
        <Folha titulo="Editar local" aoFechar={() => setEditando(false)}>
          <FormRegistro
            rota="locais"
            id={l.id}
            campos={camposLocal(todos)}
            inicial={l}
            aoSalvar={() => setEditando(false)}
            aoExcluir={() => navegar("/locais", { replace: true })}
          />
        </Folha>
      )}
    </>
  );
}
