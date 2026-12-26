import { useMutation, useQuery } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { api, atualizarDados, consultas } from "../api";
import { BotaoExcluir, Campo, Erro, useAviso } from "./base";
import { dataCurta, mesmoNome } from "../formato";

// Os formulários são descritos por dados e servem a todos os módulos.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Dados = Record<string, any>;
type Mudar = (parte: Dados) => void;

type Comum = {
  nome: string;
  rotulo: string;
  obrigatorio?: boolean;
  /** Ocupa meia largura, ao lado do próximo. */
  meia?: boolean;
  foco?: boolean;
  mostrar?: (dados: Dados) => boolean;
};
export type CampoDef = Comum &
  (
    | { tipo?: "texto" | "url"; maximo?: number; sugestoes?: string[]; mapa?: Record<string, string> }
    | { tipo: "longo"; linhas?: number }
    | { tipo: "numero"; min?: number; max?: number; passo?: number | "any" }
    | { tipo: "data" | "datahora" | "caixa" | "escala" }
    | { tipo: "opcoes"; opcoes: Record<string, string> }
    | { tipo: "ref" | "refs"; rota: string; criar?: boolean; emLista?: boolean; exceto?: string; criarCom?: Dados | ((dados: Dados) => Dados) }
    | { tipo: "livre"; chaves?: string[]; render: (dados: Dados, mudar: Mudar) => ReactNode }
  );

type Item = {
  id: string;
  nome?: string;
  titulo?: string;
  // Consultas não têm nome: aparecem pelo profissional, especialidade e data.
  profissional_nome?: string;
  especialidade?: string;
  data_hora?: string;
  bairro?: string;
  cidade?: string;
};
/** Ajuda a distinguir locais de nome parecido na lista de sugestões. */
const detalheDe = (i: Item) => [i.bairro, i.cidade].filter(Boolean).join(", ") || undefined;
export type Referencia = string | { novo: string };
const rotuloDe = (i: Item) =>
  i.nome ??
  i.titulo ??
  (i.profissional_nome
    ? [i.profissional_nome, i.especialidade, dataCurta(i.data_hora!.slice(0, 10))]
        .filter(Boolean)
        .join(", ")
    : "");

async function idPorNome(rota: string, nome: string, criarCom: Dados = {}): Promise<string> {
  const itens = await consultas.fetchQuery<Item[]>({ queryKey: [rota], staleTime: 0 });
  const existente = itens.find((i) => mesmoNome(rotuloDe(i), nome));
  if (existente) return existente.id;
  const dados: Dados = { ...criarCom, nome: nome.trim() };
  if (rota === "profissionais") dados.pessoa = await idPorNome("pessoas", nome, { vinculo: "profissional" });
  return (await api<Item>(rota, "POST", dados)).id;
}

export const resolver = (campo: CampoRef, r: Referencia | null, dados: Dados = {}) =>
  r && typeof r === "object"
    ? idPorNome(
        campo.rota,
        r.novo,
        typeof campo.criarCom === "function" ? campo.criarCom(dados) : campo.criarCom,
      )
    : r;

