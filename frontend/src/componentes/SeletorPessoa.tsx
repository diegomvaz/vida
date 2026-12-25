import { useQuery } from "@tanstack/react-query";

import type { Pessoa } from "../tipos";

/** Campo de texto com sugestões. Um nome novo é cadastrado ao salvar o formulário. */
export function SeletorPessoa(props: { valor: string; aoMudar: (nome: string) => void }) {
  const pessoas = useQuery<Pessoa[]>({ queryKey: ["pessoas"] }).data ?? [];
  const nova =
    props.valor.trim() !== "" && !pessoas.some((p) => mesmoNome(p.nome, props.valor));
  return (
    <>
      <input
        list="pessoas"
        maxLength={200}
        value={props.valor}
        onChange={(e) => props.aoMudar(e.target.value)}
      />
      <datalist id="pessoas">
        {pessoas.map((p) => (
          <option key={p.id} value={p.nome} />
        ))}
      </datalist>
      {nova && <small>“{props.valor.trim()}” será cadastrada em Pessoas.</small>}
    </>
  );
}

export const mesmoNome = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");
