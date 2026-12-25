import { type CSSProperties, useState } from "react";

export type Barra = {
  chave: string;
  /** Embaixo da barra; vazio quando não há espaço para todos. */
  rotulo: string;
  titulo: string;
  valor: number | null;
  aoClicar?: () => void;
};

export function Barras(props: {
  itens: Barra[];
  formatar: (valor: number) => string;
  resumo: string;
}) {
  const [ativa, setAtiva] = useState<string | null>(null);
  const { itens, formatar } = props;
  const maior = Math.max(1, ...itens.map((i) => i.valor ?? 0));
  const comValores = itens.length <= 12;
  // Números longos sobre muitas barras se atropelam no celular; o toque mostra o valor.
  const apertadas = itens.length > 7 && maior >= 1000;
  const item = itens.find((i) => i.chave === ativa);
  return (
    <div>
      <p className="leitura">
        <small>{item ? item.titulo : props.resumo}</small>
        {item && <strong>{item.valor === null ? "sem registro" : formatar(item.valor)}</strong>}
      </p>
      <ul className={`barras mod-saude${apertadas ? " apertadas" : ""}`} style={{ "--n": itens.length } as CSSProperties}>
        {itens.map((i) => (
          <li key={i.chave}>
            <button
              type="button"
              aria-label={`${i.titulo}: ${i.valor === null ? "sem registro" : formatar(i.valor)}`}
              onPointerEnter={() => setAtiva(i.chave)}
              onPointerLeave={() => setAtiva(null)}
              onFocus={() => setAtiva(i.chave)}
              onBlur={() => setAtiva(null)}
              onClick={i.aoClicar}
            >
              <span>
                {i.valor !== null && i.valor > 0 && (
                  <>
                    {comValores && (
                      <em>{i.valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</em>
                    )}
                    <i style={{ height: `${(i.valor / maior) * 82}%` }} />
                  </>
                )}
              </span>
              <span>{i.rotulo}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
