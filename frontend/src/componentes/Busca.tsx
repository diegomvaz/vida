import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import { api } from "../api";
import { NAVEGACAO } from "../navegacao";
import { Azulejo, Cabecalho, moduloDaRota } from "./ui";

type Item = { id: string; titulo: string; detalhe: string; rota: string };
type Grupo = { nome: string; total: number; itens: Item[] };

const ATALHOS: Grupo = {
  nome: "Ir para",
  total: 0,
  itens: NAVEGACAO.flatMap((g) => g.itens)
    .filter((i) => i.rota !== "/busca")
    .map((i) => ({ id: i.rota, titulo: i.nome, detalhe: "", rota: i.rota })),
};
const iconeDoAtalho = (rota: string) =>
  NAVEGACAO.flatMap((g) => g.itens).find((i) => i.rota === rota)?.icone;

function CaixaDeBusca({ aoEscolher }: { aoEscolher?: () => void }) {
  const navegar = useNavigate();
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  const [ativo, setAtivo] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const espera = window.setTimeout(() => {
      setTermo(texto.trim());
      setAtivo(0);
    }, 200);
    return () => window.clearTimeout(espera);
  }, [texto]);

  const valido = termo.length >= 2;
  const { data, error } = useQuery<Grupo[]>({
    queryKey: ["busca", termo],
    queryFn: () => api("busca", "POST", { q: termo }),
    enabled: valido,
  });
  const grupos = valido ? (data ?? []) : [ATALHOS];
  const itens = grupos.flatMap((g) => g.itens);

  function teclar(e: KeyboardEvent) {
    if (e.key === "Enter" && itens[ativo]) {
      e.preventDefault();
      navegar(itens[ativo].rota);
      aoEscolher?.();
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const novo = Math.max(0, Math.min(itens.length - 1, ativo + (e.key === "ArrowDown" ? 1 : -1)));
    setAtivo(novo);
    lista.current?.querySelectorAll("a")[novo]?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      <div className="caixa-busca">
        <Search aria-hidden="true" />
        <input
          type="search"
          autoFocus
          data-foco
          aria-label="Buscar em tudo"
          placeholder="Uma pessoa, um exame, um show…"
          maxLength={100}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={teclar}
        />
      </div>
      <div className="achados" ref={lista}>
        {grupos.map((g) => (
          <section key={g.nome}>
            <h3>{g.nome}</h3>
            {g.itens.map((i) => (
              <Link
                key={i.id}
                to={i.rota}
                className={itens[ativo] === i ? "ativo" : undefined}
                onClick={aoEscolher}
              >
                <Azulejo
                  modulo={moduloDaRota(i.rota)}
                  icone={iconeDoAtalho(valido ? `/${i.rota.split("/")[1]}` : i.rota)}
                />
                <span>{i.titulo}</span>
                <small>{i.detalhe}</small>
              </Link>
            ))}
            {g.total > g.itens.length && (
              <h3>Mais {g.total - g.itens.length}. Continue digitando para refinar.</h3>
            )}
          </section>
        ))}
        {valido && error && <p className="vazio">{error.message}</p>}
        {valido && data?.length === 0 && <p className="vazio">Nada encontrado para “{termo}”.</p>}
      </div>
    </>
  );
}

export function Paleta({ aoFechar }: { aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="paleta"
      aria-label="Busca"
      onClose={aoFechar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <CaixaDeBusca aoEscolher={aoFechar} />
    </dialog>
  );
}

export const PaginaBusca = () => (
  <>
    <Cabecalho titulo="Busca" />
    <div className="busca-pagina">
      <CaixaDeBusca />
    </div>
  </>
);
