import { useSearchParams } from "react-router";

/** Abas guardadas no endereço, para voltar ao mesmo ponto. */
export function useAba<T extends string>(abas: Record<T, string>) {
  const [params, setParams] = useSearchParams();
  const pedida = params.get("aba") as T;
  const nomes = Object.keys(abas) as T[];
  const aba = nomes.includes(pedida) ? pedida : nomes[0];
  const barra = (
    <div className="linha" role="group" aria-label="Seções">
      {nomes.map((a) => (
        <button
          key={a}
          className="opcao"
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
