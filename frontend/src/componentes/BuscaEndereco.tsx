import { useQuery } from "@tanstack/react-query";
import { MapPin, Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { api } from "../api";
import { Campo } from "./base";

export type Endereco = {
  nome: string;
  categoria: string;
  endereco: string;
  bairro: string;
  cidade: string;
  estado: string;
  pais: string;
  pais_codigo: string;
  latitude: number | null;
  longitude: number | null;
  aproximado: boolean;
};

const PAISES = new Intl.DisplayNames("pt-BR", { type: "region" });
/** O mapa escreve o país na língua dele; “Italia” vira “Itália”. */
function paisEmPortugues(e: Endereco) {
  try {
    return (e.pais_codigo && PAISES.of(e.pais_codigo)) || e.pais;
  } catch {
    return e.pais;
  }
}

const titulo = (e: Endereco) => e.nome || e.endereco || e.cidade;
const resto = (e: Endereco) =>
  [
    e.nome && e.endereco,
    e.bairro,
    e.cidade !== titulo(e) && e.cidade,
    e.estado !== e.cidade && e.estado,
    e.pais_codigo !== "BR" && paisEmPortugues(e),
  ]
    .filter(Boolean)
    .join(", ");

export function BuscaEndereco(props: {
  sugestao: string;
  aoEscolher: (endereco: Endereco) => void;
}) {
  const idLista = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    // Espera uma pausa na digitação para não disparar uma busca por letra.
    const espera = window.setTimeout(() => {
      setTermo(texto.trim());
      setAtivo(-1);
    }, 400);
    return () => window.clearTimeout(espera);
  }, [texto]);

  const valido = termo.length >= 3;
  const { data, error, isFetching } = useQuery<Endereco[]>({
    queryKey: ["enderecos", termo],
    queryFn: () => api("enderecos", "POST", { q: termo }),
    enabled: valido && aberta,
    staleTime: Infinity,
    retry: false,
  });
  const mostrar = aberta && valido;
  const opcoes = mostrar ? (data ?? []) : [];

  function escolher(e: Endereco) {
    props.aoEscolher({ ...e, pais: paisEmPortugues(e) });
    setAviso(
      e.latitude === null
        ? "Achei o endereço, mas não o ponto. Toque no mapa para marcar."
        : e.aproximado
          ? "Achei a rua, mas não o número exato: confira e ajuste o ponto no mapa."
          : "Endereço preenchido e ponto marcado no mapa.",
    );
    setTexto("");
    setAberta(false);
  }

  function teclar(e: KeyboardEvent) {
    if (e.key === "Enter") {
      // Nunca salva o formulário a partir da busca.
      e.preventDefault();
      const opcao = opcoes[ativo] ?? (opcoes.length === 1 ? opcoes[0] : undefined);
      if (opcao) escolher(opcao);
    } else if (e.key === "Escape" && mostrar) {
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
        <Campo rotulo="Buscar lugar, endereço ou CEP">
          <span className="com-lupa">
            <Search aria-hidden="true" />
            <input
              ref={campo}
              type="text"
              role="combobox"
              aria-expanded={mostrar}
              aria-controls={idLista}
              aria-autocomplete="list"
              aria-activedescendant={ativo >= 0 ? `${idLista}-${ativo}` : undefined}
              autoComplete="off"
              data-foco
              maxLength={200}
              placeholder="Ex.: Rua Augusta 500, São Paulo"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setAberta(true);
                setAviso("");
              }}
              onFocus={() => setAberta(true)}
              onBlur={() => setAberta(false)}
              onKeyDown={teclar}
            />
          </span>
        </Campo>
        {mostrar && (
          <div className="sugestoes">
            {isFetching && <p role="status">Buscando…</p>}
            {error && <p role="alert">{error.message}</p>}
            {data?.length === 0 && <p>Nada encontrado. Tente incluir a cidade.</p>}
            <ul id={idLista} role="listbox" aria-label="Sugestões">
              {opcoes.map((e, i) => (
                <li
                  key={i}
                  id={`${idLista}-${i}`}
                  role="option"
                  aria-selected={i === ativo}
                  // Sem isto, o campo perderia o foco e a lista sumiria antes do clique.
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => escolher(e)}
                >
                  <MapPin aria-hidden="true" />
                  <span>
                    {titulo(e)}
                    <small>{resto(e)}</small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {aviso ? (
        <small role="status">{aviso}</small>
      ) : props.sugestao && !texto ? (
        <button
          type="button"
          onClick={() => {
            setTexto(props.sugestao);
            setAberta(true);
            campo.current?.focus();
          }}
        >
          <Search aria-hidden="true" />
          Procurar “{props.sugestao}”
        </button>
      ) : (
        <small>O texto digitado aqui vai a um serviço público de mapas. Se preferir, só preencha abaixo.</small>
      )}
    </div>
  );
}
