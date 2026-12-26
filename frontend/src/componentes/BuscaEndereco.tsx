import { MapPin } from "lucide-react";
import { useState } from "react";

import { api } from "../api";
import { BuscaComSugestoes } from "./BuscaComSugestoes";
import type { Dados } from "./FormRegistro";

export type Endereco = {
  nome: string;
  categoria: string;
  endereco: string;
  bairro: string;
  cidade: string;
  estado: string;
  pais: string;
  pais_codigo: string;
  latitude: number | null;
  longitude: number | null;
  aproximado: boolean;
  osm: string;
};

const PAISES = new Intl.DisplayNames("pt-BR", { type: "region" });
/** O mapa escreve o país na língua dele; “Italia” vira “Itália”. */
function paisEmPortugues(e: Endereco) {
  try {
    return (e.pais_codigo && PAISES.of(e.pais_codigo)) || e.pais;
  } catch {
    return e.pais;
  }
}

const titulo = (e: Endereco) => e.nome || e.endereco || e.cidade;
const resto = (e: Endereco) =>
  [
    e.nome && e.endereco,
    e.bairro,
    e.cidade !== titulo(e) && e.cidade,
    e.estado !== e.cidade && e.estado,
    e.pais_codigo !== "BR" && paisEmPortugues(e),
  ]
    .filter(Boolean)
    .join(", ");

/** Os campos de endereço de um Local. */
export const dadosDoEndereco = (e: Endereco): Dados => ({
  endereco: e.endereco,
  bairro: e.bairro,
  cidade: e.cidade,
  pais: paisEmPortugues(e),
  latitude: e.latitude === null ? null : e.latitude.toFixed(6),
  longitude: e.longitude === null ? null : e.longitude.toFixed(6),
});

/** Telefone, site e afins, só com o que existir. São um extra: se falhar, segue sem eles. */
export async function completarLugar(e: Endereco): Promise<Dados | null> {
  if (!e.osm) return null;
  try {
    const dados = await api<Record<string, string>>("enderecos/lugar", "POST", { osm: e.osm });
    return Object.fromEntries(Object.entries(dados).filter(([, valor]) => valor));
  } catch {
    return null;
  }
}

export function BuscaEndereco(props: {
  sugestao?: string;
  rotulo?: string;
  aoEscolher: (endereco: Endereco) => void;
  /** Troca a mensagem padrão depois da escolha. */
  confirmacao?: (e: Endereco) => string;
}) {
  const [aviso, setAviso] = useState("");
  return (
    <BuscaComSugestoes<Endereco>
      rotulo={props.rotulo ?? "Buscar lugar, endereço ou CEP"}
      exemplo="Ex.: Rua Augusta 500, São Paulo"
      chave="enderecos"
      buscar={(q) => api("enderecos", "POST", { q })}
      mostrar={(e) => ({ titulo: titulo(e), detalhe: resto(e), icone: MapPin })}
      vazio="Nada encontrado. Tente incluir a cidade."
      pronto={props.sugestao}
      rodape={
        aviso ||
        "O texto digitado aqui vai a um serviço público de mapas. Se preferir, só preencha abaixo."
      }
      aoEscolher={(e) => {
        props.aoEscolher(e);
        setAviso(
          props.confirmacao?.(e) ??
            (e.latitude === null
              ? "Achei o endereço, mas não o ponto. Toque no mapa para marcar."
              : e.aproximado
                ? "Achei a rua, mas não o número exato: confira e ajuste o ponto no mapa."
                : "Endereço preenchido e ponto marcado no mapa."),
        );
      }}
    />
  );
}
