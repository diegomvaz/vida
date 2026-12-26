import { useQuery } from "@tanstack/react-query";

import type { Local, Pessoa } from "../tipos";

/** Pessoas e locais já carregados, para mostrar nomes no lugar dos ids. */
export function useNomes() {
  const pessoas = useQuery<Pessoa[]>({ queryKey: ["pessoas"] }).data ?? [];
  const locais = useQuery<Local[]>({ queryKey: ["locais"] }).data ?? [];
  const mapa = new Map([...pessoas, ...locais].map((i) => [i.id, i.nome]));
  const nomes = (ids: string[]) => ids.flatMap((i) => mapa.get(i) ?? []);
  return { pessoas, locais, nomes };
}

/** Endereço da foto de perfil, se a pessoa tiver uma. */
export function useFoto(pessoa?: string) {
  const { data } = useQuery<Pessoa[]>({ queryKey: ["pessoas"], enabled: !!pessoa });
  const foto = pessoa && data?.find((p) => p.id === pessoa)?.foto;
  return foto ? `/api/arquivos/${foto}/miniatura` : null;
}
