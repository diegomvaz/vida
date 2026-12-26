import { Images } from "lucide-react";
import { Link } from "react-router";

import { dataAproximada, dinheiro } from "../formato";
import { periodoDe } from "../modulos/recordacoes";
import { CLASSIFICACOES, iconeDoTipo, nomeTipo, OBRAS, valoresDe } from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { ehFoto, Miniatura } from "./Anexos";
import { useNomes } from "./nomes";
import { Avatares, DataBloco, Partes, Selo } from "./ui";

export const textoPuro = (markdown: string) => markdown.replace(/[*_#>`]/g, "").replace(/\s+/g, " ");

/** Não aparece quando a recordação não foi classificada. */
export function SeloClassificacao({ r }: { r: Recordacao }) {
  const c = CLASSIFICACOES[r.classificacao];
  return c ? <Selo tom={c.tom}>{c.nome}</Selo> : null;
}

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
                  r.tipo === "moradia" && periodoDe(r),
                  valoresDe(r.detalhes.autoria).join(", "),
                  typeof r.detalhes.valor === "string" && dinheiro(r.detalhes.valor),
                  nomes(r.locais).join(", "),
                ]}
              />
            </Link>
            {r.arquivos.some(ehFoto) && (
              <Miniatura arquivo={r.arquivos.find(ehFoto)!} className="miniatura passa" />
            )}
            <span className="lado passa">
              <SeloClassificacao r={r} />
              <Avatares pessoas={r.pessoas} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** As mesmas recordações, com as fotos em primeiro plano. */
export function GaleriaRecordacoes({ recordacoes }: { recordacoes: Recordacao[] }) {
  return (
    <div className="album">
      {recordacoes.map((r) => {
        const Icone = iconeDoTipo(r.tipo);
        const fotos = r.arquivos.filter(ehFoto);
        const cartaz = OBRAS.includes(r.tipo);
        return (
          <Link key={r.id} to={`/recordacoes/${r.id}`}>
            <span className={`capa${cartaz ? " cartaz" : ""}`}>
              <Icone aria-hidden="true" />
              <SeloClassificacao r={r} />
              {fotos[0] && cartaz && <Miniatura arquivo={fotos[0]} className="fundo" />}
              {fotos[0] && <Miniatura arquivo={fotos[0]} />}
              {fotos.length > 1 && (
                <span className="varias">
                  <Images aria-hidden="true" />
                  {fotos.length}
                </span>
              )}
            </span>
            <span>
              <b>{r.titulo}</b>
              <small>
                {nomeTipo(r.tipo)}, {r.tipo === "moradia" ? periodoDe(r) : dataAproximada(r.inicio, r.inicio_precisao)}
              </small>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
