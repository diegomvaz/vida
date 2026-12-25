import { Link } from "react-router";

import { dataAproximada } from "../formato";
import { nomeTipo } from "../modulos/recordacoes";
import type { Recordacao } from "../tipos";

export const Nota = ({ valor }: { valor: number | null }) =>
  valor ? <span aria-label={`Nota ${valor} de 5`}>{"★".repeat(valor)}</span> : null;

export function ListaRecordacoes(props: {
  recordacoes: Recordacao[];
  resumo?: (r: Recordacao) => string;
}) {
  return (
    <ul className="simples">
      {props.recordacoes.map((r) => (
        <li key={r.id}>
          <Link to={`/recordacoes/${r.id}`}>
            {r.titulo}
            <small className="bloco">
              {[nomeTipo(r.tipo), props.resumo?.(r)].filter(Boolean).join(", ")}
            </small>
          </Link>
          <small>
            {dataAproximada(r.inicio, r.inicio_precisao)}
            <span className="bloco">
              <Nota valor={r.nota} />
            </span>
          </small>
        </li>
      ))}
    </ul>
  );
}