export function FormRegistro<T extends { id: string }>(props: {
  rota: string;
  id?: string;
  campos: CampoDef[];
  inicial: Dados;
  preparar?: (dados: Dados) => Dados;
  aoSalvar: (registro: T) => void;
  aoExcluir?: () => void;
  botao?: string;
}) {
  const { rota, id, campos } = props;
  const avisar = useAviso();
  const formulario = useRef<HTMLFormElement>(null);
  const [dados, setDados] = useState<Dados>(props.inicial);
  const mudar: Mudar = (parte) => setDados((d) => ({ ...d, ...parte }));

  useEffect(() => {
    formulario.current?.querySelector<HTMLElement>("[data-foco]")?.focus();
  }, []);

  const salvar = useMutation({
    mutationFn: async () => {
      // Ao criar vai tudo (inclusive o curso, por exemplo); ao editar, só o que está no formulário.
      const chaves = id
        ? campos.flatMap((c) => (c.tipo === "livre" ? (c.chaves ?? [c.nome]) : [c.nome]))
        : Object.keys(dados);
      const envio: Dados = {};
      for (const chave of chaves) if (dados[chave] !== undefined) envio[chave] = dados[chave];
      for (const c of campos) {
        if (c.tipo === "ref") envio[c.nome] = await resolver(c, dados[c.nome] ?? null, dados);
        if (c.tipo === "refs") {
          const ids: (string | null)[] = [];
          for (const r of dados[c.nome] ?? []) ids.push(await resolver(c, r, dados));
          envio[c.nome] = [...new Set(ids)];
        }
      }
      return api<T>(
        id ? `${rota}/${id}` : rota,
        id ? "PATCH" : "POST",
        props.preparar ? props.preparar(envio) : envio,
      );
    },
    onSuccess: (registro) => {
      atualizarDados();
      avisar({ texto: "Salvo." });
      props.aoSalvar(registro);
    },
  });
  const excluir = useMutation({
    mutationFn: () => api(`${rota}/${id}`, "DELETE"),
    onSuccess: () => {
      props.aoExcluir?.();
      consultas.removeQueries({ queryKey: [rota, id] });
      atualizarDados();
      avisar({ texto: "Excluído." });
    },
  });

  return (
    <form
      ref={formulario}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!salvar.isPending) salvar.mutate();
      }}
    >
      <div className="campos">
        {campos
          .filter((c) => !c.mostrar || c.mostrar(dados))
          .map((c) => (
            <div key={c.nome} className={c.meia ? (c.tipo === "datahora" ? "meia larga" : "meia") : undefined}>
              <Entrada campo={c} dados={dados} mudar={mudar} />
            </div>
          ))}
      </div>
      <Erro>{salvar.error?.message ?? excluir.error?.message}</Erro>
      <div className="form-acoes">
        <button className="principal" disabled={salvar.isPending || excluir.isPending}>
          {props.botao ?? "Salvar"}
        </button>
        {id && props.aoExcluir && <BotaoExcluir aoConfirmar={() => excluir.mutate()} />}
      </div>
    </form>
  );
}

