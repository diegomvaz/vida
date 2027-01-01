import type { Tom } from "../componentes/ui";
import type { Recordacao } from "../tipos";
import {
  BookHeart,
  BookOpen,
  CalendarHeart,
  Clapperboard,
  Disc3,
  Drama,
  Footprints,
  Frame,
  House,
  Images,
  type LucideIcon,
  Music,
  NotebookPen,
  PartyPopper,
  Plane,
  Podcast,
  ShoppingBag,
  Tv,
  Users,
  Utensils,
} from "lucide-react";

type Tipo = {
  nome: string;
  /** Nome do grupo no filtro. */
  grupo: string;
  icone: LucideIcon;
  /** Pergunta do título no formulário. */
  pergunta?: string;
  /** Como chamar os arquivos do grupo. */
  anexos?: string;
  /** Como chamar o relato na página. */
  relato?: string;
  /** Características próprias, com seus nomes. Todas servem de filtro. */
  detalhes?: Record<string, string>;
};

export const TIPOS: Record<string, Tipo> = {
  evento: {
    nome: "Evento",
    grupo: "Eventos",
    icone: CalendarHeart,
  },
  comemorativa: {
    nome: "Data comemorativa",
    grupo: "Datas comemorativas",
    icone: PartyPopper,
    pergunta: "Título (ex.: Natal na casa da vó)",
    detalhes: { comemoracao: "Data comemorativa" },
  },
  show: {
    nome: "Show",
    grupo: "Shows",
    icone: Music,
    detalhes: { artistas: "Artistas" },
  },
  teatro: {
    nome: "Teatro",
    grupo: "Teatro",
    icone: Drama,
    pergunta: "Peça",
    detalhes: { elenco: "Atores", autoria: "Direção", genero: "Gênero" },
  },
  viagem: {
    nome: "Viagem",
    grupo: "Viagens",
    icone: Plane,
  },
  passeio: { nome: "Passeio", grupo: "Passeios", icone: Footprints },
  encontro: { nome: "Encontro", grupo: "Encontros", icone: Users },
  exposicao: {
    nome: "Exposição",
    grupo: "Exposições",
    icone: Frame,
    detalhes: { artistas: "Artistas" },
  },
  restaurante: {
    nome: "Restaurante",
    grupo: "Restaurantes",
    icone: Utensils,
    pergunta: "Título (ex.: o nome do restaurante)",
    detalhes: { pedido: "O que pedi", ocasiao: "Ocasião" },
  },
  filme: {
    nome: "Filme",
    grupo: "Filmes",
    icone: Clapperboard,
    pergunta: "Filme",
    detalhes: { autoria: "Direção", elenco: "Atores", ano: "Ano de lançamento", genero: "Gênero" },
  },
  serie: {
    nome: "Série",
    grupo: "Séries",
    icone: Tv,
    pergunta: "Série",
    detalhes: {
      ano: "Ano de lançamento",
      genero: "Gênero",
      temporada: "Temporada",
    },
  },
  livro: {
    nome: "Livro",
    grupo: "Livros",
    icone: BookOpen,
    pergunta: "Livro",
    detalhes: { autoria: "Autoria", ano: "Ano de lançamento", genero: "Gênero" },
  },
  musica: {
    nome: "Música",
    grupo: "Música",
    icone: Disc3,
    pergunta: "Nome",
    detalhes: { formato: "Tipo", artistas: "Artistas", ano: "Ano de lançamento", genero: "Gênero" },
  },
  podcast: {
    nome: "Podcast",
    grupo: "Podcasts",
    icone: Podcast,
    pergunta: "Episódio",
    detalhes: { podcast: "Podcast", convidados: "Convidados" },
  },
  compra: {
    nome: "Compra",
    grupo: "Compras",
    icone: ShoppingBag,
    pergunta: "O que você comprou?",
    anexos: "Fotos, nota fiscal e garantia",
    detalhes: { valor: "Valor", loja: "Loja", marca: "Marca ou modelo" },
  },
  moradia: {
    nome: "Onde morei",
    grupo: "Onde morei",
    icone: House,
    pergunta: "Título (ex.: Apartamento da Vila Mariana)",
  },
  midia: {
    nome: "Mídia",
    grupo: "Mídias",
    icone: Images,
    pergunta: "Título (opcional)",
    anexos: "Fotos e vídeos",
    relato: "Descrição",
  },
  diario: {
    nome: "Diário",
    grupo: "Diário",
    icone: NotebookPen,
    pergunta: "Título (opcional)",
    relato: "O que aconteceu",
    detalhes: { sentimento: "Sentimento" },
  },
  outro: { nome: "Outro", grupo: "Outros", icone: BookHeart },
};

