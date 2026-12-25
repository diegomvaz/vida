import { Link } from "react-router";

import { dataCurta, diasAte, prazo } from "../formato";
import type { Evento } from "../tipos";

const TIPOS: Record<string, string> = {
  consulta: "consulta",
  exame: "exame",
  prova: "prova",
  trabalho: "entrega",
  simulado: "simulado",
  prova_certificacao: "prova de certificação",
  tarefa: "tarefa",
  aniversario: "aniversário",
};

export function ListaEventos({ eventos }: { eventos: Evento[] }) {
  return (
    <ul className="simples">
      {eventos.map((e) => (
        <li key={`${e.tipo}${e.id}`}>
          <Link to={e.rota}>
            {e.titulo}
            <small className="bloco">{[TIPOS[e.tipo], e.detalhe].filter(Boolean).join(", ")}</small>
          </Link>
          <small>{[diasAte(e.data) < 0 ? dataCurta(e.data) : prazo(e.data), e.hora].filter(Boolean).join(", ")}</small>
        </li>
      ))}
    </ul>
  );
}
