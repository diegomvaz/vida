import { useMutation } from "@tanstack/react-query";

import { api, atualizarDados } from "../api";
import { useAviso } from "./base";

type Envio = { rota: string; metodo?: string; dados?: unknown; aviso?: string };

/** Gravações de um toque, fora de formulários. */
export function useEnviar() {
  const avisar = useAviso();
  const { mutate, isPending } = useMutation({
    mutationFn: ({ rota, metodo = "POST", dados }: Envio) => api(rota, metodo, dados),
    onSuccess: (_, { aviso }) => aviso && avisar({ texto: aviso }),
    onError: (e) => avisar({ texto: e.message }),
    onSettled: () => atualizarDados(),
  });
  return { enviar: mutate, enviando: isPending };
}