function Entrada({ campo: c, dados, mudar }: { campo: CampoDef; dados: Dados; mudar: Mudar }) {
  const idLista = useId();
  const valor = dados[c.nome];
  const definir = (novo: unknown) => mudar({ [c.nome]: novo });
  const comuns = { required: c.obrigatorio, "data-foco": c.foco ? true : undefined };

  switch (c.tipo) {
    case "livre":
      return <>{c.render(dados, mudar)}</>;
    case "caixa":
      return (
        <label className="caixa">
          <input type="checkbox" checked={!!valor} onChange={(e) => definir(e.target.checked)} />
          {c.rotulo}
        </label>
      );
    case "escala":
      return (
        <fieldset>
          <legend>{c.rotulo}</legend>
          <div className="linha">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className="opcao"
                aria-pressed={valor === n}
                onClick={() => definir(valor === n ? null : n)}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>
      );
    case "refs":
      return c.criar ? (
        <VariosComCriacao campo={c} valor={valor ?? []} aoMudar={definir} />
      ) : (
        <VariosDaLista campo={c} valor={valor ?? []} aoMudar={definir} />
      );
    case "ref":
      return c.criar ? (
        <UmComCriacao campo={c} valor={valor ?? null} aoMudar={definir} />
      ) : (
        <UmDaLista campo={c} valor={valor ?? null} aoMudar={definir} />
      );
    case "longo":
      return (
        <Campo rotulo={c.rotulo}>
          <textarea
            {...comuns}
            rows={c.linhas ?? 3}
            value={valor ?? ""}
            onChange={(e) => definir(e.target.value)}
          />
        </Campo>
      );
    case "opcoes":
      return (
        <Campo rotulo={c.rotulo}>
          <select {...comuns} value={valor ?? ""} onChange={(e) => definir(e.target.value)}>
            {Object.entries(c.opcoes).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
              </option>
            ))}
          </select>
        </Campo>
      );
    case "numero":
      return (
        <Campo rotulo={c.rotulo}>
          <input
            {...comuns}
            type="number"
            inputMode="decimal"
            min={c.min ?? 0}
            max={c.max}
            step={c.passo ?? 1}
            value={valor ?? ""}
            onChange={(e) => definir(e.target.value === "" ? null : e.target.value)}
          />
        </Campo>
      );
    case "data":
    case "datahora":
      return (
        <Campo rotulo={c.rotulo}>
          <input
            {...comuns}
            type={c.tipo === "data" ? "date" : "datetime-local"}
            value={(valor ?? "").slice(0, c.tipo === "data" ? 10 : 16)}
            onChange={(e) => definir(e.target.value || null)}
          />
        </Campo>
      );
    default: {
      const mapa = c.mapa ?? {};
      const sugestoes = [...new Set([...Object.values(mapa), ...(c.sugestoes ?? [])])];
      return (
        <Campo rotulo={c.rotulo}>
          <input
            {...comuns}
            type={c.tipo === "url" ? "url" : "text"}
            placeholder={c.tipo === "url" ? "https://" : undefined}
            maxLength={c.maximo ?? (c.tipo === "url" ? 500 : 200)}
            list={sugestoes.length ? idLista : undefined}
            value={mapa[valor] ?? valor ?? ""}
            onChange={(e) => {
              const texto = e.target.value;
              definir(Object.keys(mapa).find((k) => mapa[k] === texto) ?? texto);
            }}
          />
          {sugestoes.length > 0 && (
            <datalist id={idLista}>
              {sugestoes.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </Campo>
      );
    }
  }
}

export type CampoRef = Extract<CampoDef, { rota: string }>;
type PropsRef<V> = { campo: CampoRef; valor: V; aoMudar: (v: V) => void };

function useItens({ rota, exceto }: CampoRef) {
  const itens = useQuery<Item[]>({ queryKey: [rota] }).data ?? [];
  return itens.filter((i) => i.id !== exceto);
}

function UmDaLista({ campo, valor, aoMudar }: PropsRef<string | null>) {
  const itens = useItens(campo);
  if (!itens.length && !campo.obrigatorio) return null;
  return (
    <Campo rotulo={campo.rotulo}>
      <select
        required={campo.obrigatorio}
        value={valor ?? ""}
        onChange={(e) => aoMudar(e.target.value || null)}
      >
        <option value="">{campo.obrigatorio ? "Escolha" : "Nenhum"}</option>
        {itens.map((i) => (
          <option key={i.id} value={i.id}>
            {rotuloDe(i)}
          </option>
        ))}
      </select>
    </Campo>
  );
}

function VariosDaLista({ campo, valor, aoMudar }: PropsRef<string[]>) {
  const itens = useItens(campo);
  if (!itens.length) return null;
  if (campo.emLista)
    return (
      <Campo rotulo={campo.rotulo}>
        <select value="" onChange={(e) => aoMudar([...valor, e.target.value])}>
          <option value="">{valor.length ? "Ligar a mais uma" : "Nenhuma"}</option>
          {itens
            .filter((i) => !valor.includes(i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {rotuloDe(i)}
              </option>
            ))}
        </select>
        {valor.length > 0 && (
          <span className="linha">
            {itens
              .filter((i) => valor.includes(i.id))
              .map((i) => (
                <button
                  key={i.id}
                  type="button"
                  className="ficha"
                  aria-label={`Desligar de ${rotuloDe(i)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    aoMudar(valor.filter((v) => v !== i.id));
                  }}
                >
                  {rotuloDe(i)} ×
                </button>
              ))}
          </span>
        )}
      </Campo>
    );
  return (
    <fieldset>
      <legend>{campo.rotulo}</legend>
      <div className="linha">
        {itens.map((i) => {
          const marcado = valor.includes(i.id);
          return (
            <button
              key={i.id}
              type="button"
              className="opcao"
              aria-pressed={marcado}
              onClick={() => aoMudar(marcado ? valor.filter((v) => v !== i.id) : [...valor, i.id])}
            >
              {rotuloDe(i)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function UmComCriacao({ campo, valor, aoMudar }: PropsRef<Referencia | null>) {
  const idLista = useId();
  const itens = useItens(campo);
  const texto =
    valor && typeof valor === "object"
      ? valor.novo
      : rotuloDe(itens.find((i) => i.id === valor) ?? { id: "" });
  const novo = valor !== null && typeof valor === "object" && valor.novo.trim() !== "";
  return (
    <Campo rotulo={campo.rotulo}>
      <input
        list={idLista}
        required={campo.obrigatorio}
        maxLength={200}
        data-foco={campo.foco ? true : undefined}
        value={texto}
        onChange={(e) => {
          const nome = e.target.value;
          // Só troca pelo item quando a grafia é idêntica, para não atrapalhar a digitação.
          const item = itens.find((i) => rotuloDe(i) === nome);
          aoMudar(item ? item.id : nome.trim() ? { novo: nome } : null);
        }}
      />
      <datalist id={idLista}>
        {itens.map((i) => (
          <option key={i.id} value={rotuloDe(i)}>
            {detalheDe(i)}
          </option>
        ))}
      </datalist>
      {novo && !itens.some((i) => mesmoNome(rotuloDe(i), texto)) && (
        <small>Será cadastrado ao salvar.</small>
      )}
    </Campo>
  );
}

export function VariosComCriacao({ campo, valor, aoMudar }: PropsRef<Referencia[]>) {
  const idLista = useId();
  const itens = useItens(campo);
  const [texto, setTexto] = useState("");
  const nomeDe = (r: Referencia) =>
    typeof r === "object" ? r.novo : rotuloDe(itens.find((i) => i.id === r) ?? { id: "" });

  function acrescentar(nome: string) {
    setTexto("");
    if (!nome.trim() || valor.some((r) => mesmoNome(nomeDe(r), nome))) return;
    const item = itens.find((i) => mesmoNome(rotuloDe(i), nome));
    aoMudar([...valor, item ? item.id : { novo: nome.trim() }]);
  }

  return (
    <Campo rotulo={campo.rotulo}>
      <input
        list={idLista}
        maxLength={200}
        placeholder="Digite um nome e tecle Enter"
        value={texto}
        onChange={(e) => {
          const nome = e.target.value;
          // Inclui na hora só o que foi escolhido na lista; digitar “Ana” pode virar “Ana Paula”.
          const { inputType } = e.nativeEvent as InputEvent;
          const escolhido = !inputType || inputType === "insertReplacementText";
          if (escolhido && itens.some((i) => rotuloDe(i) === nome)) acrescentar(nome);
          else setTexto(nome);
        }}
        onBlur={() => acrescentar(texto)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            acrescentar(texto);
          }
        }}
      />
      <datalist id={idLista}>
        {itens
          .filter((i) => !valor.includes(i.id))
          .map((i) => (
            <option key={i.id} value={rotuloDe(i)}>
            {detalheDe(i)}
          </option>
          ))}
      </datalist>
      {valor.length > 0 && (
        <span className="linha">
          {valor.map((r, i) => (
            <button
              key={i}
              type="button"
              className="ficha"
              aria-label={`Remover ${nomeDe(r)}`}
              onClick={(e) => {
                e.preventDefault();
                aoMudar(valor.filter((_, j) => j !== i));
              }}
            >
              {nomeDe(r)} ×
            </button>
          ))}
        </span>
      )}
    </Campo>
  );
}
