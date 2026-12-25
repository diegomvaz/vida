import { NavLink, useSearchParams } from "react-router";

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

export const AbasSaude = () => (
  <nav className="abas" aria-label="Saúde">
    <NavLink to="/saude" end>
      Semana
    </NavLink>
    <NavLink to="/saude/consultas">Consultas</NavLink>
    <NavLink to="/saude/exames">Exames</NavLink>
    <NavLink to="/saude/resultados">Resultados</NavLink>
    <NavLink to="/saude/profissionais">Profissionais</NavLink>
  </nav>
);
