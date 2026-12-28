/** Um endereço que sabemos tocar dentro do app. */
export type Embed = {
  site: string;
  src: string;
  forma: "video" | "vertical" | "faixa" | "lista";
  /** Passa pelo nosso servidor: vê-la não avisa o outro site. */
  miniatura?: string;
};

const ID = /^[\w-]+$/;

function doYoutube(url: URL, partes: string[]): Embed | null {
  const curto = url.hostname === "youtu.be";
  const id = curto
    ? partes[0]
    : partes[0] === "watch"
      ? url.searchParams.get("v")
      : ["shorts", "live", "embed"].includes(partes[0])
        ? partes[1]
        : null;
  const lista = url.searchParams.get("list");
  const extras = new URLSearchParams({ autoplay: "1" });
  // “t=90” ou “t=90s”: começa no ponto escolhido ao copiar o link.
  const inicio = /^(\d+)s?$/.exec(url.searchParams.get("t") ?? url.searchParams.get("start") ?? "");
  if (inicio) extras.set("start", inicio[1]);
  if (lista && ID.test(lista)) extras.set("list", lista);
  const base = "https://www.youtube-nocookie.com/embed";
  if (id && ID.test(id))
    return {
      site: "YouTube",
      src: `${base}/${id}?${extras}`,
      forma: partes[0] === "shorts" ? "vertical" : "video",
      miniatura: `/api/links/youtube/${id}`,
    };
  if (partes[0] === "playlist" && extras.has("list"))
    return { site: "YouTube", src: `${base}/videoseries?${extras}`, forma: "video" };
  return null;
}

/**
 * Monta o endereço do player a partir do link copiado, sem perguntar nada ao site.
 * Os endereços de destino precisam estar em `frame-src`, no `middleware.py`.
 */
export function embedDe(link: string): Embed | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const site = url.hostname.replace(/^(www|m|music)\./, "");
  const partes = url.pathname.split("/").filter(Boolean);
  if (site === "youtube.com" || site === "youtu.be") return doYoutube(url, partes);
  if (site === "vimeo.com") {
    // Um vídeo não listado traz um segundo código, sem o qual não abre.
    const [id, codigo] = partes;
    if (!/^\d+$/.test(id ?? "")) return null;
    const h = codigo && ID.test(codigo) ? `&h=${codigo}` : "";
    return { site: "Vimeo", src: `https://player.vimeo.com/video/${id}?autoplay=1${h}`, forma: "video" };
  }
  if (site === "open.spotify.com") {
    const [tipo, id] = partes[0]?.startsWith("intl-") ? partes.slice(1) : partes;
    if (!["track", "album", "playlist", "artist", "episode", "show"].includes(tipo) || !ID.test(id ?? ""))
      return null;
    const forma = ["album", "playlist", "artist"].includes(tipo) ? "lista" : "faixa";
    return {
      site: "Spotify",
      src: `https://open.spotify.com/embed/${tipo}/${id}`,
      forma,
      miniatura: `/api/links/spotify/${tipo}/${id}`,
    };
  }
  if (site === "soundcloud.com" && partes.length >= 2) {
    const endereco = encodeURIComponent(`https://soundcloud.com${url.pathname}`);
    return {
      site: "SoundCloud",
      src: `https://w.soundcloud.com/player/?url=${endereco}&auto_play=true`,
      forma: "faixa",
    };
  }
  const daApple = /^(music|podcasts)\.apple\.com$/.exec(url.hostname);
  if (daApple && partes.length >= 3) {
    const umaFaixa = url.searchParams.has("i") || partes[1] === "song";
    return {
      site: daApple[1] === "music" ? "Apple Music" : "Apple Podcasts",
      src: `https://embed.${daApple[0]}${url.pathname}${url.search}`,
      forma: umaFaixa ? "faixa" : "lista",
    };
  }
  return null;
}

/** “youtube.com/…” sem o começo também vale. */
export const completarLink = (texto: string) => {
  const link = texto.trim();
  return !link || /^[a-z][a-z\d+.-]*:/i.test(link) ? link : `https://${link}`;
};

export const siteDe = (link: string) => {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
};
