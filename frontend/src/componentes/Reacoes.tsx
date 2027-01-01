import { useMutation } from "@tanstack/react-query";
import { SmilePlus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { api, atualizarDados } from "../api";
import { EMOJIS, emojisDoTexto, MAXIMO_DE_EMOJIS } from "../modulos/emojis";
import type { Recordacao } from "../tipos";
import { useAviso } from "./base";

/** Os emojis escolhidos, só para ver. */
export const Reacoes = ({ emojis }: { emojis: string[] }) =>
  emojis.length > 0 ? (
    <span className="reacoes" role="img" aria-label={`Reação: ${emojis.map((e) => EMOJIS[e] ?? e).join(", ")}`}>
      {emojis.join("")}
    </span>
  ) : null;

/** Um botão que mostra os escolhidos e abre a lista; tocar de novo em um emoji tira. */
export function EscolherEmojis(props: { valor: string[]; aoMudar: (emojis: string[]) => void }) {
  const { valor, aoMudar } = props;
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    // No clique, e não ao encostar: fechar antes moveria o que a pessoa está tocando.
    // Dentro é só o botão e o quadro; o espaço vazio ao lado deles também fecha.
    const fora = (e: MouseEvent) => {
      const dentro = [...(raiz.current?.children ?? [])].some((parte) => parte.contains(e.target as Node));
      if (!dentro) setAberto(false);
    };
    document.addEventListener("click", fora, true);
    return () => document.removeEventListener("click", fora, true);
  }, [aberto]);
  const cheio = valor.length >= MAXIMO_DE_EMOJIS;
  // Os que vieram do teclado também aparecem, para poder tirar.
  const opcoes = [...valor.filter((e) => !(e in EMOJIS)), ...Object.keys(EMOJIS)];
  return (
    <div
      ref={raiz}
      className="escolher-emojis"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !aberto) return;
        // Fecha só a lista, e não a janela inteira.
        e.preventDefault();
        e.stopPropagation();
        setAberto(false);
      }}
    >
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={valor.length ? `Mudar a reação: ${valor.join(" ")}` : undefined}
        onClick={() => setAberto(!aberto)}
      >
        {valor.length > 0 ? <span className="reacoes">{valor.join("")}</span> : null}
        <SmilePlus aria-hidden="true" />
        {valor.length === 0 && "Reagir"}
      </button>
      {aberto && (
        <div id={id} className="bloco-form">
          <div className="emojis" role="group" aria-label="Emojis">
            {opcoes.map((emoji) => {
              const marcado = valor.includes(emoji);
              return (
                <button
                  key={emoji}
                  type="button"
                  className="opcao"
                  title={EMOJIS[emoji]}
                  aria-label={EMOJIS[emoji] ?? emoji}
                  aria-pressed={marcado}
                  disabled={cheio && !marcado}
                  onClick={() => aoMudar(marcado ? valor.filter((e) => e !== emoji) : [...valor, emoji])}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
          {cheio ? (
            <small>{`Cabem até ${MAXIMO_DE_EMOJIS}. Toque em um marcado para tirar.`}</small>
          ) : (
            <input
              aria-label="Outro emoji, pelo teclado"
              placeholder="Outro emoji, pelo teclado"
              value=""
              onChange={(e) => {
                const novos = emojisDoTexto(e.target.value).filter((n) => !valor.includes(n));
                if (novos.length) aoMudar([...valor, ...novos].slice(0, MAXIMO_DE_EMOJIS));
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Na página da recordação: grava a cada toque. */
export function ReagirRecordacao({ r }: { r: Recordacao }) {
  const avisar = useAviso();
  // Vale até tudo ser gravado e relido: toques seguidos partem sempre do último.
  const [rascunho, setRascunho] = useState<string[] | null>(null);
  const pendentes = useRef(0);
  const { mutate } = useMutation({
    // Um de cada vez, para o último toque ser também o último a gravar.
    scope: { id: `reacao ${r.id}` },
    mutationFn: (emojis: string[]) => api(`recordacoes/${r.id}`, "PATCH", { emojis }),
    onError: (e) => avisar({ texto: e.message }),
    onSettled: async () => {
      pendentes.current--;
      if (pendentes.current) return;
      await atualizarDados();
      if (!pendentes.current) setRascunho(null);
    },
  });
  return (
    <EscolherEmojis
      valor={rascunho ?? r.emojis}
      aoMudar={(emojis) => {
        pendentes.current++;
        setRascunho(emojis);
        mutate(emojis);
      }}
    />
  );
}
