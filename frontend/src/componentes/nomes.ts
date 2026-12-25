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
