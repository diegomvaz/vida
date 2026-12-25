import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { api, atualizarDados } from "../api";
import { useAviso } from "./base";

/** Cria uma tarefa só com o título, sem sair da lista. */
export function NovaRapida({ prazo, rotulo }: { prazo: string | null; rotulo: string }) {
  const [titulo, setTitulo] = useState("");
  const avisar = useAviso();
  const criar = useMutation({
    mutationFn: () => api("tarefas", "POST", { titulo, proximo_prazo: prazo }),
    onSuccess: () => {
      setTitulo("");
      atualizarDados();
    },
    onError: (e) => avisar({ texto: e.message }),
  });
  return (
    <form
      className="rapida"
      onSubmit={(e) => {
        e.preventDefault();
        if (titulo.trim() && !criar.isPending) criar.mutate();
      }}
    >
      <Plus aria-hidden="true" />
      <input
        aria-label={rotulo}
        placeholder={rotulo}
        maxLength={200}
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
      />
      {titulo.trim() && (
        <button className="principal" disabled={criar.isPending}>
          Adicionar
        </button>
      )}
    </form>
  );
}
