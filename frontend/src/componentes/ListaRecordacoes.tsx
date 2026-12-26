import {
  BookHeart,
  CalendarHeart,
  Footprints,
  Frame,
  type LucideIcon,
  Music,
  Plane,
  Users,
} from "lucide-react";
import { Link } from "react-router";

import { nomeTipo } from "../modulos/recordacoes";
import type { Recordacao } from "../tipos";
import { ehFoto, Miniatura } from "./Anexos";
import { useNomes } from "./nomes";
import { Avatares, DataBloco, Partes } from "./ui";

const ICONES_TIPO: Record<string, LucideIcon> = {
  show: Music,
  exposicao: Frame,
  evento: CalendarHeart,
  viagem: Plane,
  passeio: Footprints,
  encontro: Users,
};
export const iconeDoTipo = (tipo: string) => ICONES_TIPO[tipo] ?? BookHeart;

export const textoPuro = (markdown: string) => markdown.replace(/[*_#>`]/g, "").replace(/\s+/g, " ");

export function ListaRecordacoes({ recordacoes, comAno }: { recordacoes: Recordacao[]; comAno?: boolean }) {
  const { nomes } = useNomes();
  return (
    <ul className="itens">
      {recordacoes.map((r) => {
        const Icone = iconeDoTipo(r.tipo);
        return (
          <li key={r.id}>
            <DataBloco iso={r.inicio} precisao={r.inicio_precisao} modulo="recordacoes" />
            <Link to={`/recordacoes/${r.id}`} className="corpo">
              {r.titulo}
              {r.relato && <span className="trecho">{textoPuro(r.relato)}</span>}
              <Partes
                itens={[
                  <span key="t" className="mod-recordacoes">
                    <Icone
                      aria-hidden="true"
                      style={{ width: 13, height: 13, verticalAlign: -2, color: "var(--c)" }}
                    />{" "}
                    {nomeTipo(r.tipo)}
                  </span>,
                  comAno && r.inicio_precisao !== "ano" && r.inicio.slice(0, 4),
                  nomes(r.locais).join(", "),
                ]}
              />
            </Link>
            {r.arquivos.some(ehFoto) && (
              <Miniatura arquivo={r.arquivos.find(ehFoto)!} className="miniatura passa" />
            )}
            <span className="lado passa">
              <Avatares nomes={nomes(r.pessoas)} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
