import { QueryClient } from "@tanstack/react-query";

export class ErroApi extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

function mensagemDe(corpo: unknown): string | null {
  if (typeof corpo === "string") return corpo;
  if (Array.isArray(corpo)) return corpo.map(mensagemDe).filter(Boolean).join(" ") || null;
  if (corpo && typeof corpo === "object") return mensagemDe(Object.values(corpo));
  return null;
}

export async function api<T>(rota: string, metodo = "GET", dados?: unknown): Promise<T> {
  const csrf = document.cookie.match(/(?:^|; )csrftoken=([^;]+)/)?.[1] ?? "";
  let resposta: Response;
  try {
    resposta = await fetch(`/api/${rota}`, {
      method: metodo,
      credentials: "same-origin",
      headers: {
        "X-CSRFToken": csrf,
        // Em envio de arquivo, o próprio navegador define o tipo.
        ...(!(dados instanceof FormData) && { "Content-Type": "application/json" }),
      },
      body:
        dados === undefined || dados instanceof FormData ? dados : JSON.stringify(dados),
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Tente de novo.");
  }
  if (resposta.status === 204) return undefined as T;
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    if (resposta.status === 401)
      consultas.setQueryData(["sessao"], (antes?: object) => ({ ...antes, autenticado: false }));
    // O 503 é nosso, com explicação: um serviço externo, como o Google, está fora do ar.
    const padrao = "Algo deu errado no servidor. Tente de novo.";
    throw new ErroApi(resposta.status, ((resposta.status < 500 || resposta.status === 503) && mensagemDe(corpo)) || padrao);
  }
  return corpo as T;
}

export const consultas = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: ({ queryKey }) => api(queryKey.join("/")),
      retry: (vezes, erro) => vezes < 2 && !(erro instanceof ErroApi && erro.status >= 400),
      staleTime: 10_000,
    },
  },
});

/** Recarrega tudo que está na tela, menos a sessão. */
export const atualizarDados = () =>
  consultas.invalidateQueries({ predicate: (c) => c.queryKey[0] !== "sessao" });
