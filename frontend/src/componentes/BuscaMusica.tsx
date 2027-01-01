import { useState } from "react";

import { api } from "../api";
import { mesmoNome } from "../formato";
import { iconeDoTipo, valoresDe } from "../modulos/recordacoes-tipos";
import { BuscaComSugestoes } from "./BuscaComSugestoes";
import type { Mudar } from "./FormRegistro";

type Som = {
  especie: "album" | "faixa";
  titulo: string;
  artista: string;
  artistas: string[];
  album: string;
  ano: string;
  genero: string;
  fonte: string;
  miniatura: string;
  imagem: string;
};
type Artigo = { resumo: string; fonte: string };

const ESPECIES = { album: "Álbum", faixa: "Música" };
const doProxy = (url: string) => url && `/api/obras/imagem?url=${encodeURIComponent(url)}`;

/** Preenche título, detalhes e capa e, quando há artigo, o texto sobre o álbum ou a música. */
export function BuscaMusica({ mudar }: { mudar: Mudar }) {
  const [aviso, setAviso] = useState("");

  async function escolher(s: Som) {
    mudar((d) => ({
      resumo: "",
      fonte: s.fonte,
      capa_url: s.imagem,
      titulo: s.titulo,
      detalhes: {
        ...d.detalhes,
        // Troca só o que a busca sabe dizer; “Ao vivo” e outros tipos ficam.
        formato: [
          ESPECIES[s.especie],
          ...valoresDe(d.detalhes?.formato).filter((v) => !Object.values(ESPECIES).some((e) => mesmoNome(e, v))),
        ],
        artistas: s.artistas,
        ano: s.ano,
        genero: s.genero ? [s.genero] : [],
      },
    }));
    setAviso("Preenchido. A capa entra ao salvar.");
    try {
      const artigo = await api<Artigo>("obras/musicas/detalhes", "POST", {
        titulo: s.titulo,
        artista: s.artista,
        especie: s.especie,
      });
      if (!artigo.resumo) return;
      // Se a pessoa já trocou de disco, este texto é do anterior.
      mudar((d) =>
        d.fonte === s.fonte ? { resumo: artigo.resumo, fonte: artigo.fonte } : {},
      );
    } catch {
      setAviso("Preenchido, mas sem o texto da Wikipédia, que não respondeu desta vez.");
    }
  }

  return (
    <BuscaComSugestoes<Som>
      rotulo="Buscar álbum ou música"
      exemplo="Ex.: Clube da Esquina"
      chave="musicas"
      buscar={(q) => api("obras/musicas", "POST", { q })}
      mostrar={(s) => ({
        titulo: s.titulo,
        detalhe: [ESPECIES[s.especie], s.artista, s.album, s.ano].filter(Boolean).join(" · "),
        icone: iconeDoTipo("musica"),
        imagem: doProxy(s.miniatura),
        quadrada: true,
      })}
      vazio="Nada encontrado. Tente com o nome do artista, ou preencha à mão."
      rodape={
        aviso ||
        "O texto digitado aqui vai ao catálogo da Apple; o nome escolhido, à Wikipédia. Se preferir, preencha à mão."
      }
      aoEscolher={escolher}
    />
  );
}
