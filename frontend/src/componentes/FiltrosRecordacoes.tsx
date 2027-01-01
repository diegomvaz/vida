import { SlidersHorizontal, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { useSearchParams } from "react-router";

import { mesmoNome } from "../formato";
import { EMOJIS } from "../modulos/emojis";
import {
  CLASSIFICACOES,
  detalhesDoTipo,
  FAIXAS,
  iconeDoTipo,
  nomeGrupo,
  parametroDe,
  valoresDe,
} from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { useNomes } from "./nomes";
import { type Opcao, Selecao } from "./Selecao";

type Filtro = {
  nome: string;
  rotulo: string;
  /** O que a recordação tem nesta característica. */
  valores: (r: Recordacao) => string[];
  texto?: (valor: string) => string;
  /** Ordem fixa das opções; sem ela, vale a alfabética. */
  ordem?: string[];
  decrescente?: boolean;
};

const SEM_CLASSIFICACAO = "sem";
const SEM_REACAO = "sem";
const chaveDe = (texto: string) => texto.trim().toLocaleLowerCase("pt-BR");
const faixaDe = (valor: string) => {
  const n = Number(valor);
  return Object.keys(FAIXAS).find((faixa) => n <= FAIXAS[faixa].ate)!;
};

/** Com mais de um grupo, só as características que todos eles têm. */
function detalhesEmComum(tipos: string[]) {
  const [primeiro = {}, ...outros] = tipos.map(detalhesDoTipo);
  return Object.keys(primeiro)
    .filter((campo) => outros.every((d) => campo in d))
    // “Direção” no filme e “Autoria” no livro são o mesmo campo.
    .map((campo) => [campo, [...new Set([primeiro, ...outros].map((d) => d[campo]))].join(" ou ")]);
}

/** Os filtros ficam no endereço: dá para voltar, recarregar e chegar por um link já filtrado. */
export function useFiltrosRecordacoes(todas: Recordacao[]) {
  const [params, setParams] = useSearchParams();
  const { pessoas, locais } = useNomes();
  const tipos = params.getAll("tipo");
  const nomeEm = (itens: { id: string; nome: string }[]) => (id: string) =>
    itens.find((i) => i.id === id)?.nome ?? "";

  const algumaClassificada = todas.some((r) => r.classificacao);
  const reacoes = todas.flatMap((r) => r.emojis);

  const filtros: Filtro[] = [
    { nome: "ano", rotulo: "Ano", valores: (r) => [r.inicio.slice(0, 4)], decrescente: true },
    { nome: "pessoa", rotulo: "Pessoa", valores: (r) => r.pessoas, texto: nomeEm(pessoas) },
    { nome: "local", rotulo: "Local", valores: (r) => r.locais, texto: nomeEm(locais) },
    {
      nome: "classificacao",
      rotulo: "Classificação",
      // Só vira filtro depois que alguma recordação for classificada.
      valores: (r) => (algumaClassificada ? [r.classificacao || SEM_CLASSIFICACAO] : []),
      texto: (valor) => CLASSIFICACOES[valor]?.nome ?? "Sem classificação",
      ordem: [...Object.keys(CLASSIFICACOES), SEM_CLASSIFICACAO],
    },
    {
      nome: "reacao",
      rotulo: "Reação",
      valores: (r) => (r.emojis.length ? r.emojis : reacoes.length ? [SEM_REACAO] : []),
      texto: (valor) => (valor === SEM_REACAO ? "Sem reação" : [valor, EMOJIS[valor]].filter(Boolean).join(" ")),
      // Na ordem da lista de escolha; os que vieram do teclado ficam depois.
      ordem: [...new Set([...Object.keys(EMOJIS), ...reacoes, SEM_REACAO])],
    },
    ...detalhesEmComum(tipos).map(([campo, rotulo]): Filtro => {
      const comum = { nome: parametroDe(campo), rotulo };
      const valores = (r: Recordacao) => valoresDe(r.detalhes[campo]);
      if (campo === "valor")
        return {
          ...comum,
          valores: (r) => valores(r).map(faixaDe),
          texto: (faixa) => FAIXAS[faixa]?.nome ?? faixa,
          ordem: Object.keys(FAIXAS),
        };
      return { ...comum, valores, decrescente: campo === "ano" };
    }),
  ];
  const escolhidos = (f: Filtro) => params.getAll(f.nome);
  const ativos = filtros.filter((f) => escolhidos(f).length > 0);
  /** Dentro de um filtro, basta ter um dos escolhidos; entre filtros, precisa passar em todos. */
  const passa = (r: Recordacao, menos?: Filtro) =>
    (!tipos.length || tipos.includes(r.tipo)) &&
    ativos.every((f) => f === menos || f.valores(r).some((v) => escolhidos(f).some((e) => mesmoNome(v, e))));

  /** Só o que ainda dá resultado com os outros filtros, para nenhuma escolha cair no vazio. */
  function opcoes(f: Filtro): Opcao[] {
    const achadas = new Map<string, { valor: string; total: number }>();
    for (const r of todas.filter((r) => passa(r, f)))
      // Uma recordação conta uma vez só, mesmo que repita o valor com outra grafia.
      for (const [chave, valor] of new Map(f.valores(r).map((v) => [chaveDe(v), v]))) {
        const achada = achadas.get(chave);
        achadas.set(chave, { valor: achada?.valor ?? valor, total: (achada?.total ?? 0) + 1 });
      }
    for (const atual of escolhidos(f))
      if (!achadas.has(chaveDe(atual))) achadas.set(chaveDe(atual), { valor: atual, total: 0 });
    const texto = f.texto ?? ((v: string) => v);
    return [...achadas]
      .sort(([, a], [, b]) =>
        f.ordem
          ? f.ordem.indexOf(a.valor) - f.ordem.indexOf(b.valor)
          : texto(a.valor).localeCompare(texto(b.valor), "pt-BR", { numeric: true }) *
            (f.decrescente ? -1 : 1),
      )
      .map(([id, { valor, total }]) => ({ id, nome: `${texto(valor)} (${total})` }));
  }

  /** Marca ou desmarca um valor. */
  function alternar(nome: string, valor: string) {
    // Lido na hora: em toques seguidos, `params` ainda pode ser o de antes do primeiro.
    const p = new URLSearchParams(window.location.search);
    const antes = p.getAll(nome);
    const depois = antes.filter((v) => !mesmoNome(v, valor));
    if (depois.length === antes.length) depois.push(valor);
    p.delete(nome);
    for (const v of depois) p.append(nome, v);
    if (nome === "tipo") {
      // As características são de cada grupo; os outros filtros valem para todos.
      const valem = detalhesEmComum(depois).map(([campo]) => parametroDe(campo));
      for (const chave of [...p.keys()])
        if (chave.startsWith(parametroDe("")) && !valem.includes(chave)) p.delete(chave);
    }
    setParams(p, { replace: true });
  }
  const limpar = () => setParams({}, { replace: true });
  const textoDe = (f: Filtro, escolhido: string) => {
    // Mostra a grafia guardada, e não a do endereço.
    const valor = todas.flatMap(f.valores).find((v) => mesmoNome(v, escolhido)) ?? escolhido;
    return f.texto?.(valor) || valor;
  };

  return {
    tipos,
    filtros,
    ativos,
    visiveis: todas.filter((r) => passa(r)),
    escolhidos,
    opcoes,
    textoDe,
    alternar,
    limpar,
  };
}

export function FiltrosRecordacoes(props: {
  todas: Recordacao[];
  filtro: ReturnType<typeof useFiltrosRecordacoes>;
  /** O que fica à direita, na mesma linha. */
  children?: ReactNode;
}) {
  const { todas, filtro } = props;
  const [aberto, setAberto] = useState(false);
  const idPainel = useId();
  const contagem = new Map<string, number>();
  for (const r of todas) contagem.set(r.tipo, (contagem.get(r.tipo) ?? 0) + 1);
  // Os mais usados primeiro; no empate, em ordem alfabética.
  const grupos = [...new Set([...contagem.keys(), ...filtro.tipos])].sort(
    (a, b) =>
      (contagem.get(b) ?? 0) - (contagem.get(a) ?? 0) || nomeGrupo(a).localeCompare(nomeGrupo(b), "pt-BR"),
  );
  const Icone = filtro.tipos.length === 1 ? iconeDoTipo(filtro.tipos[0]) : null;
  const marcados = filtro.ativos.flatMap((f) => filtro.escolhidos(f).map((valor) => ({ f, valor })));
  const comOpcoes = filtro.filtros
    .map((f) => ({ f, opcoes: filtro.opcoes(f) }))
    .filter(({ opcoes }) => opcoes.length > 0);

  return (
    <div className="pilha filtros">
      <div className="ferramentas">
        <div className="grupo-escolhido">
          <Selecao
            varios
            rotulo="Grupo"
            opcoes={grupos.map((t) => {
              const Figura = iconeDoTipo(t);
              return {
                id: t,
                nome: `${nomeGrupo(t)} (${contagem.get(t) ?? 0})`,
                figura: <Figura aria-hidden="true" />,
              };
            })}
            escolhidas={filtro.tipos}
            resumo={
              <>
                {Icone && <Icone aria-hidden="true" />}
                <span>
                  {filtro.tipos.length
                    ? filtro.tipos.map(nomeGrupo).join(", ")
                    : `Todos os grupos (${todas.length})`}
                </span>
              </>
            }
            aoEscolher={(t) => filtro.alternar("tipo", t)}
          />
        </div>
        <button aria-expanded={aberto} aria-controls={idPainel} onClick={() => setAberto(!aberto)}>
          <SlidersHorizontal aria-hidden="true" />
          Filtros{marcados.length > 0 && ` (${marcados.length})`}
        </button>
        {(marcados.length > 0 || filtro.tipos.length > 0) && (
          <button onClick={filtro.limpar}>
            <X aria-hidden="true" />
            Limpar filtros
          </button>
        )}
        <span className="empurra">{props.children}</span>
      </div>
      <div id={idPainel} hidden={!aberto} className="painel recheio painel-filtros">
        {comOpcoes.map(({ f, opcoes }) => (
          <Selecao
            key={f.nome}
            varios
            rotulo={f.rotulo}
            opcoes={opcoes}
            escolhidas={filtro.escolhidos(f).map(chaveDe)}
            resumo={
              <span>
                {filtro.escolhidos(f).map((v) => filtro.textoDe(f, v)).join(", ") || "Tudo"}
              </span>
            }
            aoEscolher={(valor) => filtro.alternar(f.nome, valor)}
          />
        ))}
      </div>
      {marcados.length > 0 && (
        <div className="linha">
          {marcados.map(({ f, valor }) => (
            <button
              key={`${f.nome} ${valor}`}
              className="ficha"
              aria-label={`Tirar o filtro ${f.rotulo}: ${filtro.textoDe(f, valor)}`}
              onClick={() => filtro.alternar(f.nome, valor)}
            >
              {f.rotulo}: {filtro.textoDe(f, valor)} ×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
