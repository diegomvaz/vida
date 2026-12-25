import { Cake, ClipboardList, FlaskConical, type LucideIcon, Stethoscope } from "lucide-react";
import { Link } from "react-router";

import { diasAte, prazo } from "../formato";
import type { Evento } from "../tipos";
import { DataBloco, ICONES, type Modulo, moduloDaRota, Partes } from "./ui";

const TIPOS: Record<string, [string, LucideIcon]> = {
  consulta: ["Consulta", Stethoscope],
  exame: ["Exame", FlaskConical],
  prova: ["Prova", ICONES.estudos],
  trabalho: ["Entrega", ClipboardList],
  simulado: ["Simulado", ICONES.estudos],
  prova_certificacao: ["Prova de certificação", ICONES.estudos],
  tarefa: ["Tarefa", ICONES.tarefas],
  aniversario: ["Aniversário", Cake],
};
export const moduloDoEvento = (e: Evento): Modulo => moduloDaRota(e.rota);

/** Ordem fixa, para os pontos de cor não dançarem de um dia para outro. */
export const modulosDoDia = (eventos: Evento[], dia: string) => {
  const presentes = new Set(eventos.filter((e) => e.data === dia).map(moduloDoEvento));
  return (["tarefas", "saude", "estudos", "pessoas"] as Modulo[]).filter((m) => presentes.has(m));
};
export const Pontos = ({ modulos }: { modulos: Modulo[] }) => (
  <span className="pontos" aria-hidden="true">
    {modulos.map((m) => (
      <i key={m} className={`mod-${m}`} />
    ))}
  </span>
);

export function ListaEventos({ eventos, semQuando }: { eventos: Evento[]; semQuando?: boolean }) {
  return (
    <ul className="itens">
      {eventos.map((e) => {
        const [tipo, Icone] = TIPOS[e.tipo];
        return (
          <li key={`${e.tipo}${e.id}`}>
            <DataBloco iso={e.data} modulo={moduloDoEvento(e)} />
            <Link to={e.rota} className="corpo">
              {e.titulo}
              <Partes
                itens={[
                  <span key="t" className={`mod-${moduloDoEvento(e)}`}>
                    <Icone
                      aria-hidden="true"
                      style={{ width: 13, height: 13, verticalAlign: -2, color: "var(--c)" }}
                    />{" "}
                    {tipo}
                  </span>,
                  e.hora,
                  e.detalhe,
                ]}
              />
            </Link>
            {!semQuando && diasAte(e.data) >= 0 && diasAte(e.data) < 7 && (
              <span className="lado passa">{prazo(e.data)}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
