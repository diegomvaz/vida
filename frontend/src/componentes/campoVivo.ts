import { useEffect, useRef, useState } from "react";

import { api, atualizarDados, consultas } from "../api";
import type { Tarefa } from "../tipos";

/**
 * Um campo da tarefa que se salva sozinho, sem formulário.
 * Envia um pedido por vez, sempre com o valor mais novo, para uma resposta atrasada não desfazer a seguinte.
 */
export function useCampoVivo<C extends "detalhes" | "itens">(tarefa: Tarefa, campo: C) {
  type Valor = Tarefa[C];
  const [local, setLocal] = useState<{ valor: Valor } | null>(null);
  const [erro, setErro] = useState("");
  const pendente = useRef<{ valor: Valor } | null>(null);
  const enviando = useRef(false);
  const relogio = useRef<number>(undefined);

  async function salvar() {
    window.clearTimeout(relogio.current);
    if (enviando.current || !pendente.current) return;
    enviando.current = true;
    const envio = pendente.current;
    try {
      const salva = await api<Tarefa>(`tarefas/${tarefa.id}`, "PATCH", { [campo]: envio.valor });
      setErro("");
      if (pendente.current === envio) {
        pendente.current = null;
        consultas.setQueryData<Tarefa>(["tarefas", tarefa.id], (t) => t && { ...t, [campo]: salva[campo] });
        setLocal(null);
        atualizarDados();
      }
    } catch (e) {
      // O que foi escrito continua na tela, para tentar de novo.
      setErro((e as Error).message);
      return;
    } finally {
      enviando.current = false;
    }
    if (pendente.current) salvar();
  }

  /** Com espera, aguarda uma pausa na digitação. */
  function mudar(valor: Valor, espera = 0) {
    pendente.current = { valor };
    setLocal(pendente.current);
    window.clearTimeout(relogio.current);
    if (espera) relogio.current = window.setTimeout(salvar, espera);
    else salvar();
  }

  // Sair da tela ou do app não perde o que ainda esperava a pausa.
  const ultimo = useRef(salvar);
  ultimo.current = salvar;
  useEffect(() => {
    const esconder = () => document.visibilityState === "hidden" && ultimo.current();
    document.addEventListener("visibilitychange", esconder);
    return () => {
      document.removeEventListener("visibilitychange", esconder);
      ultimo.current();
    };
  }, []);

  return { valor: local ? local.valor : tarefa[campo], salvando: !!local, erro, mudar, salvar };
}

export type CampoVivo<C extends "detalhes" | "itens"> = ReturnType<typeof useCampoVivo<C>>;
