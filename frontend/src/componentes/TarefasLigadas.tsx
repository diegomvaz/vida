import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { prazo } from "../formato";
import type { Tarefa } from "../tipos";
import { Azulejo, Painel } from "./ui";

export function TarefasLigadas({ origem }: { origem: string }) {
  const { data } = useQuery<Tarefa[]>({ queryKey: [`tarefas?origem=${origem}`] });
  if (!data?.length) return null;
  return (
    <Painel titulo="Tarefas ligadas" total={data.length}>
      <ul className="itens">
        {data.map((t) => (
          <li key={t.id}>
            <Azulejo modulo="tarefas" />
            <Link to={`/tarefas/${t.id}`} className="corpo">
              {t.titulo}
              <small>
                {t.situacao === "ativa" && t.proximo_prazo
                  ? prazo(t.proximo_prazo)
                  : t.situacao.replace("concluida", "concluída")}
              </small>
            </Link>
          </li>
        ))}
      </ul>
    </Painel>
  );
}
