import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { prazo } from "../formato";
import type { Tarefa } from "../tipos";

export function TarefasLigadas({ origem }: { origem: string }) {
  const { data } = useQuery<Tarefa[]>({ queryKey: [`tarefas?origem=${origem}`] });
  if (!data?.length) return null;
  return (
    <section>
      <h2>Tarefas ligadas</h2>
      <ul className="simples">
        {data.map((t) => (
          <li key={t.id}>
            <Link to={`/tarefas/${t.id}`}>{t.titulo}</Link>
            <small>
              {t.situacao === "ativa" && t.proximo_prazo
                ? prazo(t.proximo_prazo)
                : t.situacao.replace("concluida", "concluída")}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}
