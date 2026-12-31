import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Link2, Play, Plus, X } from "lucide-react";
import { useState } from "react";

import { completarLink, type Embed, embedDe, siteDe } from "../modulos/embeds";
import { anotarFormato, SinalDeVideo } from "./Anexos";
import { BotaoIcone, Painel } from "./ui";

const MAXIMO = 10;

/** Um campo por link; os vazios são descartados ao salvar. */
export function CampoLinks({ links, aoMudar }: { links: string[]; aoMudar: (links: string[]) => void }) {
  const linhas = links.length ? links : [""];
  const trocar = (i: number, texto: string) => aoMudar(linhas.map((l, j) => (j === i ? texto : l)));
  return (
    <fieldset>
      <legend>Links (YouTube, Spotify e outros)</legend>
      {linhas.map((link, i) => (
        <div key={i} className="linha campo-link">
          <input
            type="url"
            inputMode="url"
            placeholder="https://"
            aria-label={`Link ${i + 1}`}
            maxLength={500}
            value={link}
            onChange={(e) => trocar(i, e.target.value)}
            onBlur={(e) => trocar(i, completarLink(e.target.value))}
          />
          {(linhas.length > 1 || link) && (
            <BotaoIcone
              icone={X}
              rotulo={`Tirar link ${i + 1}`}
              onClick={() => aoMudar(linhas.filter((_, j) => j !== i))}
            />
          )}
        </div>
      ))}
      {linhas.length < MAXIMO && linhas.at(-1) && (
        <div>
          <button type="button" className="discreto" onClick={() => aoMudar([...linhas, ""])}>
            <Plus aria-hidden="true" />
            Mais um link
          </button>
        </div>
      )}
    </fieldset>
  );
}

const ehVideo = (embed: Embed) => embed.forma === "video" || embed.forma === "vertical";

/** A imagem do primeiro link que tiver uma; se ela não vier, passa para a do próximo. */
export function useImagemDeLink(links: string[]) {
  const [falhas, setFalhas] = useState<string[]>([]);
  const capa = links.map((l) => embedDe(l)?.miniatura).find((m) => m && !falhas.includes(m));
  return { capa, aoFalhar: () => capa && setFalhas((antes) => [...antes, capa]) };
}

export function CapaDeLink({ links }: { links: string[] }) {
  const { capa, aoFalhar } = useImagemDeLink(links);
  if (!capa) return null;
  return (
    <>
      <img className="fundo" src={capa} alt="" loading="lazy" />
      <img
        key={capa}
        src={capa}
        alt=""
        loading="lazy"
        onLoad={anotarFormato}
        onError={aoFalhar}
      />
    </>
  );
}

/** O player só carrega ao tocar: antes disso, o outro site não fica sabendo da visita. */
function UmLink({ link }: { link: string }) {
  const [aberto, setAberto] = useState(false);
  const [semCapa, setSemCapa] = useState(false);
  const embed = embedDe(link);
  const capa = !semCapa && embed?.miniatura;
  // Também vem pelo nosso servidor; vazio quando o vídeo não informa.
  const titulo = useQuery<{ titulo: string }>({
    queryKey: [`${embed?.miniatura?.replace("/api/", "")}/titulo`],
    enabled: !!embed?.miniatura,
    staleTime: Infinity,
  }).data?.titulo;
  return (
    <li>
      {embed &&
        (aberto ? (
          <iframe
            className={`player ${embed.forma}`}
            src={embed.src}
            title={titulo || `Player do ${embed.site}`}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            // O YouTube recusa tocar sem saber em que site está; vai só o domínio.
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            className={`player ${embed.forma} ${capa && ehVideo(embed) ? "com-capa" : "fechado"}`}
            aria-label={titulo ? `Tocar “${titulo}” do ${embed.site}` : `Tocar do ${embed.site}`}
            onClick={() => setAberto(true)}
          >
            {capa && ehVideo(embed) ? (
              <>
                <img src={capa} alt="" loading="lazy" onError={() => setSemCapa(true)} />
                {titulo && <span className="titulo-video">{titulo}</span>}
                <SinalDeVideo />
              </>
            ) : (
              <>
                {capa && <img src={capa} alt="" loading="lazy" onError={() => setSemCapa(true)} />}
                <Play aria-hidden="true" />
                <span>{titulo || `Tocar do ${embed.site}`}</span>
              </>
            )}
          </button>
        ))}
      <a href={link} target="_blank" rel="noreferrer">
        {embed ? <ExternalLink aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        <span>{embed ? `Abrir no ${embed.site}` : siteDe(link)}</span>
      </a>
    </li>
  );
}

export function PainelLinks({ links }: { links: string[] }) {
  if (!links.length) return null;
  return (
    <Painel titulo="Links" total={links.length}>
      <ul className="recheio links">
        {links.map((link) => (
          <UmLink key={link} link={link} />
        ))}
      </ul>
    </Painel>
  );
}
