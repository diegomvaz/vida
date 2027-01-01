export const MAXIMO_DE_EMOJIS = 5;

/** Os oferecidos para reagir, dos mais comuns aos mais específicos. */
export const EMOJIS: Record<string, string> = {
  "❤️": "Amei", "😂": "Ri muito", "🥰": "Carinho", "😮": "Surpresa", "😢": "Triste", "😡": "Raiva",
  "😊": "Feliz", "😍": "Apaixonado", "🤩": "Encantado", "🥳": "Festa", "😎": "Confiante", "😌": "Em paz",
  "🥹": "Emocionado", "😭": "Chorei", "🤗": "Abraço", "😋": "Delícia", "🤯": "Impressionado", "😅": "Sufoco",
  "😴": "Sono", "🥱": "Tédio", "😐": "Indiferente", "😕": "Confuso", "😞": "Decepcionado", "😔": "Saudade",
  "😰": "Ansioso", "😱": "Medo", "🤢": "Enjoo", "🤒": "Doente", "😤": "Irritado", "💔": "Coração partido",
  "👏": "Aplauso", "🙏": "Gratidão", "💪": "Força", "👍": "Gostei", "👎": "Não gostei", "🔥": "Demais",
  "✨": "Mágico", "🎉": "Comemoração", "🏆": "Conquista", "🌈": "Esperança", "☀️": "Dia lindo", "🌧️": "Dia cinza",
};

const PARTES = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

/** Só os emojis do que foi digitado; cada um inteiro, mesmo com tom de pele ou bandeira. */
export const emojisDoTexto = (texto: string) =>
  [...PARTES.segment(texto)]
    .map((p) => p.segment)
    .filter((p) => /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}/u.test(p));
