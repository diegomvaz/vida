import { useMutation } from "@tanstack/react-query";

import { api, atualizarDados } from "../api";
import { prazo } from "../formato";
import type { Tarefa } from "../tipos";
import { useAviso } from "./base";

type Acao = "feita" | "pulada" | "desfazer" | { adiarPara: string };

export function useAcoesTarefa(tarefa: Pick<Tarefa, "id" | "titulo">) {
  const avisar = useAviso();
  const rota = `tarefas/${tarefa.id}`;

  const mutacao = useMutation({
    mutationFn: (acao: Acao) => {
      if (acao === "desfazer") return api<Tarefa>(`${rota}/desfazer`, "POST");
      if (typeof acao === "object")
        return api<Tarefa>(`${rota}/adiar`, "POST", { data: acao.adiarPara });
      return api<Tarefa>(`${rota}/execucoes`, "POST", { resultado: acao });
    },
    onSuccess: (nova, acao) => {
      const proxima =
        nova.situacao === "ativa" && nova.proximo_prazo ? ` Próxima: ${prazo(nova.proximo_prazo)}.` : "";
      if (acao === "desfazer") avisar({ texto: `“${nova.titulo}” voltou ao prazo anterior.` });
      else if (typeof acao === "object")
        avisar({ texto: `“${nova.titulo}” adiada para ${prazo(acao.adiarPara)}.` });
      else
        avisar({
          texto: `“${nova.titulo}” ${acao}.${proxima}`,
          desfazer: () => mutacao.mutate("desfazer"),
        });
    },
    onError: (erro) => avisar({ texto: erro.message }),
    // Espera a lista atualizar antes de liberar os botões: evita registro em dobro.
    onSettled: () => atualizarDados(),
  });
  return { executar: mutacao.mutate, ocupado: mutacao.isPending };
}
