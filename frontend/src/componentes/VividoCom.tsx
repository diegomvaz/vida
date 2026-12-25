import { useQuery } from "@tanstack/react-query";
import { BookHeart } from "lucide-react";

import type { Recordacao } from "../tipos";
import { Carregando } from "./base";
import { ListaRecordacoes } from "./ListaRecordacoes";
import { Painel, Vazio } from "./ui";

export const useVividoCom = (filtro: string) =>
  useQuery<Recordacao[]>({ queryKey: [`recordacoes?${filtro}`] });

/** Recordações de uma pessoa ou de um local, na página dela. */
export function VividoCom(props: { filtro: string; titulo: string; vazio: string }) {
  const consulta = useVividoCom(props.filtro);
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const recordacoes = consulta.data;
  return (
    <Painel titulo={props.titulo} total={recordacoes.length}>
      {recordacoes.length ? (
        <ListaRecordacoes recordacoes={recordacoes} comAno />
      ) : (
        <Vazio icone={BookHeart} titulo={props.vazio} />
      )}
    </Painel>
  );
}
