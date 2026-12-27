import { Check, Plus, Search } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { mesmoNome, semAcento } from "../formato";

export type Opcao = {
  id: string;
  nome: string;
  /** Aparece embaixo do nome e também vale na busca. */
  detalhe?: string;
  /** Vale na busca, mas não aparece. */
  apelido?: string;
  figura?: ReactNode;
};

// Acima disso, a lista fica pesada e ninguém rola até o fim: melhor buscar.
const LIMITE = 100;

/** Um select com busca. No celular, o teclado só abre se a pessoa tocar na busca. */
export function Selecao(props: {
  rotulo: string;
  opcoes: Opcao[];
  escolhidas: string[];
  /** O que aparece no campo fechado. */
  resumo: ReactNode;
  /** Escolher de novo a mesma opção pede para desmarcar. */
  aoEscolher: (id: string) => void;
  /** Permite cadastrar o que foi digitado. */
  aoCriar?: (nome: string) => void;
  /** Continua aberta depois de cada escolha. */
  varios?: boolean;
  children?: ReactNode;
}) {
  const { opcoes, escolhidas, aoCriar, varios } = props;
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const busca = useRef<HTMLInputElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const [aberta, setAberta] = useState(false);
  const [texto, setTexto] = useState("");
  const [ativa, setAtiva] = useState(-1);

  useEffect(() => {
    if (!aberta) return;
    if (window.matchMedia("(pointer: fine)").matches) busca.current?.focus({ preventScroll: true });
    painel.current?.scrollIntoView({ block: "nearest" });
    const fora = (e: PointerEvent) => !raiz.current?.contains(e.target as Node) && fechar();
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberta]);

  const palavras = semAcento(texto).split(/\s+/).filter(Boolean);
  const achadas = opcoes.filter((o) => {
    const alvo = semAcento(`${o.nome} ${o.apelido ?? ""} ${o.detalhe ?? ""}`);
    return palavras.every((p) => alvo.includes(p));
  });
  const visiveis = achadas.slice(0, LIMITE);
  const nome = texto.trim();
  const criar = !!aoCriar && !!nome && !opcoes.some((o) => mesmoNome(o.nome, nome));
  const total = visiveis.length + (criar ? 1 : 0);

  function fechar() {
    setAberta(false);
    setTexto("");
    setAtiva(-1);
  }
  function escolher(i: number) {
    if (i < visiveis.length) props.aoEscolher(visiveis[i].id);
    else aoCriar!(nome);
    if (varios) {
      setTexto("");
      setAtiva(-1);
    } else {
      fechar();
      botao.current?.focus({ preventScroll: true });
    }
  }
  function teclar(e: KeyboardEvent) {
    if (e.key === "Escape" && aberta) {
      // Fecha só a lista, e não a janela inteira.
      e.preventDefault();
      e.stopPropagation();
      fechar();
      botao.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberta) return setAberta(true);
      if (!total) return;
      const nova =
        ativa < 0 && e.key === "ArrowUp"
          ? total - 1
          : (ativa + (e.key === "ArrowDown" ? 1 : -1) + total) % total;
      setAtiva(nova);
      document.getElementById(`${id}-${nova}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && e.target === busca.current) {
      // Nunca salva o formulário a partir da busca.
      e.preventDefault();
      if (ativa >= 0 && ativa < total) escolher(ativa);
    }
  }

  return (
    <div className="campo">
      <span id={`${id}-rotulo`}>{props.rotulo}</span>
      <div
        ref={raiz}
        className="selecao"
        onKeyDown={teclar}
        onBlur={(e) => {
          if (aberta && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) fechar();
        }}
      >
        <button
          ref={botao}
          type="button"
          id={`${id}-botao`}
          aria-haspopup="listbox"
          aria-expanded={aberta}
          aria-labelledby={`${id}-rotulo ${id}-botao`}
          onClick={() => (aberta ? fechar() : setAberta(true))}
        >
          {props.resumo}
        </button>
        {aberta && (
          <div
            ref={painel}
            className="sugestoes"
            // Sem isto, a busca perderia o foco e a lista fecharia antes do clique.
            onMouseDown={(e) => e.target !== busca.current && e.preventDefault()}
          >
            <span className="com-lupa">
              <Search aria-hidden="true" />
              <input
                ref={busca}
                type="text"
                role="combobox"
                aria-label={`Buscar em ${props.rotulo}`}
                aria-expanded
                aria-controls={id}
                aria-autocomplete="list"
                aria-activedescendant={ativa >= 0 ? `${id}-${ativa}` : undefined}
                autoComplete="off"
                maxLength={200}
                placeholder={aoCriar ? "Buscar ou cadastrar" : "Buscar"}
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  // Enter fica com a primeira resposta, já destacada.
                  setAtiva(e.target.value.trim() ? 0 : -1);
                }}
              />
            </span>
            <ul id={id} role="listbox" aria-label={props.rotulo} aria-multiselectable={varios}>
              {visiveis.map((o, i) => {
                const escolhida = escolhidas.includes(o.id);
                return (
                  <li
                    key={o.id}
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={escolhida}
                    className={i === ativa ? "ativa" : undefined}
                    onClick={() => escolher(i)}
                  >
                    {o.figura}
                    <span>
                      {o.nome}
                      {o.detalhe && <small>{o.detalhe}</small>}
                    </span>
                    {escolhida && <Check className="marcada" aria-hidden="true" />}
                  </li>
                );
              })}
              {criar && (
                <li
                  id={`${id}-${visiveis.length}`}
                  role="option"
                  aria-selected={false}
                  className={ativa === visiveis.length ? "ativa" : undefined}
                  onClick={() => escolher(visiveis.length)}
                >
                  <Plus aria-hidden="true" />
                  <span>Cadastrar “{nome}”</span>
                </li>
              )}
            </ul>
            {total === 0 && <p>{nome || !aoCriar ? "Nada encontrado." : "Digite um nome para cadastrar."}</p>}
            {achadas.length > LIMITE && <p>Há mais {achadas.length - LIMITE}. Use a busca para achar.</p>}
          </div>
        )}
      </div>
      {props.children}
    </div>
  );
}
