import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router";

import { dataCurta, diasAte, isoEm, MESES, segundaDe } from "../formato";
import { BotaoIcone, Segmentado } from "./ui";

const TIPOS = { semana: "Semana", mes: "Mês", ano: "Ano" };
export type TipoPeriodo = keyof typeof TIPOS;

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** Início do período que contém o dia, deslocado por `passo` períodos. */
function inicioDe(tipo: TipoPeriodo, dia: string, passo = 0): string {
  if (tipo === "semana") return isoEm(passo * 7, segundaDe(dia));
  const [ano, mes] = dia.split("-").map(Number);
  if (tipo === "ano") return `${ano + passo}-01-01`;
  const total = ano * 12 + mes - 1 + passo;
  return `${Math.floor(total / 12)}-${doisDigitos((total % 12) + 1)}-01`;
}

function intervalo(tipo: TipoPeriodo, dia: string, passo = 0) {
  const de = inicioDe(tipo, dia, passo);
  return { de, ate: isoEm(-1, inicioDe(tipo, de, 1)) };
}

/** Período escolhido, guardado no endereço. */
export function usePeriodo() {
  const [params, setParams] = useSearchParams();
  const hoje = isoEm(0);
  const pedido = params.get("periodo") as TipoPeriodo;
  // Quem chega pela busca traz só o dia e quer ver a semana dele.
  const tipo = pedido in TIPOS ? pedido : params.has("dia") ? "semana" : "mes";
  const diaPedido = params.get("dia") ?? "";
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(diaPedido) ? diaPedido : hoje;
  const { de, ate } = intervalo(tipo, dia);
  const ir = (novoTipo: TipoPeriodo, novoDia: string) =>
    setParams({ periodo: novoTipo, dia: novoDia }, { replace: true });
  const [ano, mes] = de.split("-");
  return {
    tipo,
    de,
    ate,
    hoje,
    anterior: intervalo(tipo, dia, -1),
    /** Dias do período que já passaram, contando hoje. */
    decorridos: Math.max(0, diasAte(ate < hoje ? ate : hoje) - diasAte(de) + 1),
    dias: Array.from({ length: diasAte(ate) - diasAte(de) + 1 }, (_, i) => isoEm(i, de)),
    titulo:
      tipo === "ano"
        ? ano
        : tipo === "mes"
          ? `${MESES[Number(mes) - 1]} de ${ano}`
          : `${dataCurta(de)} a ${dataCurta(ate)}`,
    ir,
  };
}
export type Periodo = ReturnType<typeof usePeriodo>;

export function SeletorPeriodo({ periodo: p }: { periodo: Periodo }) {
  // Ao trocar de escala no período atual, continua no dia de hoje.
  const referencia = p.de <= p.hoje && p.hoje <= p.ate ? p.hoje : p.de;
  return (
    <div className="periodo">
      <Segmentado rotulo="Período" opcoes={TIPOS} valor={p.tipo} aoMudar={(t) => p.ir(t, referencia)} />
      <BotaoIcone
        icone={ChevronLeft}
        rotulo="Período anterior"
        onClick={() => p.ir(p.tipo, inicioDe(p.tipo, p.de, -1))}
      />
      <strong>{p.titulo}</strong>
      <BotaoIcone
        icone={ChevronRight}
        rotulo="Próximo período"
        disabled={p.ate >= p.hoje}
        onClick={() => p.ir(p.tipo, inicioDe(p.tipo, p.de, 1))}
      />
    </div>
  );
}
