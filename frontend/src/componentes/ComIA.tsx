import { useMutation } from "@tanstack/react-query";
import { Paperclip, RotateCcw, Sparkles } from "lucide-react";
import { type ClipboardEvent, type FormEvent, type ReactNode, type RefObject, useRef, useState } from "react";

import { api } from "../api";
import { Campo, Erro } from "./base";
import type { Dados, Referencia } from "./FormRegistro";

const ACEITOS = "image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv,.txt,.md,.csv";

type Resposta = {
  tipo: string | null;
  dados: Dados;
  mensagem: string;
  /** Posições, entre os arquivos enviados, dos que vale guardar no registro. */
  anexar: number[];
};
type Sugestao = { tipo: string; dados: Dados; versao: number };

/** Onde cada formulário guarda os arquivos que vão junto com ele. */
export const CAMPO_DE_ARQUIVOS: Record<string, string> = { tarefa: "arquivos", recordacao: "novos_arquivos" };

/** Quem já tinha dados além do nome, como um lugar achado no mapa, continua com eles. */
function manterDados(novas: Referencia[], atuais: Referencia[] = []) {
  return novas.map((r) =>
    typeof r === "object" ? (atuais.find((a) => typeof a === "object" && a.novo === r.novo) ?? r) : r,
  );
}

/** Lê o que a pessoa enviou, sugere um registro e o muda a pedido. Só o formulário salva. */
export function ComIA(props: {
  novo: (tipo: string) => Dados;
  formulario: (tipo: string, inicial: Dados, espelho: RefObject<Dados>) => ReactNode;
}) {
  const [texto, setTexto] = useState("");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [pedido, setPedido] = useState("");
  const [pedidos, setPedidos] = useState<string[]>([]);
  const [sugestao, setSugestao] = useState<Sugestao | null>(null);
  const [mensagem, setMensagem] = useState("");
  /** O que está no formulário agora, com o que já foi mudado à mão. */
  const espelho = useRef<Dados>({});
  const escolher = useRef<HTMLInputElement>(null);

  const sugerir = useMutation({
    mutationFn: (mudanca?: string) => {
      const envio = new FormData();
      envio.append("texto", texto);
      for (const arquivo of arquivos) envio.append("arquivos", arquivo);
      if (sugestao && mudanca) {
        const campo = CAMPO_DE_ARQUIVOS[sugestao.tipo];
        const { [campo]: anexos = [], ...dados } = espelho.current;
        const anexar = arquivos.flatMap((a, i) => (anexos.includes(a) ? i : []));
        envio.append("rascunho", JSON.stringify({ tipo: sugestao.tipo, dados, anexar }));
        envio.append("pedidos", JSON.stringify([...pedidos, mudanca]));
      }
      return api<Resposta>("assistente/sugerir", "POST", envio);
    },
    onSuccess: ({ tipo, dados, mensagem, anexar }, mudanca) => {
      setMensagem(mensagem);
      if (!tipo) return;
      const atual = sugestao ? espelho.current : {};
      const base = sugestao?.tipo === tipo ? atual : props.novo(tipo);
      const completo: Dados = { ...base, ...dados };
      for (const campo of ["pessoas", "locais"])
        if (dados[campo]) completo[campo] = manterDados(dados[campo], atual[campo]);
      const campo = CAMPO_DE_ARQUIVOS[tipo];
      if (campo) {
        // Os anexados direto no formulário, que a IA não viu, continuam nele.
        const antes: File[] = (sugestao && atual[CAMPO_DE_ARQUIVOS[sugestao.tipo]]) || [];
        completo[campo] = [...anexar.map((i) => arquivos[i]), ...antes.filter((a) => !arquivos.includes(a))];
      }
      setSugestao({ tipo, dados: completo, versao: (sugestao?.versao ?? 0) + 1 });
      if (mudanca) setPedidos((p) => [...p, mudanca]);
      setPedido("");
    },
  });

  function colar(e: ClipboardEvent) {
    const colados = [...e.clipboardData.files];
    if (!colados.length) return;
    e.preventDefault();
    setArquivos((a) => [...a, ...colados]);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!sugerir.isPending) sugerir.mutate(sugestao ? pedido.trim() : undefined);
  }

  const recado = mensagem && (
    <p className="recado-ia" role="status">
      <Sparkles aria-hidden="true" />
      <span>{mensagem}</span>
    </p>
  );

  if (!sugestao)
    return (
      <form onSubmit={enviar} onPaste={colar}>
        <Campo rotulo="Conte o que aconteceu, ou o que precisa fazer">
          <textarea
            rows={4}
            maxLength={20000}
            placeholder="Ex.: ontem jantei pizza com a Ana, umas 20h"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </Campo>
        <div className="linha">
          <input
            ref={escolher}
            type="file"
            hidden
            multiple
            accept={ACEITOS}
            onChange={(e) => {
              const novos = [...(e.target.files ?? [])];
              setArquivos((a) => [...a, ...novos]);
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => escolher.current?.click()}>
            <Paperclip aria-hidden="true" />
            Prints, fotos, PDF ou texto
          </button>
          {arquivos.map((a, i) => (
            <button
              key={i}
              type="button"
              className="ficha"
              aria-label={`Tirar ${a.name}`}
              onClick={() => setArquivos(arquivos.filter((_, j) => j !== i))}
            >
              {a.name} ×
            </button>
          ))}
        </div>
        <small>
          Também dá para colar um print ou um link do YouTube ou do Spotify. O texto e os arquivos são enviados à Anthropic, e nada
          é salvo antes de você conferir.
        </small>
        {recado}
        <Erro>{sugerir.error?.message}</Erro>
        <div className="form-acoes">
          <button
            className="principal"
            disabled={sugerir.isPending || (!texto.trim() && !arquivos.length)}
          >
            <Sparkles aria-hidden="true" className={sugerir.isPending ? "pensando" : undefined} />
            {sugerir.isPending ? "Lendo…" : "Sugerir"}
          </button>
        </div>
      </form>
    );

  return (
    <>
      <div className="bloco-form conversa-ia">
        {recado}
        <form onSubmit={enviar}>
          <input
            required
            maxLength={2000}
            aria-label="Pedir uma mudança à IA"
            placeholder="Pedir uma mudança…"
            value={pedido}
            onChange={(e) => setPedido(e.target.value)}
          />
          <button disabled={sugerir.isPending || !pedido.trim()}>
            <Sparkles aria-hidden="true" className={sugerir.isPending ? "pensando" : undefined} />
            {sugerir.isPending ? "Mudando…" : "Mudar"}
          </button>
        </form>
        <Erro>{sugerir.error?.message}</Erro>
        <button
          type="button"
          disabled={sugerir.isPending}
          onClick={() => {
            setSugestao(null);
            setPedidos([]);
            setMensagem("");
            sugerir.reset();
          }}
        >
          <RotateCcw aria-hidden="true" />
          Começar de novo
        </button>
      </div>
      {/* Enquanto a IA muda o rascunho, uma edição à mão se perderia. */}
      <div key={sugestao.versao} inert={sugerir.isPending} className="sugestao-ia">
        {props.formulario(sugestao.tipo, sugestao.dados, espelho)}
      </div>
    </>
  );
}
