import { Images } from "lucide-react";
import { Link } from "react-router";

import { dataAproximada, dinheiro } from "../formato";
import { periodoDe } from "../modulos/recordacoes";
import { CLASSIFICACOES, iconeDoTipo, nomeTipo, OBRAS, valoresDe } from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { capaDe, ehFoto, ehVideo, midiasDe, Miniatura, SinalDeVideo } from "./Anexos";
import { CapaDeLink } from "./Links";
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
        const capa = capaDe(r.arquivos);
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
            {capa && <Miniatura arquivo={capa} className="miniatura passa" />}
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

/** As mesmas recordações, com fotos e vídeos em primeiro plano; sem eles, vale a imagem de um link. */
export function GaleriaRecordacoes({ recordacoes }: { recordacoes: Recordacao[] }) {
  return (
    <div className="album">
      {recordacoes.map((r) => {
        const Icone = iconeDoTipo(r.tipo);
        const capa = capaDe(r.arquivos);
        const midias = midiasDe(r.arquivos).length;
        const cartaz = OBRAS.includes(r.tipo);
        // No podcast, a imagem é a capa do episódio, e não um vídeo a que se assiste.
        const comPlay = r.tipo !== "podcast";
        return (
          <Link key={r.id} to={`/recordacoes/${r.id}`}>
            <span className={`capa${cartaz ? " cartaz" : ""}`}>
              <Icone aria-hidden="true" />
              <SeloClassificacao r={r} />
              {capa && ehFoto(capa) && cartaz && <Miniatura arquivo={capa} className="fundo" />}
              {capa && <Miniatura arquivo={capa} />}
              {capa && ehVideo(capa) && comPlay && <SinalDeVideo />}
              {!capa && <CapaDeLink links={r.links} comFundo={cartaz} comPlay={comPlay} />}
              {midias > 1 && (
                <span className="varias">
                  <Images aria-hidden="true" />
                  {midias}
                </span>
              )}
            </span>
            <span>
              <b>{r.titulo}</b>
              <small>
                {nomeTipo(r.tipo)}, {r.tipo === "moradia" ? periodoDe(r) : dataAproximada(r.inicio, r.inicio_precisao)}
              </small>
              <Avatares pessoas={r.pessoas} comNome />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
