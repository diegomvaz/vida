import { useQuery } from "@tanstack/react-query";
import { useId } from "react";

import { mesmoNome } from "../formato";
import { detalhesDoTipo, ehTag, emBotoes, exemploDe, SUGESTOES, valoresDe, valoresUsados } from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { Campo } from "./base";
import { Etiquetas } from "./Etiquetas";
import type { Dados, Mudar } from "./FormRegistro";

/** As características do tipo escolhido, sugerindo o que já foi usado em outras recordações. */
export function DetalhesRecordacao({ dados, mudar }: { dados: Dados; mudar: Mudar }) {
  const todas = useQuery<Recordacao[]>({ queryKey: ["recordacoes"] }).data ?? [];
  return (
    <div className="dupla">
      {Object.entries(detalhesDoTipo(dados.tipo)).map(([campo, rotulo]) => {
        const prontas = SUGESTOES[campo] ?? [];
        const usados = [
          ...prontas,
          ...valoresUsados(todas, campo).filter((v) => !prontas.some((p) => mesmoNome(p, v))),
        ];
        // Parte do que está no formulário na hora: outro campo pode ter mudado no mesmo instante.
        const definir = (novo: (atual: string[]) => string | string[]) =>
          mudar((d) => ({ detalhes: { ...d.detalhes, [campo]: novo(valoresDe(d.detalhes?.[campo])) } }));
        if (emBotoes(campo)) {
          const valores = valoresDe(dados.detalhes?.[campo]);
          // O que acabou de ser escrito já entra como botão marcado.
          const opcoes = [...usados, ...valores.filter((v) => !usados.includes(v))];
          return (
            <div key={campo} className="inteira">
              <Etiquetas
                rotulo={`${rotulo} (opcional, pode ser mais de um)`}
                exemplo={exemploDe(campo)}
                maximo={100}
                virgula
                valores={[]}
                sugestoes={[]}
                aoAcrescentar={(nomes) =>
                  definir((v) => [
                    ...new Set([...v, ...nomes.map((n) => opcoes.find((o) => mesmoNome(o, n)) ?? n)]),
                  ])
                }
                aoRemover={() => {}}
              />
              {opcoes.length > 0 && (
                <div className="linha" role="group" aria-label={`${rotulo}: já usados`}>
                  {opcoes.map((nome) => (
                    <button
                      key={nome}
                      type="button"
                      className="opcao"
                      aria-pressed={valores.includes(nome)}
                      onClick={() =>
                        definir((v) => (v.includes(nome) ? v.filter((x) => x !== nome) : [...v, nome]))
                      }
                    >
                      {nome}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        }
        if (ehTag(campo))
          return (
            <Etiquetas
              key={campo}
              rotulo={rotulo}
              exemplo="Adicionar"
              maximo={100}
              virgula
              valores={valoresDe(dados.detalhes?.[campo])}
              sugestoes={usados.map((nome) => ({ nome }))}
              // Reaproveita a grafia já usada, para “Drama” e “drama” não virarem duas tags.
              aoAcrescentar={(nomes) =>
                definir((v) => [...v, ...nomes.map((n) => usados.find((u) => mesmoNome(u, n)) ?? n)])
              }
              aoRemover={(i) => definir((v) => v.filter((_, j) => j !== i))}
            />
          );
        return (
          <Texto
            key={campo}
            campo={campo}
            rotulo={rotulo}
            valor={dados.detalhes?.[campo] ?? ""}
            sugestoes={usados}
            aoMudar={(texto) => definir(() => texto)}
          />
        );
      })}
    </div>
  );
}

function Texto(props: {
  campo: string;
  rotulo: string;
  valor: string;
  sugestoes: string[];
  aoMudar: (texto: string) => void;
}) {
  const idLista = useId();
  const comuns = {
    value: props.valor,
    onChange: (e: { target: HTMLInputElement }) => props.aoMudar(e.target.value),
  };
  if (props.campo === "valor")
    return (
      <Campo rotulo={`${props.rotulo} (R$)`}>
        <input type="number" inputMode="decimal" min={0} max={999999999} step={0.01} {...comuns} />
      </Campo>
    );
  if (props.campo === "ano")
    return (
      <Campo rotulo={props.rotulo}>
        <input inputMode="numeric" maxLength={9} {...comuns} />
      </Campo>
    );
  return (
    <Campo rotulo={props.rotulo}>
      <input list={idLista} maxLength={200} {...comuns} />
      <datalist id={idLista}>
        {props.sugestoes.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </Campo>
  );
}
