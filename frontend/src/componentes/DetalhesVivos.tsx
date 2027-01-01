import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";

import { Erro } from "./base";
import type { CampoVivo } from "./campoVivo";
import { Painel } from "./ui";

/** O texto da tarefa, escrito no próprio lugar. */
export function DetalhesVivos({ campo }: { campo: CampoVivo<"detalhes"> }) {
  const [escrevendo, setEscrevendo] = useState(false);
  const { valor, erro } = campo;
  const texto = useRef<HTMLTextAreaElement>(null);
  const apertado = useRef(false);

  useEffect(() => {
    const apertar = () => (apertado.current = true);
    const soltar = () => (apertado.current = false);
    document.addEventListener("pointerdown", apertar, true);
    document.addEventListener("pointerup", soltar, true);
    document.addEventListener("pointercancel", soltar, true);
    return () => {
      document.removeEventListener("pointerdown", apertar, true);
      document.removeEventListener("pointerup", soltar, true);
      document.removeEventListener("pointercancel", soltar, true);
    };
  }, []);

  // O texto pronto tem outra altura: trocar no meio de um clique tiraria o alvo do lugar.
  function fechar() {
    window.setTimeout(() => {
      if (apertado.current) fechar();
      else if (document.activeElement !== texto.current) setEscrevendo(false);
    }, 100);
  }

  const aberto = escrevendo || !valor.trim();
  return (
    <Painel
      titulo="Detalhes"
      acao={
        aberto ? (
          <small className="estado" role="status">
            {campo.salvando && !erro ? "Salvando…" : ""}
          </small>
        ) : (
          <button className="discreto" onClick={() => setEscrevendo(true)}>
            Escrever
          </button>
        )
      }
    >
      <div className="recheio">
        {aberto ? (
          <textarea
            ref={texto}
            className="escrita"
            aria-label="Detalhes"
            placeholder="Escreva aqui. Aceita Markdown e salva sozinho."
            rows={3}
            autoFocus={escrevendo}
            value={valor}
            // Ao voltar a um texto pronto, continua do fim.
            onFocus={(e) => {
              if (!escrevendo) setEscrevendo(true);
              e.target.setSelectionRange(valor.length, valor.length);
            }}
            onChange={(e) => campo.mudar(e.target.value, 800)}
            onBlur={() => {
              campo.salvar();
              fechar();
            }}
          />
        ) : (
          <div
            className="markdown escrito"
            onClick={(e) => {
              // Seguir um link ou selecionar um trecho não abre a escrita.
              if ((e.target as Element).closest("a") || window.getSelection()?.toString()) return;
              setEscrevendo(true);
            }}
          >
            <Markdown>{valor}</Markdown>
          </div>
        )}
        {erro && <NaoSalvou erro={erro} tentar={campo.salvar} />}
      </div>
    </Painel>
  );
}

export const NaoSalvou = ({ erro, tentar }: { erro: string; tentar: () => void }) => (
  <div className="linha">
    <Erro>Não salvou. {erro}</Erro>
    <button type="button" onClick={tentar}>
      Tentar de novo
    </button>
  </div>
);
