import { SlidersHorizontal } from "lucide-react";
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
  TIPOS,
  valoresDe,
} from "../modulos/recordacoes-tipos";
import type { Recordacao } from "../tipos";
import { Campo } from "./base";
import { useNomes } from "./nomes";

type Opcao = [valor: string, texto: string];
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

/** Os filtros ficam no endereço: dá para voltar, recarregar e chegar por um link já filtrado. */
export function useFiltrosRecordacoes(todas: Recordacao[]) {
  const [params, setParams] = useSearchParams();
  const { pessoas, locais } = useNomes();
  const tipo = params.get("tipo") ?? "";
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
    ...Object.entries(detalhesDoTipo(tipo)).map(([campo, rotulo]): Filtro => {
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
  const ativos = filtros.filter((f) => params.get(f.nome));
  const passa = (r: Recordacao, menos?: Filtro) =>
    (!tipo || r.tipo === tipo) &&
    ativos.every((f) => f === menos || f.valores(r).some((v) => mesmoNome(v, params.get(f.nome)!)));

  /** Só o que ainda dá resultado com os outros filtros, para nenhuma escolha cair no vazio. */
  function opcoes(f: Filtro): Opcao[] {
    const achadas = new Map<string, { valor: string; total: number }>();
    for (const r of todas.filter((r) => passa(r, f)))
      // Uma recordação conta uma vez só, mesmo que repita o valor com outra grafia.
      for (const [chave, valor] of new Map(f.valores(r).map((v) => [chaveDe(v), v]))) {
        const achada = achadas.get(chave);
        achadas.set(chave, { valor: achada?.valor ?? valor, total: (achada?.total ?? 0) + 1 });
      }
    const atual = params.get(f.nome);
    if (atual && !achadas.has(chaveDe(atual))) achadas.set(chaveDe(atual), { valor: atual, total: 0 });
    const texto = f.texto ?? ((v: string) => v);
    return [...achadas]
      .sort(([, a], [, b]) =>
        f.ordem
          ? f.ordem.indexOf(a.valor) - f.ordem.indexOf(b.valor)
          : texto(a.valor).localeCompare(texto(b.valor), "pt-BR", { numeric: true }) *
            (f.decrescente ? -1 : 1),
      )
      .map(([chave, { valor, total }]) => [chave, `${texto(valor)} (${total})`]);
  }

  const mudar = (nome: string, valor: string) =>
    setParams(
      (p) => {
        if (valor) p.set(nome, valor);
        else p.delete(nome);
        // As características são de cada grupo; os outros filtros valem para todos.
        if (nome === "tipo")
          for (const chave of [...p.keys()]) if (chave.startsWith(parametroDe(""))) p.delete(chave);
        return p;
      },
      { replace: true },
    );
  const limpar = () => setParams(tipo ? { tipo } : {}, { replace: true });
  const textoAtivo = (f: Filtro) => {
    const atual = params.get(f.nome)!;
    // Mostra a grafia guardada, e não a do endereço.
    const valor = todas.flatMap(f.valores).find((v) => mesmoNome(v, atual)) ?? atual;
    return f.texto?.(valor) || valor;
  };

  return {
    tipo,
    filtros,
    ativos,
    visiveis: todas.filter((r) => passa(r)),
    valor: (f: Filtro) => chaveDe(params.get(f.nome) ?? ""),
    opcoes,
    textoAtivo,
    mudar,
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
  // Os grupos conhecidos na ordem do cadastro e, no fim, os criados à mão.
  const grupos = [...new Set([...Object.keys(TIPOS), ...contagem.keys(), filtro.tipo])].filter(
    (t) => t && (contagem.has(t) || t === filtro.tipo),
  );
  const Icone = filtro.tipo ? iconeDoTipo(filtro.tipo) : null;
  const comOpcoes = filtro.filtros
    .map((f) => ({ f, opcoes: filtro.opcoes(f) }))
    .filter(({ opcoes }) => opcoes.length > 0);

  return (
    <div className="pilha filtros">
      <div className="ferramentas">
        <span className="grupo-escolhido">
          {Icone && <Icone aria-hidden="true" />}
          <select
            aria-label="Grupo"
            value={filtro.tipo}
            onChange={(e) => filtro.mudar("tipo", e.target.value)}
          >
            <option value="">Todos os grupos ({todas.length})</option>
            {grupos.map((t) => (
              <option key={t} value={t}>
                {nomeGrupo(t)} ({contagem.get(t) ?? 0})
              </option>
            ))}
          </select>
        </span>
        <button aria-expanded={aberto} aria-controls={idPainel} onClick={() => setAberto(!aberto)}>
          <SlidersHorizontal aria-hidden="true" />
          Filtros{filtro.ativos.length > 0 && ` (${filtro.ativos.length})`}
        </button>
        <span className="empurra">{props.children}</span>
      </div>
      <div id={idPainel} hidden={!aberto} className="painel recheio painel-filtros">
        {comOpcoes.map(({ f, opcoes }) => (
          <Campo key={f.nome} rotulo={f.rotulo}>
            <select value={filtro.valor(f)} onChange={(e) => filtro.mudar(f.nome, e.target.value)}>
              <option value="">Tudo</option>
              {opcoes.map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          </Campo>
        ))}
        {!filtro.tipo && (
          <small>Escolha um grupo para filtrar também pelas características dele, como gênero ou artista.</small>
        )}
      </div>
      {filtro.ativos.length > 0 && (
        <div className="linha">
          {filtro.ativos.map((f) => (
            <button
              key={f.nome}
              className="ficha"
              aria-label={`Tirar o filtro ${f.rotulo}: ${filtro.textoAtivo(f)}`}
              onClick={() => filtro.mudar(f.nome, "")}
            >
              {f.rotulo}: {filtro.textoAtivo(f)} ×
            </button>
          ))}
          <button className="discreto" onClick={filtro.limpar}>
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}
