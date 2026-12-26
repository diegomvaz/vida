import { useEffect, useRef } from "react";
import { NavLink, useLocation, useSearchParams } from "react-router";

/** Abas guardadas no endereço, para voltar ao mesmo ponto. */
export function useAba<T extends string>(abas: Record<T, string>) {
  const [params, setParams] = useSearchParams();
  const pedida = params.get("aba") as T;
  const nomes = Object.keys(abas) as T[];
  const aba = nomes.includes(pedida) ? pedida : nomes[0];
  const barra = (
    <div className="abas" role="group" aria-label="Seções">
      {nomes.map((a) => (
        <button
          key={a}
          aria-pressed={a === aba}
          onClick={() => setParams({ aba: a }, { replace: true })}
        >
          {abas[a]}
        </button>
      ))}
    </div>
  );
  return [aba, barra] as const;
}

export function AbasSaude() {
  const { pathname } = useLocation();
  const barra = useRef<HTMLElement>(null);
  useEffect(() => {
    // No celular as abas não cabem todas; a atual precisa ficar à vista.
    const ativa = barra.current!.querySelector<HTMLElement>(".active");
    if (ativa) barra.current!.scrollLeft = ativa.offsetLeft - barra.current!.offsetLeft;
  }, [pathname]);
  return (
  <nav ref={barra} className="abas" aria-label="Saúde">
    <NavLink to="/saude/atividades">Atividades físicas</NavLink>
    <NavLink to="/saude/alimentacao">Alimentação e peso</NavLink>
    <NavLink
      to="/saude/medico"
      className={({ isActive }) => (isActive || ["/saude/exames", "/saude/resultados"].includes(pathname) ? "active" : "")}
    >
      Acompanhamento Médico
    </NavLink>
  </nav>
);
}
