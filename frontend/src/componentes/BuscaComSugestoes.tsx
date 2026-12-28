import { useQuery } from "@tanstack/react-query";
import { type LucideIcon, Search } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { Campo } from "./base";

export type Sugestao = { titulo: string; detalhe: string; icone: LucideIcon; imagem?: string; quadrada?: boolean };

/** Campo que consulta um serviço enquanto a pessoa digita e oferece as respostas. */
export function BuscaComSugestoes<T>(props: {
  rotulo: string;
  exemplo: string;
  /** Diferencia buscas iguais em serviços diferentes. */
  chave: string;
  buscar: (texto: string) => Promise<T[]>;
  mostrar: (item: T) => Sugestao;
  aoEscolher: (item: T) => void;
  vazio: string;
  /** Aparece embaixo do campo; muda depois de uma escolha. */
  rodape: ReactNode;
  /** Texto pronto para procurar com um toque. */
  pronto?: string;
}) {
  const idLista = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(-1);

  useEffect(() => {
    // Espera uma pausa na digitação para não disparar uma busca por letra.
    const espera = window.setTimeout(() => {
      setTermo(texto.trim());
      setAtivo(-1);
    }, 400);
    return () => window.clearTimeout(espera);
  }, [texto]);

  const visivel = aberta && termo.length >= 3;
  const { data, error, isFetching } = useQuery<T[]>({
    queryKey: ["sugestoes", props.chave, termo],
    queryFn: () => props.buscar(termo),
    enabled: visivel,
    staleTime: Infinity,
    retry: false,
  });
  const opcoes = visivel ? (data ?? []) : [];

  function escolher(item: T) {
    props.aoEscolher(item);
    setTexto("");
    setAberta(false);
  }

  function teclar(e: KeyboardEvent) {
    if (e.key === "Enter") {
      // Nunca salva o formulário a partir da busca.
      e.preventDefault();
      const opcao = opcoes[ativo] ?? (opcoes.length === 1 ? opcoes[0] : undefined);
      if (opcao) escolher(opcao);
    } else if (e.key === "Escape" && visivel) {
      // Fecha só as sugestões, e não o painel inteiro.
      e.preventDefault();
      e.stopPropagation();
      setAberta(false);
    } else if (opcoes.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setAtivo((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + opcoes.length) % opcoes.length);
    }
  }

  return (
    <div className="campo">
      <div className="busca-endereco">
        <Campo rotulo={props.rotulo}>
          <span className="com-lupa">
            <Search aria-hidden="true" />
            <input
              ref={campo}
              type="text"
              role="combobox"
              aria-expanded={visivel}
              aria-controls={idLista}
              aria-autocomplete="list"
              aria-activedescendant={ativo >= 0 ? `${idLista}-${ativo}` : undefined}
              autoComplete="off"
              maxLength={150}
              placeholder={props.exemplo}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setAberta(true);
              }}
              onFocus={() => setAberta(true)}
              onBlur={() => setAberta(false)}
              onKeyDown={teclar}
            />
          </span>
        </Campo>
        {visivel && (
          <div className="sugestoes">
            {isFetching && <p role="status">Buscando…</p>}
            {error && <p role="alert">{error.message}</p>}
            {data?.length === 0 && <p>{props.vazio}</p>}
            <ul id={idLista} role="listbox" aria-label="Sugestões">
              {opcoes.map((item, i) => {
                const { titulo, detalhe, icone: Icone, imagem, quadrada } = props.mostrar(item);
                return (
                  <li
                    key={i}
                    id={`${idLista}-${i}`}
                    role="option"
                    aria-selected={i === ativo}
                    // Sem isto, o campo perderia o foco e a lista sumiria antes do clique.
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => escolher(item)}
                  >
                    {imagem ? <img src={imagem} alt="" className={quadrada ? "quadrada" : undefined} /> : <Icone aria-hidden="true" />}
                    <span>
                      {titulo}
                      <small>{detalhe}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
      {props.pronto && !texto && (
        <button
          type="button"
          onClick={() => {
            setTexto(props.pronto!);
            setAberta(true);
            campo.current?.focus();
          }}
        >
          <Search aria-hidden="true" />
          Procurar “{props.pronto}”
        </button>
      )}
      <small role="status">{props.rodape}</small>
    </div>
  );
}
