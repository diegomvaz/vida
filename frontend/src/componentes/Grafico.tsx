import { useState } from "react";
import { Link } from "react-router";

import { dataCurta, numero } from "../formato";
import type { Marcador } from "../tipos";
import { LinhaTempo } from "./LinhaTempo";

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

/** Uma linha por marcador e unidade; a barra clara é a faixa de cada laudo. */
export function Grafico({ dados }: { dados: Marcador }) {
  const { pontos, unidade } = dados;
  const [ativo, setAtivo] = useState(pontos.length - 1);
  const indice = Math.min(ativo, pontos.length - 1);
  const p = pontos[indice];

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
      <LinhaTempo
        pontos={pontos.map((q) => ({ ...q, fora: q.dentro === false }))}
        rotulo={`${dados.marcador} ao longo do tempo; os valores estão na tabela`}
        ativo={indice}
        aoAtivar={setAtivo}
      />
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
