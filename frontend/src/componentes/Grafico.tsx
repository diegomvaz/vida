import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { dataCurta, numero } from "../formato";
import type { Marcador, Ponto } from "../tipos";

const ALTURA = 190;
const MARGEM = { topo: 12, direita: 16, base: 26, esquerda: 48 };

export const textoFaixa = (minimo: number | null, maximo: number | null) =>
  minimo !== null && maximo !== null
    ? `${numero(minimo)} a ${numero(maximo)}`
    : minimo !== null
      ? `a partir de ${numero(minimo)}`
      : maximo !== null
        ? `até ${numero(maximo)}`
        : "";

const situacao = (dentro: boolean | null) =>
  dentro === null ? "" : dentro ? "dentro da faixa" : "fora da faixa";

const tempo = (p: Ponto) => new Date(`${p.data}T12:00:00`).getTime();

/** Uma linha por marcador e unidade; a barra clara é a faixa de cada laudo. */
export function Grafico({ dados }: { dados: Marcador }) {
  const { pontos, unidade } = dados;
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  const [ativo, setAtivo] = useState(pontos.length - 1);

  useEffect(() => {
    const observador = new ResizeObserver(([e]) => setLargura(e.contentRect.width));
    observador.observe(caixa.current!);
    return () => observador.disconnect();
  }, []);

  const valores = pontos.flatMap((p) => [p.valor, p.minimo ?? p.valor, p.maximo ?? p.valor]);
  const folga = (Math.max(...valores) - Math.min(...valores)) * 0.1 || Math.abs(valores[0]) * 0.1 || 1;
  const menor = Math.min(...valores) - folga;
  const maior = Math.max(...valores) + folga;
  const [t0, t1] = [tempo(pontos[0]), tempo(pontos.at(-1)!)];
  const util = largura - MARGEM.esquerda - MARGEM.direita;
  const base = ALTURA - MARGEM.base;
  // As pontas recuam para a barra da faixa não encostar no eixo.
  const x = (p: Ponto) =>
    MARGEM.esquerda + 14 + (util - 28) * (t1 === t0 ? 0.5 : (tempo(p) - t0) / (t1 - t0));
  const y = (v: number) => base - ((v - menor) / (maior - menor)) * (base - MARGEM.topo);
  const marcas = [0.1, 0.5, 0.9].map((f) => menor + (maior - menor) * f);
  const casas = Math.max(0, 1 - Math.floor(Math.log10(maior - menor)));
  const p = pontos[Math.min(ativo, pontos.length - 1)];

  function apontar(clientX: number) {
    const alvo = clientX - caixa.current!.getBoundingClientRect().left;
    let melhor = 0;
    pontos.forEach((q, i) => {
      if (Math.abs(x(q) - alvo) < Math.abs(x(pontos[melhor]) - alvo)) melhor = i;
    });
    setAtivo(melhor);
  }

  return (
    <figure className="cartao grafico mod-saude">
      <figcaption>
        <div>
          <h2>{dados.marcador}</h2>
          <small>
            {textoFaixa(p.minimo, p.maximo) && `faixa do laudo: ${textoFaixa(p.minimo, p.maximo)}`}
          </small>
        </div>
        <p>
          <strong className="num">
            {numero(p.valor)} {unidade}
          </strong>
          <br />
          <small>{[dataCurta(p.data), situacao(p.dentro)].filter(Boolean).join(", ")}</small>
        </p>
      </figcaption>
      <div
        ref={caixa}
        onPointerMove={(e) => apontar(e.clientX)}
        onPointerDown={(e) => apontar(e.clientX)}
      >
        {largura > 0 && (
          <svg
            width={largura}
            height={ALTURA}
            role="img"
            aria-label={`${dados.marcador} ao longo do tempo; os valores estão na tabela`}
          >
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
                (q.minimo !== null || q.maximo !== null) && (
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
            {pontos.map((q, i) => (
              <circle key={i} cx={x(q)} cy={y(q.valor)} r={q === p ? 6 : 4} />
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
      <details>
        <summary>Ver tabela</summary>
        <div className="rolagem">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Valor{unidade && ` (${unidade})`}</th>
                <th>Faixa do laudo</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {pontos.map((q, i) => (
                <tr key={i}>
                  <td>
                    <Link to={`/saude/exames/${q.exame}`}>{dataCurta(q.data)}</Link>
                  </td>
                  <td>{numero(q.valor)}</td>
                  <td>{textoFaixa(q.minimo, q.maximo)}</td>
                  <td>{q.dentro === null ? "" : q.dentro ? "dentro" : "fora"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
