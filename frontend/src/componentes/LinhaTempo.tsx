import { useEffect, useRef, useState } from "react";

import { dataCurta } from "../formato";

export type PontoLinha = {
  data: string;
  valor: number;
  minimo?: number | null;
  maximo?: number | null;
  /** Fora da faixa do laudo: o ponto aparece vazado. */
  fora?: boolean;
};

const MARGEM = { topo: 12, direita: 16, base: 26, esquerda: 48 };
const MUITOS = 30;
const CABEM_VALORES = 10;
const tempo = (p: PontoLinha) => new Date(`${p.data}T12:00:00`).getTime();

/** Um valor ao longo do tempo. Se houver mínimo e máximo, a coluna clara mostra a faixa. */
export function LinhaTempo(props: {
  pontos: PontoLinha[];
  rotulo: string;
  ativo: number;
  aoAtivar: (indice: number) => void;
  /** Gráfico alto, com o valor escrito em cada ponto. */
  grande?: boolean;
}) {
  const { pontos } = props;
  const ALTURA = props.grande ? 320 : 190;
  const comValores = props.grande && pontos.length <= CABEM_VALORES;
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);

  useEffect(() => {
    const observador = new ResizeObserver(([e]) => setLargura(e.contentRect.width));
    observador.observe(caixa.current!);
    return () => observador.disconnect();
  }, []);

  const valores = pontos.flatMap((p) => [p.valor, p.minimo ?? p.valor, p.maximo ?? p.valor]);
  const folga =
    (Math.max(...valores) - Math.min(...valores)) * (props.grande ? 0.15 : 0.1) || Math.abs(valores[0]) * 0.1 || 1;
  const menor = Math.min(...valores) - folga;
  const maior = Math.max(...valores) + folga;
  const [t0, t1] = [tempo(pontos[0]), tempo(pontos.at(-1)!)];
  const util = largura - MARGEM.esquerda - MARGEM.direita;
  const base = ALTURA - MARGEM.base;
  // As pontas recuam para a coluna da faixa não encostar no eixo.
  const x = (p: PontoLinha) =>
    MARGEM.esquerda + 14 + (util - 28) * (t1 === t0 ? 0.5 : (tempo(p) - t0) / (t1 - t0));
  const y = (v: number) => base - ((v - menor) / (maior - menor)) * (base - MARGEM.topo);
  const marcas = [0.1, 0.5, 0.9].map((f) => menor + (maior - menor) * f);
  const casas = Math.max(0, 1 - Math.floor(Math.log10(maior - menor)));

  function apontar(clientX: number) {
    const alvo = clientX - caixa.current!.getBoundingClientRect().left;
    let melhor = 0;
    pontos.forEach((q, i) => {
      if (Math.abs(x(q) - alvo) < Math.abs(x(pontos[melhor]) - alvo)) melhor = i;
    });
    props.aoAtivar(melhor);
  }

  return (
    <div
      ref={caixa}
      className="linha-tempo mod-saude"
      onPointerMove={(e) => apontar(e.clientX)}
      onPointerDown={(e) => apontar(e.clientX)}
    >
      {largura > 0 && (
        <svg width={largura} height={ALTURA} role="img" aria-label={props.rotulo}>
          {marcas.map((m) => (
            <g key={m}>
              <line className="grade-y" x1={MARGEM.esquerda} x2={largura - MARGEM.direita} y1={y(m)} y2={y(m)} />
              <text x={MARGEM.esquerda - 8} y={y(m) + 4} textAnchor="end">
                {m.toLocaleString("pt-BR", { maximumFractionDigits: casas })}
              </text>
            </g>
          ))}
          {pontos.map(
            (q, i) =>
              (q.minimo ?? q.maximo ?? null) !== null && (
                <rect
                  key={i}
                  className="faixa"
                  x={x(q) - 8}
                  width={16}
                  rx={4}
                  y={y(q.maximo ?? maior)}
                  height={Math.max(2, y(q.minimo ?? menor) - y(q.maximo ?? maior))}
                />
              ),
          )}
          <polyline points={pontos.map((q) => `${x(q)},${y(q.valor)}`).join(" ")} />
          {pontos.map(
            (q, i) =>
              (pontos.length <= MUITOS || i === props.ativo) && (
                <circle
                  key={i}
                  className={q.fora ? "fora" : undefined}
                  cx={x(q)}
                  cy={y(q.valor)}
                  r={i === props.ativo ? 6 : 4}
                />
              ),
          )}
          {comValores &&
            pontos.map((q, i) => (
              <text key={i} className="valor" x={x(q)} y={y(q.valor) - 13} textAnchor="middle">
                {q.valor.toLocaleString("pt-BR", { maximumFractionDigits: 6 })}
              </text>
            ))}
          <text x={x(pontos[0])} y={ALTURA - 6} textAnchor={t1 === t0 ? "middle" : "start"}>
            {dataCurta(pontos[0].data)}
          </text>
          {t1 !== t0 && (
            <text x={largura - MARGEM.direita} y={ALTURA - 6} textAnchor="end">
              {dataCurta(pontos.at(-1)!.data)}
            </text>
          )}
        </svg>
      )}
    </div>
  );
}
