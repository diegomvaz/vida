import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { api } from "../api";
import { Carregando } from "../componentes/base";

type Grupo = {
  nome: string;
  total: number;
  itens: { id: string; titulo: string; detalhe: string; rota: string }[];
};

export function Busca() {
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  useEffect(() => {
    const espera = window.setTimeout(() => setTermo(texto.trim()), 300);
    return () => window.clearTimeout(espera);
  }, [texto]);
  const valido = termo.length >= 2;
  const consulta = useQuery<Grupo[]>({
    queryKey: ["busca", termo],
    queryFn: () => api("busca", "POST", { q: termo }),
    enabled: valido,
  });

  return (
    <>
      <h1>Busca</h1>
      <input
        type="search"
        autoFocus
        aria-label="Buscar em tudo"
        placeholder="Uma pessoa, um exame, um show…"
        maxLength={100}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      {valido && !consulta.data && <Carregando consulta={consulta} />}
      {valido && consulta.data?.length === 0 && <p className="vazio">Nada encontrado.</p>}
      {valido &&
        consulta.data?.map((g) => (
          <section key={g.nome}>
            <h2>{g.nome}</h2>
            <ul className="simples">
              {g.itens.map((i) => (
                <li key={i.id}>
                  <Link to={i.rota}>{i.titulo}</Link>
                  <small>{i.detalhe}</small>
                </li>
              ))}
            </ul>
            {g.total > g.itens.length && (
              <small>Mostrando {g.itens.length} de {g.total}. Digite mais para refinar.</small>
            )}
          </section>
        ))}
    </>
  );
}
