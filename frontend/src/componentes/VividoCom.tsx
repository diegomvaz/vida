import { useQuery } from "@tanstack/react-query";

import { dataAproximada } from "../formato";
import type { Recordacao } from "../tipos";
import { ListaRecordacoes } from "./ListaRecordacoes";

/** Recordações de uma pessoa ou de um local, na página dela. */
export function VividoCom(props: { filtro: string; titulo: string; ultima?: boolean }) {
  const { data } = useQuery<Recordacao[]>({ queryKey: [`recordacoes?${props.filtro}`] });
  if (!data?.length) return null;
  return (
    <section className="grupo">
      <h2>{props.titulo}</h2>
      {props.ultima && (
        <small>Última visita: {dataAproximada(data[0].inicio, data[0].inicio_precisao)}</small>
      )}
      <ListaRecordacoes recordacoes={data} />
    </section>
  );
}
