import { useId, useState } from "react";

import { mesmoNome } from "../formato";
import { Campo } from "./base";

type Sugestao = { nome: string; detalhe?: string };

/** Campo em que se acrescentam vários itens, um a um, cada qual com seu botão de remover. */
export function Etiquetas(props: {
  rotulo: string;
  exemplo: string;
  valores: string[];
  sugestoes: Sugestao[];
  aoAcrescentar: (nomes: string[]) => void;
  aoRemover: (indice: number) => void;
  maximo?: number;
  /** A vírgula separa os itens. Não serve para nomes de lugares, que podem ter vírgula. */
  virgula?: boolean;
}) {
  const { valores, sugestoes, maximo = 200 } = props;
  const idLista = useId();
  const [texto, setTexto] = useState("");

  function acrescentar(nomes: string[]) {
    const novos: string[] = [];
    for (const nome of nomes.map((n) => n.trim().slice(0, maximo)))
      if (nome && ![...valores, ...novos].some((v) => mesmoNome(v, nome))) novos.push(nome);
    if (novos.length) props.aoAcrescentar(novos);
  }
  function concluir() {
    setTexto("");
    acrescentar([texto]);
  }

  return (
    <Campo rotulo={props.rotulo}>
      <input
        list={idLista}
        // Com vírgula, dá para colar vários de uma vez.
        maxLength={props.virgula ? undefined : maximo}
        placeholder={props.exemplo}
        value={texto}
        onChange={(e) => {
          const digitado = e.target.value;
          // Inclui na hora só o que foi escolhido na lista; digitar “Ana” pode virar “Ana Paula”.
          const { inputType } = e.nativeEvent as InputEvent;
          const escolhido = !inputType || inputType === "insertReplacementText";
          if (escolhido && sugestoes.some((s) => s.nome === digitado)) {
            setTexto("");
            acrescentar([digitado]);
          } else if (props.virgula && digitado.includes(",")) {
            const partes = digitado.split(",");
            setTexto(partes.pop()!.trimStart());
            acrescentar(partes);
          } else setTexto(digitado);
        }}
        onBlur={concluir}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            concluir();
          }
        }}
      />
      <datalist id={idLista}>
        {sugestoes
          .filter((s) => !valores.some((v) => mesmoNome(v, s.nome)))
          .map((s, i) => (
            <option key={i} value={s.nome}>
              {s.detalhe}
            </option>
          ))}
      </datalist>
      {valores.length > 0 && (
        <span className="linha">
          {valores.map((nome, i) => (
            <button
              key={i}
              type="button"
              className="ficha"
              aria-label={`Remover ${nome}`}
              onClick={(e) => {
                e.preventDefault();
                props.aoRemover(i);
              }}
            >
              {nome} ×
            </button>
          ))}
        </span>
      )}
    </Campo>
  );
}
