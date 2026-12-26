import { useState } from "react";

import { api } from "../api";
import { iconeDoTipo } from "../modulos/recordacoes-tipos";
import { BuscaComSugestoes } from "./BuscaComSugestoes";
import type { Mudar } from "./FormRegistro";

type Obra = {
  titulo: string;
  descricao: string;
  ano: string;
  autoria: string[];
  elenco: string[];
  resumo: string;
  fonte: string;
  imagem: string;
  item: string;
};
export type TipoObra = "filme" | "serie" | "livro";

const TEXTOS: Record<TipoObra, [rotulo: string, exemplo: string]> = {
  filme: ["Buscar filme na Wikipédia", "Ex.: Ainda Estou Aqui"],
  serie: ["Buscar série na Wikipédia", "Ex.: Cidade Invisível"],
  livro: ["Buscar livro na Wikipédia", "Ex.: Torto Arado"],
};

/** Preenche título, detalhes, resumo e capa. O relato continua sendo da pessoa. */
export function BuscaObra({ tipo, mudar }: { tipo: TipoObra; mudar: Mudar }) {
  const [aviso, setAviso] = useState("");
  const [rotulo, exemplo] = TEXTOS[tipo];

  async function escolher(o: Obra) {
    mudar((d) => ({
      titulo: o.titulo,
      resumo: o.resumo,
      fonte: o.fonte,
      capa_url: o.imagem,
      detalhes: { ...d.detalhes, ano: o.ano, autoria: o.autoria, elenco: o.elenco, genero: [] },
    }));
    setAviso(o.imagem ? "Preenchido. A capa entra ao salvar." : "Preenchido, mas sem capa disponível.");
    if (!o.item) return;
    try {
      const extras = await api<Record<string, string | string[]>>("obras/detalhes", "POST", { item: o.item, tipo });
      const achados = Object.fromEntries(Object.entries(extras).filter(([, valor]) => valor.length > 0));
      // Se a pessoa já trocou de obra, estes detalhes são da anterior.
      // Os atores do artigo são os principais; os de fora só entram se ele não trouxer nenhum.
      if (o.elenco.length) delete achados.elenco;
      mudar((d) => (d.fonte === o.fonte ? { detalhes: { ...d.detalhes, ...achados } } : {}));
    } catch {
      setAviso("Preenchido em parte: confira os detalhes, que não vieram completos desta vez.");
    }
  }

  return (
    <BuscaComSugestoes<Obra>
      key={tipo}
      rotulo={rotulo}
      exemplo={exemplo}
      chave={`obras-${tipo}`}
      buscar={(q) => api("obras", "POST", { q, tipo })}
      mostrar={(o) => ({
        titulo: o.titulo,
        detalhe: o.descricao || o.resumo.slice(0, 90),
        icone: iconeDoTipo(tipo),
        imagem: o.imagem && `/api/obras/imagem?url=${encodeURIComponent(o.imagem)}`,
      })}
      vazio="Nada encontrado. Tente o nome completo, ou preencha à mão."
      rodape={aviso || "Só o texto digitado aqui vai à Wikipédia. Se preferir, preencha à mão."}
      aoEscolher={escolher}
    />
  );
}
