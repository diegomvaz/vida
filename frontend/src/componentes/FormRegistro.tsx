import { useMutation, useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { type FormEvent, type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { api, atualizarDados, consultas } from "../api";
import { type Dono, enviarVarios } from "../envio";
import { CampoArquivos } from "./Anexos";
import { CampoFoto } from "./FotoPerfil";
import { BotaoExcluir, Campo, Erro, useAviso } from "./base";
import { dataAproximada, dataCurta, listar, mesmoNome, VINCULOS } from "../formato";
import { iconeDoTipo, nomeTipo } from "../modulos/recordacoes-tipos";
import type { Precisao } from "../tipos";
import { type Opcao, Selecao } from "./Selecao";
import { Avatar } from "./ui";

// Os formulários são descritos por dados e servem a todos os módulos.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Dados = Record<string, any>;
/** Aceita uma função quando o novo valor depende do que está no formulário na hora. */
export type Mudar = (parte: Dados | ((dados: Dados) => Dados)) => void;

type Comum = {
  nome: string;
  rotulo: string;
  obrigatorio?: boolean;
  /** Ocupa meia largura, ao lado do próximo. */
  meia?: boolean;
  mostrar?: (dados: Dados) => boolean;
};
export type CampoDef = Comum &
  (
    | { tipo?: "texto" | "url"; maximo?: number; sugestoes?: string[]; mapa?: Record<string, string> }
    | { tipo: "longo"; linhas?: number }
    | { tipo: "numero"; min?: number; max?: number; passo?: number | "any" }
    | { tipo: "data" | "datahora" | "caixa" | "escala" }
    | { tipo: "opcoes"; opcoes: Record<string, string> }
    | { tipo: "ref" | "refs"; rota: string; criar?: boolean; emLista?: boolean; busca?: boolean; exceto?: string; criarCom?: Dados | ((dados: Dados) => Dados) }
    // Os arquivos vão depois de salvar, quando o registro já existe.
    | { tipo: "arquivos"; dono: Dono["tipo"]; papel: string; legenda?: (dados: Dados) => string; semPdf?: boolean }
    /** Uma foto só, que o registro informa pelo id do arquivo. */
    | { tipo: "foto"; dono: Dono["tipo"]; papel: string }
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
  categoria?: string;
  apelido?: string;
  vinculo?: string;
  tipo?: string;
  inicio?: string;
  inicio_precisao?: Precisao;
};
/** Ajuda a distinguir locais de nome parecido na lista de sugestões. */
const detalheDe = (i: Item) => [i.bairro, i.cidade].filter(Boolean).join(", ") || undefined;
/** Um id, ou um nome a cadastrar, com os dados que já se conhecem dele. */
export type Referencia = string | { novo: string; dados?: Dados };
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
        {
          ...(typeof campo.criarCom === "function" ? campo.criarCom(dados) : campo.criarCom),
          ...r.dados,
        },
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
  /** Para o que não tem página própria: leva a pessoa até o registro salvo sem todos os anexos. */
  aoFaltarAnexo?: (registro: T) => void;
  botao?: string;
  /** Recebe o que está no formulário, para quem está em volta dele. */
  espelho?: RefObject<Dados>;
}) {
  const { rota, id, campos } = props;
  const avisar = useAviso();
  const navegar = useNavigate();
  const [dados, setDados] = useState<Dados>(props.inicial);
  const mudar: Mudar = (parte) => 
    setDados((d) => ({ ...d, ...(typeof parte === "function" ? parte(d) : parte) }));

  const { espelho } = props;
  useEffect(() => {
    if (espelho) espelho.current = dados;
  }, [espelho, dados]);

  const form = useRef<HTMLFormElement>(null);
  const [andamento, setAndamento] = useState("");
  // O mesmo campo pode ter um lugar diferente em cada tipo de registro; vale o que está à vista.
  const visivel = (c: CampoDef) => !c.mostrar || c.mostrar(dados);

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
      const anexos = campos.filter((c) => c.tipo === "arquivos" || c.tipo === "foto");
      for (const c of anexos) delete envio[c.nome];
      const registro = await api<T>(
        id ? `${rota}/${id}` : rota,
        id ? "PATCH" : "POST",
        props.preparar ? props.preparar(envio) : envio,
      );
      const erros: string[] = [];
      for (const c of anexos.filter(visivel)) {
        const valor = dados[c.nome];
        const novos = c.tipo === "arquivos" ? (valor ?? []) : valor instanceof File ? [valor] : [];
        erros.push(...(await enviarVarios({ tipo: c.dono, id: registro.id }, c.papel, novos, setAndamento)));
        // A foto retirada no formulário só sai de fato ao salvar.
        const anterior = props.inicial[c.nome];
        if (c.tipo === "foto" && anterior && !valor) await api(`arquivos/${anterior}`, "DELETE");
      }
      return { registro, erros };
    },
    onSuccess: ({ registro, erros }) => {
      atualizarDados();
      // Quem fechou o formulário durante um envio longo continua onde está.
      const aberto = !!form.current;
      if (aberto) props.aoSalvar(registro);
      if (erros.length) {
        // O registro já está salvo: leva até ele para tentar os arquivos de novo.
        avisar({ texto: `Salvo, mas faltou anexo. ${erros.join(" ")}` });
        if (aberto && props.aoFaltarAnexo) props.aoFaltarAnexo(registro);
        else if (aberto) navegar(`/${rota}/${registro.id}`);
      } else avisar({ texto: "Salvo." });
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
      ref={form}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!salvar.isPending) salvar.mutate();
      }}
    >
      <div className="campos">
        {campos
          .filter(visivel)
          .map((c) => (
            <div key={c.nome} className={c.meia ? (c.tipo === "datahora" ? "meia larga" : "meia") : undefined}>
              <Entrada campo={c} dados={dados} mudar={mudar} />
            </div>
          ))}
      </div>
      <Erro>{salvar.error?.message ?? excluir.error?.message}</Erro>
      <div className="form-acoes">
        <button className="principal" disabled={salvar.isPending || excluir.isPending}>
          {(salvar.isPending && andamento) || (props.botao ?? "Salvar")}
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
  const comuns = { required: c.obrigatorio };

  switch (c.tipo) {
    case "livre":
      return <>{c.render(dados, mudar)}</>;
    case "arquivos":
      return (
        <CampoArquivos
          arquivos={valor ?? []}
          aoMudar={definir}
          legenda={c.legenda?.(dados)}
          semPdf={c.semPdf}
          guardados={dados.arquivos?.length}
        />
      );
    case "foto":
      return <CampoFoto nome={dados.nome ?? ""} valor={valor ?? null} aoMudar={definir} />;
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
      ) : c.busca ? (
        <UmComBusca campo={c} valor={valor ?? null} aoMudar={definir} />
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

/** Como cada cadastro aparece na lista: com o que ajuda a reconhecer. */
function opcaoDe(rota: string, i: Item): Opcao {
  const opcao = { id: i.id, nome: rotuloDe(i) };
  if (rota === "pessoas")
    return {
      ...opcao,
      apelido: i.apelido,
      detalhe: VINCULOS[i.vinculo ?? ""],
      figura: <Avatar nome={opcao.nome} pessoa={i.id} />,
    };
  if (rota === "locais")
    return {
      ...opcao,
      detalhe: [i.categoria, detalheDe(i)].filter(Boolean).join(" · "),
      figura: <MapPin aria-hidden="true" />,
    };
  if (rota === "recordacoes") {
    const Icone = iconeDoTipo(i.tipo!);
    return {
      ...opcao,
      detalhe: `${nomeTipo(i.tipo!)} · ${dataAproximada(i.inicio!, i.inicio_precisao!)}`,
      figura: <Icone aria-hidden="true" />,
    };
  }
  return { ...opcao, detalhe: detalheDe(i) };
}

function UmComBusca({ campo, valor, aoMudar }: PropsRef<string | null>) {
  const opcoes = useItens(campo).map((i) => opcaoDe(campo.rota, i));
  if (!opcoes.length) return null;
  const atual = opcoes.find((o) => o.id === valor);
  return (
    <Selecao
      rotulo={campo.rotulo}
      opcoes={[{ id: "", nome: "Nenhuma" }, ...opcoes]}
      escolhidas={[valor ?? ""]}
      resumo={
        atual ? (
          <>
            {atual.figura}
            <span>{atual.nome}</span>
            {/* Só o tipo: com a data, o nome não caberia no celular. */}
            <small>{atual.detalhe?.split(" · ")[0]}</small>
          </>
        ) : (
          "Nenhuma"
        )
      }
      aoEscolher={(id) => aoMudar(id || null)}
    />
  );
}

export function VariosComCriacao({ campo, valor, aoMudar }: PropsRef<Referencia[]>) {
  const itens = useItens(campo);
  const nomeDe = (r: Referencia) =>
    typeof r === "object" ? r.novo : rotuloDe(itens.find((i) => i.id === r) ?? { id: "" });
  return (
    <Selecao
      varios
      rotulo={campo.rotulo}
      opcoes={itens.map((i) => opcaoDe(campo.rota, i))}
      escolhidas={valor.filter((r) => typeof r === "string")}
      resumo={valor.length ? "Escolher mais" : "Escolher"}
      aoEscolher={(id) =>
        aoMudar(valor.includes(id) ? valor.filter((r) => r !== id) : [...valor, id])
      }
      aoCriar={(novo) => {
        if (!valor.some((r) => mesmoNome(nomeDe(r), novo))) aoMudar([...valor, { novo }]);
      }}
    >
      {valor.length > 0 && (
        <span className="linha">
          {valor.map((r, i) => (
            <button
              key={typeof r === "object" ? `novo ${r.novo}` : r}
              type="button"
              className="ficha"
              aria-label={`Remover ${nomeDe(r)}`}
              onClick={() => aoMudar(valor.filter((_, j) => j !== i))}
            >
              {nomeDe(r)} ×
            </button>
          ))}
        </span>
      )}
      {valor.some((r) => typeof r === "object") && (
        <small>
          {`Ao salvar, também entra no cadastro: ${listar(valor.flatMap((r) => (typeof r === "object" ? r.novo : [])))}.`}
        </small>
      )}
    </Selecao>
  );
}
