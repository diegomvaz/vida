import { Clock, MapPin } from "lucide-react";
import type { ReactNode } from "react";

import { dinheiro, isoEm, mesmoNome, plural } from "../formato";
import { valoresDe } from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { useNomes } from "./nomes";
import { Selo } from "./ui";

/** Como cada grupo se apresenta; os detalhes que não estão aqui ficam só na página. */
type Resumo = {
  /** O que mais identifica a recordação, sem rótulo. */
  destaque?: string;
  /** Com o rótulo na frente. */
  linhas?: Record<string, string>;
  selos?: string[];
  duracao?: boolean;
  relato?: boolean;
};

const RESUMOS: Record<string, Resumo> = {
  comemorativa: { selos: ["comemoracao"] },
  show: { destaque: "artistas" },
  teatro: { linhas: { autoria: "Direção:", elenco: "Com" }, selos: ["genero"] },
  viagem: { duracao: true },
  exposicao: { destaque: "artistas" },
  restaurante: { linhas: { pedido: "Pedi:" }, selos: ["ocasiao"] },
  filme: { linhas: { autoria: "Direção:", elenco: "Com" }, selos: ["ano", "genero"] },
  serie: { linhas: { temporada: "Temporada:" }, selos: ["ano", "genero"] },
  livro: { destaque: "autoria", selos: ["ano", "genero"] },
  musica: { destaque: "artistas", selos: ["formato", "ano", "genero"] },
  podcast: { destaque: "podcast", linhas: { convidados: "Com" } },
  compra: { destaque: "valor", linhas: { loja: "Loja:", marca: "Modelo:" } },
  moradia: { duracao: true },
  midia: { relato: true },
  diario: { selos: ["sentimento"], relato: true },
};

/** Elencos e listas longas não cabem no cartão. */
const resumir = (valores: string[], limite = 3) =>
  valores.length > limite
    ? `${valores.slice(0, limite).join(", ")} e mais ${valores.length - limite}`
    : valores.join(", ");

/** “5 dias”, “2 anos e 3 meses”; onde ainda se mora, conta até hoje. */
function duracaoDe(r: Recordacao) {
  const fim = r.fim ?? (r.tipo === "moradia" ? isoEm(0) : null);
  if (!fim || fim < r.inicio) return null;
  const precisoes = [r.inicio_precisao, r.fim ? r.fim_precisao : "dia"];
  const [a1, m1, d1] = r.inicio.split("-").map(Number);
  const [a2, m2, d2] = fim.split("-").map(Number);
  if (precisoes.includes("ano")) return a2 > a1 ? `cerca de ${plural(a2 - a1, "ano", "anos")}` : null;
  const emDias = !precisoes.includes("mes");
  const meses = (a2 - a1) * 12 + m2 - m1 - (emDias && d2 < d1 ? 1 : 0);
  if (emDias && meses < 2)
    return plural((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000 + 1, "dia", "dias");
  return (
    [
      meses >= 12 && plural(Math.floor(meses / 12), "ano", "anos"),
      meses % 12 > 0 && plural(meses % 12, "mês", "meses"),
    ]
      .filter(Boolean)
      .join(" e ") || null
  );
}

/** O que é próprio do grupo da recordação, para a galeria e a lista. */
export function Caracteristicas({
  r,
  relato,
  soLocal,
}: {
  r: Recordacao;
  relato?: (texto: string) => ReactNode;
  /** Na visão geral, só o lugar. */
  soLocal?: boolean;
}) {
  const { nomes } = useNomes();
  const resumo = (!soLocal && RESUMOS[r.tipo]) || {};
  const valores = (campo: string) => valoresDe(r.detalhes[campo]);
  const destaque = resumo.destaque ? valores(resumo.destaque) : [];
  const linhas = Object.entries(resumo.linhas ?? {}).filter(([campo]) => valores(campo).length > 0);
  const selos = (resumo.selos ?? []).flatMap(valores);
  const duracao = resumo.duracao && duracaoDe(r);
  // O restaurante costuma dar nome à própria recordação.
  const locais = nomes(r.locais).filter((nome) => !mesmoNome(nome, r.titulo));
  const texto = resumo.relato && r.relato && relato?.(r.relato);
  if (!(destaque.length || linhas.length || selos.length || duracao || locais.length || texto)) return null;
  return (
    <span className="caracteristicas">
      {destaque.length > 0 && (
        <span className="destaque">
          {resumo.destaque === "valor" ? dinheiro(destaque[0]) : resumir(destaque)}
        </span>
      )}
      {linhas.map(([campo, rotulo]) => (
        <span key={campo}>
          <i>{rotulo}</i> {resumir(valores(campo))}
        </span>
      ))}
      {duracao && (
        <span>
          <Clock aria-hidden="true" /> {duracao}
        </span>
      )}
      {locais.length > 0 && (
        <span>
          <MapPin aria-hidden="true" /> {resumir(locais)}
        </span>
      )}
      {texto}
      {selos.length > 0 && (
        <span className="linha">
          {selos.map((valor) => (
            <Selo key={valor}>{valor}</Selo>
          ))}
        </span>
      )}
    </span>
  );
}
