import type { Precisao, Regra, Tarefa } from "./tipos";

export const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
/** Na ordem da API: 0 é segunda-feira. */
export const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

export const AREAS: Record<string, string> = {
  limpeza: "Limpeza",
  roupa: "Roupa",
  manutencao: "Manutenção",
  outras: "Outras",
};
export const nomeArea = (area: string) => AREAS[area] ?? area;
export const codigoArea = (nome: string) =>
  Object.keys(AREAS).find((c) => AREAS[c].toLowerCase() === nome.trim().toLowerCase()) ??
  (nome.trim() || "outras");

export const VINCULOS: Record<string, string> = {
  familia: "Família",
  relacionamento: "Relacionamento",
  amizade: "Amizade",
  trabalho: "Trabalho",
  profissional: "Profissional",
  outro: "Outro",
};

const paraData = (iso: string) => new Date(`${iso}T12:00:00`);

export function isoEm(dias: number, base?: string): string {
  const d = base ? paraData(base) : new Date();
  d.setDate(d.getDate() + dias);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const diasAte = (iso: string) =>
  Math.round((paraData(iso).getTime() - paraData(isoEm(0)).getTime()) / 86_400_000);

export const dataLonga = (iso: string) =>
  paraData(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

export function dataCurta(iso: string): string {
  const mesmoAno = iso.slice(0, 4) === isoEm(0).slice(0, 4);
  return paraData(iso).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    year: mesmoAno ? undefined : "numeric",
  });
}

export function prazo(iso: string): string {
  const dias = diasAte(iso);
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias === -1) return "desde ontem";
  if (dias < 0) return `desde ${dataCurta(iso)}`;
  if (dias < 7) return paraData(iso).toLocaleDateString("pt-BR", { weekday: "long" });
  return dataCurta(iso);
}

export const hora = (momento: string) => momento.slice(11, 16);

/** Os horários chegam da API já no fuso de São Paulo; nada é convertido aqui. */
export const dataHora = (momento: string) => `${dataCurta(momento.slice(0, 10))}, ${hora(momento)}`;

export function agora(): string {
  const d = new Date();
  return `${isoEm(0)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function segundaDe(iso: string): string {
  return isoEm(-((paraData(iso).getDay() + 6) % 7), iso);
}

export const numero = (valor: string | number) =>
  Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 6 });

export const dinheiro = (valor: string | number) =>
  Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function duracao(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

export function dataAproximada(iso: string, precisao: Precisao): string {
  const [ano, mes] = iso.split("-");
  if (precisao === "ano") return ano;
  if (precisao === "mes") return `${MESES[Number(mes) - 1]} de ${ano}`;
  return paraData(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

export const mesmoNome = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

export const semAcento = (texto: string) =>
  texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Partes curtas para o bloco de data das listas. */
export function partesDaData(iso: string) {
  const d = paraData(iso);
  return {
    dia: String(d.getDate()),
    mes: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
    semana: SEMANA[(d.getDay() + 6) % 7],
  };
}

/** Hoje tem tela própria; os outros dias abrem a visão do dia. */
export const rotaDoDia = (iso: string) => (iso === isoEm(0) ? "/" : `/dia/${iso}`);

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const listar = (itens: (string | number)[]) =>
  itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;

export function descreverRepeticao(tipo: Tarefa["repeticao"], regra: Regra): string {
  const n = regra.intervalo ?? 1;
  if (tipo === "calendario" && regra.frequencia === "semanal") {
    const dias = regra.dias_semana ?? [];
    const quando = dias.length === 7 ? "todos os dias" : listar(dias.map((d) => SEMANA[d]));
    return n === 1 ? (dias.length === 7 ? "todo dia" : `toda semana: ${quando}`) : `a cada ${n} semanas: ${quando}`;
  }
  if (tipo === "calendario")
    return `${n === 1 ? "todo mês" : n === 12 ? "todo ano" : `a cada ${n} meses`}, dia ${listar(regra.dias_mes ?? [])}`;
  if (tipo === "apos_conclusao") {
    const unidade = regra.unidade ?? "dias";
    const singular = { dias: "dia", semanas: "semana", meses: "mês" }[unidade];
    return `${n} ${n === 1 ? singular : unidade} depois de feita`;
  }
  return "";
}
