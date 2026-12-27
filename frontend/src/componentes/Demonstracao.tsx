import { useMutation, useQuery } from "@tanstack/react-query";
import { FlaskConical, RotateCcw } from "lucide-react";

import { api } from "../api";
import type { DadosSessao } from "../tipos";
import { Erro } from "./base";
import { Marca } from "./ui";

/** A demonstração pública, em que cada visitante mexe em uma cópia só dele. */
export const useDemonstracao = () =>
  !!useQuery<DadosSessao>({ queryKey: ["sessao"], staleTime: Infinity }).data?.demonstracao;

function useComecar() {
  return useMutation({
    mutationFn: () => api("demonstracao", "POST"),
    // Recarrega tudo: nada da cópia anterior pode sobrar na tela.
    onSuccess: () => window.location.assign("/"),
  });
}

export function EntrarNaDemonstracao() {
  const comecar = useComecar();
  return (
    <main className="entrada">
      <div>
        <div className="topo-entrada">
          <Marca />
          <h1>Conheça o Vida</h1>
          <p className="apoio">
            Tarefas, saúde, recordações e estudos em um lugar só seu. Esta demonstração já vem com a
            vida de uma pessoa fictícia.
          </p>
        </div>
        <p className="apoio">
          Mexa à vontade: você recebe uma cópia só sua, que é apagada depois. Não escreva dados reais.
        </p>
        <Erro>{comecar.error?.message}</Erro>
        <button
          className="principal"
          disabled={comecar.isPending || comecar.isSuccess}
          onClick={() => comecar.mutate()}
        >
          {comecar.isPending ? "Preparando…" : "Entrar na demonstração"}
        </button>
      </div>
    </main>
  );
}

export function FaixaDemonstracao() {
  const comecar = useComecar();
  return (
    <div className="faixa-demonstracao">
      <FlaskConical aria-hidden="true" />
      <p>{comecar.error?.message ?? "Dados fictícios. Só você vê o que mudar aqui."}</p>
      <button className="discreto" disabled={comecar.isPending} onClick={() => comecar.mutate()}>
        <RotateCcw aria-hidden="true" />
        Recomeçar
      </button>
    </div>
  );
}
