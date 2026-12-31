import { type FormEvent, useState } from "react";

import { isoEm, partesDaData, segundaDe } from "../formato";
import type { Tarefa } from "../tipos";
import { Campo, Folha } from "./base";

/** Os dias mais prováveis, sem repetir: na sexta, por exemplo, amanhã já é sábado. */
function sugestoes(): [nome: string, iso: string][] {
  const segunda = segundaDe(isoEm(0));
  const proximoSabado = isoEm(5, segunda) > isoEm(0) ? isoEm(5, segunda) : isoEm(12, segunda);
  const dias: [string, string][] = [
    ["Hoje", isoEm(0)],
    ["Amanhã", isoEm(1)],
    ["Sábado", proximoSabado],
    ["Segunda", isoEm(7, segunda)],
  ];
  return dias.filter(([, iso], i) => dias.findIndex(([, outro]) => outro === iso) === i);
}

/** Para qual dia vai a tarefa. */
export function MudarDia(props: {
  tarefa: Pick<Tarefa, "titulo" | "proximo_prazo" | "repeticao">;
  aoEscolher: (iso: string) => void;
  aoFechar: () => void;
}) {
  const { titulo, proximo_prazo, repeticao } = props.tarefa;
  const hoje = isoEm(0);
  const [outro, setOutro] = useState(proximo_prazo && proximo_prazo > hoje ? proximo_prazo : "");
  return (
    <Folha titulo="Mudar o dia" aoFechar={props.aoFechar}>
      <p className="apoio">
        <strong>{titulo}</strong>
        {repeticao !== "nenhuma" && <small className="em-bloco">Muda só esta vez; a repetição continua como está.</small>}
      </p>
      <div className="dias-provaveis">
        {sugestoes().map(([nome, iso]) => {
          const { dia, mes } = partesDaData(iso);
          return (
            <button key={iso} type="button" disabled={iso === proximo_prazo} onClick={() => props.aoEscolher(iso)}>
              {nome}
              <small>
                {dia} {mes}
              </small>
            </button>
          );
        })}
      </div>
      <form
        className="outro-dia"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          props.aoEscolher(outro);
        }}
      >
        <Campo rotulo="Outro dia">
          <input type="date" required min={hoje} value={outro} onChange={(e) => setOutro(e.target.value)} />
        </Campo>
        <button className="principal" disabled={!outro || outro === proximo_prazo}>
          Mudar
        </button>
      </form>
    </Folha>
  );
}