/** Tipos criados à mão em versões anteriores continuam aparecendo pelo próprio nome. */
export const nomeTipo = (tipo: string) => TIPOS[tipo]?.nome ?? tipo;
export const nomeGrupo = (tipo: string) => TIPOS[tipo]?.grupo ?? tipo;
export const iconeDoTipo = (tipo: string): LucideIcon => TIPOS[tipo]?.icone ?? BookHeart;
export const detalhesDoTipo = (tipo: string) => TIPOS[tipo]?.detalhes ?? {};

/** Da melhor para a pior; é sempre opcional. */
export const CLASSIFICACOES: Record<string, { nome: string; tom: Tom }> = {
  bom: { nome: "Bom", tom: "bom" },
  medio: { nome: "Médio", tom: "alerta" },
  ruim: { nome: "Ruim", tom: "ruim" },
};

/** Aceitam vários valores; os outros detalhes são um texto só. */
const TAGS = ["artistas", "autoria", "elenco", "genero", "pedido", "ocasiao", "convidados", "sentimento", "formato"];
export const ehTag = (campo: string) => TAGS.includes(campo);
export const valoresDe = (detalhe?: string | string[]) =>
  Array.isArray(detalhe) ? detalhe : detalhe ? [detalhe] : [];

/** Opções prontas de um campo; dá para escrever outra. */
export const SUGESTOES: Record<string, string[]> = {
  comemoracao: [
    "Natal", "Ano-Novo", "Carnaval", "Páscoa", "Dia das Mães", "Dia dos Pais", "Dia dos Namorados",
    "Festa Junina", "Dia das Crianças", "Aniversário",
  ],
};
const EXEMPLOS: Record<string, string> = {
  sentimento: "Ex.: feliz, com saudade",
  formato: "Ex.: Álbum, Música, Vídeo, Ao vivo",
};
export const exemploDe = (campo: string) => EXEMPLOS[campo];
/** O que já foi usado aparece como botões, para escolher com um toque. */
export const emBotoes = (campo: string) => campo in EXEMPLOS;

/** O que já foi usado neste campo, em qualquer tipo, sem repetir por causa de maiúsculas. */
export function valoresUsados(recordacoes: Recordacao[], campo: string) {
  const usados = new Map<string, string>();
  for (const valor of recordacoes.flatMap((r) => valoresDe(r.detalhes[campo]))) {
    const chave = valor.toLocaleLowerCase("pt-BR");
    if (!usados.has(chave)) usados.set(chave, valor);
  }
  return [...usados.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Valor das compras, em faixas: quase nenhuma tem exatamente o mesmo preço. */
export const FAIXAS: Record<string, { nome: string; ate: number }> = {
  "ate-100": { nome: "Até R$ 100", ate: 100 },
  "ate-500": { nome: "De R$ 100 a R$ 500", ate: 500 },
  "ate-1000": { nome: "De R$ 500 a R$ 1.000", ate: 1000 },
  mais: { nome: "Mais de R$ 1.000", ate: Infinity },
};

/** Nome do filtro de um detalhe no endereço; não se confunde com o ano ou o local da recordação. */
export const parametroDe = (campo: string) => `d.${campo}`;
export const rotaFiltrada = (tipo: string, campo: string, valor: string) =>
  `/recordacoes?${new URLSearchParams({ tipo, [parametroDe(campo)]: valor })}`;

/** Aqui as fotos e os vídeos são o assunto; o resto do formulário fica curto. */
export const soMidia = (tipo: string) => tipo === "midia";
export const ehDiario = (tipo: string) => tipo === "diario";
/** Não têm avaliação nem período, e o título pode ficar em branco. */
export const ehSimples = (tipo: string) => soMidia(tipo) || ehDiario(tipo);
export const anexosDo = (tipo: string) => TIPOS[tipo]?.anexos ?? "Fotos, vídeos, áudios e documentos";

export const OBRAS = ["filme", "serie", "livro"];
/** Têm busca que preenche o formulário e traz a capa. */
export const temBusca = (tipo: string) => tipo === "musica" || OBRAS.includes(tipo);
/** Nestes, o lugar não é o assunto. */
export const semLugar = (tipo: string) => ["livro", "compra", "podcast"].includes(tipo);
/** Filmes, séries e músicas usam os locais já cadastrados (casa, cinema), sem procurar no mapa. */
export const buscaLugar = (tipo: string) => !semLugar(tipo) && !ehSimples(tipo) && !temBusca(tipo);
