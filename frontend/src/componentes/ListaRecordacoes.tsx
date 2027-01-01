import { Images } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";

import { consultas } from "../api";
import { dataAproximada, dinheiro } from "../formato";
import { embedDe } from "../modulos/embeds";
import { periodoDe } from "../modulos/recordacoes";
import { CLASSIFICACOES, ehDiario, iconeDoTipo, nomeTipo, valoresDe } from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { capaDe, DEITADA, midiasDe, Miniatura } from "./Anexos";
import { Caracteristicas } from "./Caracteristicas";
import { useEnviar } from "./enviar";
import { CapaDeLink, useImagemDeLink } from "./Links";
import { useNomes } from "./nomes";
import { Reacoes } from "./Reacoes";
import { Avatares, DataBloco, Painel, Partes, Segmentado, Selo } from "./ui";

const semMarcas = (markdown: string) => markdown.replace(/[*_#>`]/g, "");
export const textoPuro = (markdown: string) => semMarcas(markdown).replace(/\s+/g, " ");

/** Não aparece quando a recordação não foi classificada. */
export function SeloClassificacao({ r }: { r: Recordacao }) {
  const c = CLASSIFICACOES[r.classificacao];
  return c ? <Selo tom={c.tom}>{c.nome}</Selo> : null;
}

export function ListaRecordacoes({
  recordacoes,
  comAno,
  grupos = [],
}: {
  recordacoes: Recordacao[];
  comAno?: boolean;
  /** Os grupos escolhidos no filtro: com algum, aparece o que é próprio de cada um. */
  grupos?: string[];
}) {
  const { nomes } = useNomes();
  return (
    <ul className="itens recordacoes">
      {recordacoes.map((r) => {
        const Icone = iconeDoTipo(r.tipo);
        const capa = capaDe(r);
        return (
          <li key={r.id}>
            <DataBloco iso={r.inicio} precisao={r.inicio_precisao} modulo="recordacoes" />
            <Link to={`/recordacoes/${r.id}`} className="corpo">
              <span>
                {r.titulo} <Reacoes emojis={r.emojis} />
              </span>
              {grupos.length > 0 && <Caracteristicas r={r} />}
              {r.relato && <span className="trecho">{textoPuro(r.relato)}</span>}
              <Partes
                itens={[
                  grupos.length !== 1 && <span key="t" className="mod-recordacoes">
                    <Icone
                      aria-hidden="true"
                      style={{ width: 13, height: 13, verticalAlign: -2, color: "var(--c)" }}
                    />{" "}
                    {nomeTipo(r.tipo)}
                  </span>,
                  comAno && r.inicio_precisao !== "ano" && r.inicio.slice(0, 4),
                  r.tipo === "moradia" && periodoDe(r),
                  ...(grupos.length > 0
                    ? []
                    : [
                        valoresDe(r.detalhes.autoria).join(", "),
                        typeof r.detalhes.valor === "string" && dinheiro(r.detalhes.valor),
                        nomes(r.locais).join(", "),
                      ]),
                ]}
              />
            </Link>
            {capa ? <Miniatura arquivo={capa} className="miniatura passa" /> : <MiniaturaDeLink links={r.links} />}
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

function MiniaturaDeLink({ links }: { links: string[] }) {
  const { capa, aoFalhar } = useImagemDeLink(links);
  return capa ? <img className="miniatura passa" src={capa} alt="" loading="lazy" onError={aoFalhar} /> : null;
}

/** Se a galeria tem o que mostrar: uma foto, um vídeo ou a imagem de um link. */
export const temImagem = (r: Recordacao) =>
  !!capaDe(r) || r.links.some((link) => embedDe(link)?.miniatura);

/** Sem imagem, o que se escreveu no diário ocupa o quadro, como uma página. */
const ehPagina = (r: Recordacao) => ehDiario(r.tipo) && !!r.relato.trim() && !temImagem(r);

/** O quadro da galeria; sem foto nem vídeo, vale a imagem de um link. */
function CapaRecordacao({ r, children }: { r: Recordacao; children?: ReactNode }) {
  const Icone = iconeDoTipo(r.tipo);
  const capa = capaDe(r);
  if (ehPagina(r))
    return (
      <span className="capa pagina-diario">
        <span>{semMarcas(r.relato).trim().replace(/\s*\n\s*/g, "\n")}</span>
        {children}
      </span>
    );
  return (
    <span className={`capa ${r.capa_formato}`}>
      <Icone aria-hidden="true" />
      {capa && <Miniatura arquivo={capa} className="fundo" />}
      {capa && <Miniatura arquivo={capa} />}
      {!capa && <CapaDeLink links={r.links} />}
      {children}
    </span>
  );
}

const FORMATOS = { inteira: "Inteira", cortada: "Cortada" };
const COM_LARGA = { ...FORMATOS, larga: "Larga" };

/** Muda na hora como a recordação aparece na galeria; se a gravação falhar, a releitura desfaz. */
export function useAjustarCapa(id?: string) {
  const { enviar } = useEnviar();
  return (dados: Partial<Pick<Recordacao, "capa" | "capa_formato">>) => {
    consultas.setQueryData<Recordacao>(["recordacoes", id], (r) => r && { ...r, ...dados });
    enviar({ rota: `recordacoes/${id}`, metodo: "PATCH", dados });
  };
}

/** Como a imagem desta recordação aparece na galeria, com uma prévia; grava ao tocar. */
export function PainelCapa({ r }: { r: Recordacao }) {
  const ajustar = useAjustarCapa(r.id);
  const [deitada, setDeitada] = useState(false);
  if (!temImagem(r)) return null;
  return (
    <Painel titulo="Imagem na galeria">
      <div
        className="recheio album previa"
        // O formato só se conhece com a imagem carregada; vale também ao trocar a capa.
        onLoadCapture={(e) => {
          const img = e.target;
          if (img instanceof HTMLImageElement) setDeitada(img.naturalWidth / img.naturalHeight >= DEITADA);
        }}
      >
        <CapaRecordacao r={r} />
        <Segmentado
          rotulo="Imagem na galeria"
          opcoes={deitada || r.capa_formato === "larga" ? COM_LARGA : FORMATOS}
          valor={r.capa_formato}
          aoMudar={(capa_formato) => ajustar({ capa_formato })}
        />
      </div>
    </Painel>
  );
}

/** As mesmas recordações, com as imagens em primeiro plano. */
export function GaleriaRecordacoes({ recordacoes, grupos = [] }: { recordacoes: Recordacao[]; grupos?: string[] }) {
  return (
    <div className="album">
      {recordacoes.map((r) => {
        const midias = midiasDe(r.arquivos).length;
        return (
          <Link key={r.id} to={`/recordacoes/${r.id}`}>
            <CapaRecordacao r={r}>
              <SeloClassificacao r={r} />
              {midias > 1 && (
                <span className="varias">
                  <Images aria-hidden="true" />
                  {midias}
                </span>
              )}
            </CapaRecordacao>
            <span>
              <span>
                <b>{r.titulo}</b> <Reacoes emojis={r.emojis} />
              </span>
              <small>
                {grupos.length !== 1 && `${nomeTipo(r.tipo)}, `}
                {r.tipo === "moradia" ? periodoDe(r) : dataAproximada(r.inicio, r.inicio_precisao)}
              </small>
              <Caracteristicas
                r={r}
                soLocal={!grupos.length}
                relato={(texto) => !ehPagina(r) && <span className="trecho">{textoPuro(texto)}</span>}
              />
              <Avatares pessoas={r.pessoas} comNome />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
