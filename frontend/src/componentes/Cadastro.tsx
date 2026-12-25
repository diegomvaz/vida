import { useMutation, useQuery } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { api, atualizarDados, consultas } from "../api";
import { semAcento } from "../formato";
import { BotaoExcluir, Campo, Carregando, Erro, Folha, useAviso } from "./base";

type Registro = { id: string; nome: string };

/** Lista com filtro e criação rápida, comum a Pessoas e Locais. */
export function ListaCadastro<T extends Registro>(props: {
  rota: string;
  titulo: string;
  novo: string;
  vazio: string;
  resumo: (r: T) => string;
}) {
  const navegar = useNavigate();
  const [filtro, setFiltro] = useState("");
  const [nome, setNome] = useState<string | null>(null);
  const consulta = useQuery<T[]>({ queryKey: [props.rota] });
  const criar = useMutation({
    mutationFn: () => api<T>(props.rota, "POST", { nome }),
    onSuccess: (r) => {
      atualizarDados();
      navegar(`/${props.rota}/${r.id}`);
    },
  });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const visiveis = consulta.data.filter((r) =>
    semAcento(`${r.nome} ${props.resumo(r)}`).includes(semAcento(filtro)),
  );

  return (
    <>
      <header className="topo">
        <h1>{props.titulo}</h1>
        <button onClick={() => setNome("")}>{props.novo}</button>
      </header>
      {consulta.data.length === 0 ? (
        <p className="vazio">{props.vazio}</p>
      ) : (
        <>
          <input
            type="search"
            aria-label="Filtrar"
            placeholder="Filtrar"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          />
          <ul className="simples">
            {visiveis.map((r) => (
              <li key={r.id}>
                <Link to={`/${props.rota}/${r.id}`}>{r.nome}</Link>
                <small>{props.resumo(r)}</small>
              </li>
            ))}
          </ul>
          {visiveis.length === 0 && <p className="vazio">Nada encontrado.</p>}
        </>
      )}
      {nome !== null && (
        <Folha titulo={props.novo} aoFechar={() => setNome(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!criar.isPending) criar.mutate();
            }}
          >
            <Campo rotulo="Nome">
              <input
                data-foco
                required
                maxLength={200}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
              />
            </Campo>
            <Erro>{criar.error?.message}</Erro>
            <button className="principal" disabled={criar.isPending}>
              Salvar
            </button>
          </form>
        </Folha>
      )}
    </>
  );
}

export type Editor<T> = { dados: T; mudar: (parte: Partial<T>) => void };

/** Página individual: o próprio formulário, com salvar e excluir. */
export function PaginaCadastro<T extends Registro>(props: {
  rota: string;
  antes?: (registro: T) => ReactNode;
  children: (editor: Editor<T>) => ReactNode;
}) {
  const { id } = useParams();
  const consulta = useQuery<T>({ queryKey: [props.rota, id] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  return <Formulario key={id} rota={props.rota} inicial={consulta.data} antes={props.antes} campos={props.children} />;
}

function Formulario<T extends Registro>(props: {
  rota: string;
  inicial: T;
  antes?: (registro: T) => ReactNode;
  campos: (editor: Editor<T>) => ReactNode;
}) {
  const navegar = useNavigate();
  const avisar = useAviso();
  const [dados, setDados] = useState(props.inicial);
  const rota = `${props.rota}/${dados.id}`;
  const salvar = useMutation({
    mutationFn: () => api<T>(rota, "PATCH", dados),
    onSuccess: (r) => {
      setDados(r);
      atualizarDados();
      avisar({ texto: `“${r.nome}” salvo em ${props.rota}.` });
    },
  });
  const excluir = useMutation({
    mutationFn: () => api(rota, "DELETE"),
    onSuccess: () => {
      navegar(`/${props.rota}`, { replace: true });
      consultas.removeQueries({ queryKey: [props.rota, dados.id] });
      atualizarDados();
    },
    onError: (e) => avisar({ texto: e.message }),
  });

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!salvar.isPending) salvar.mutate();
      }}
    >
      <h1>{props.inicial.nome}</h1>
      {props.antes?.(props.inicial)}
      {props.campos({ dados, mudar: (parte) => setDados((d) => ({ ...d, ...parte })) })}
      <Erro>{salvar.error?.message}</Erro>
      <div className="linha rodape">
        <button className="principal" disabled={salvar.isPending}>
          Salvar
        </button>
        <BotaoExcluir aoConfirmar={() => excluir.mutate()} />
      </div>
    </form>
  );
}
