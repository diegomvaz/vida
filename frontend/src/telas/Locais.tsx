import { useQuery } from "@tanstack/react-query";
import { Map, MapPin, Pencil, Plus, Search } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import Markdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router";

import { Carregando, Folha } from "../componentes/base";
import { FormRegistro } from "../componentes/FormRegistro";
import { Azulejo, Cabecalho, Fatos, Painel, Selo, Vazio } from "../componentes/ui";
import { useVividoCom, VividoCom } from "../componentes/VividoCom";
import { dataAproximada, plural, semAcento } from "../formato";
import { camposLocal, novoLocal } from "../modulos/cadastros";
import type { Local } from "../tipos";

const Mapa = lazy(() => import("../componentes/Mapa"));
const onde = (l: Local) => [l.cidade, l.pais].filter(Boolean).join(", ");

export function ListaLocais() {
  const navegar = useNavigate();
  const [filtro, setFiltro] = useState("");
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Local[]>({ queryKey: ["locais"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const visiveis = consulta.data.filter((l) =>
    semAcento(`${l.nome} ${l.categoria} ${onde(l)}`).includes(semAcento(filtro)),
  );
  return (
    <>
      <Cabecalho titulo="Locais" sub={plural(consulta.data.length, "local", "locais")}>
        <Link to="/mapa" className="botao">
          <Map aria-hidden="true" />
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
            placeholder="Nome, categoria ou cidade"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          />
        </span>
      </div>
      {visiveis.length ? (
        <Painel>
          <ul className="itens">
            {visiveis.map((l) => (
              <li key={l.id}>
                <Azulejo modulo="pessoas" icone={MapPin} />
                <Link to={`/locais/${l.id}`} className="corpo">
                  {l.nome}
                  {onde(l) && <small>{onde(l)}</small>}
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
      ) : (
        <Vazio icone={MapPin} titulo="Nenhum local por aqui">
          <p>Museus, restaurantes, clínicas e cidades. Só o nome é obrigatório.</p>
        </Vazio>
      )}
      {criando && (
        <Folha titulo="Novo local" aoFechar={() => setCriando(false)}>
          <FormRegistro<Local>
            rota="locais"
            campos={camposLocal}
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
                  ["Endereço", l.endereco],
                  ["No mapa", !l.latitude && "Edite para marcar o ponto"],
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
            campos={camposLocal}
            inicial={l}
            aoSalvar={() => setEditando(false)}
            aoExcluir={() => navegar("/locais", { replace: true })}
          />
        </Folha>
      )}
    </>
  );
}
