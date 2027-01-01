import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { type FormEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { api, atualizarDados } from "../api";
import { enviarVarios } from "../envio";
import { AREAS, codigoArea, isoEm, nomeArea, SEMANA } from "../formato";
import type { ItemDaLista, Regra, Tarefa } from "../tipos";
import { CampoArquivos } from "./Anexos";
import { Campo, Erro, useAviso } from "./base";
import { type CampoRef, type Dados, type Referencia, resolver, VariosComCriacao } from "./FormRegistro";
import { Selecao } from "./Selecao";

export const NOVA = {
  titulo: "",
  area: "outras",
  pessoas: [] as Referencia[],
  detalhes: "",
  proximo_prazo: isoEm(0) as string | null,
  prioridade: "normal" as Tarefa["prioridade"],
  repeticao: "nenhuma" as Tarefa["repeticao"],
  regra_repeticao: {} as Regra,
};

const PESSOAS: CampoRef = {
  nome: "pessoas",
  rotulo: "Pessoas",
  tipo: "refs",
  rota: "pessoas",
  criar: true,
};

const REGRA_INICIAL: Record<Tarefa["repeticao"], Regra> = {
  nenhuma: {},
  calendario: { frequencia: "semanal", intervalo: 1, dias_semana: [] },
  apos_conclusao: { intervalo: 30, unidade: "dias" },
};

const unicos = (valores: string[]) => [...new Set(valores.filter(Boolean))];

export function FormTarefa(props: {
  tarefa?: Tarefa;
  /** Uma tarefa nova já preenchida; `arquivos` são os que vão anexados. */
  inicial?: Dados;
  aoSalvar: () => void;
  extra?: ReactNode;
  /** Recebe o que está no formulário, para quem está em volta dele. */
  espelho?: RefObject<Dados>;
}) {
  const { tarefa, espelho } = props;
  const avisar = useAviso();
  const todas = useQuery<Tarefa[]>({ queryKey: ["tarefas"] }).data ?? [];
  const { arquivos: anexados = [], ...inicial } = props.inicial ?? {};
  const [dados, setDados] = useState<typeof NOVA & { itens?: ItemDaLista[] }>(() => ({
    ...NOVA,
    proximo_prazo: isoEm(0) as string | null,
    ...(tarefa && {
      titulo: tarefa.titulo,
      area: tarefa.area,
      pessoas: tarefa.pessoas,
      detalhes: tarefa.detalhes,
      proximo_prazo: tarefa.proximo_prazo,
      prioridade: tarefa.prioridade,
      repeticao: tarefa.repeticao,
      regra_repeticao: tarefa.regra_repeticao,
    }),
    ...inicial,
  }));
  const [area, setArea] = useState(nomeArea(dados.area));
  const [arquivos, setArquivos] = useState<File[]>(anexados);
  const [andamento, setAndamento] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const navegar = useNavigate();
  const [completo, setCompleto] = useState(!!tarefa || !!props.inicial);
  const mudar = (parte: Partial<typeof dados>) => setDados((d) => ({ ...d, ...parte }));

  useEffect(() => {
    if (espelho) espelho.current = { ...dados, area: codigoArea(area), arquivos };
  }, [espelho, dados, area, arquivos]);

  const salvar = useMutation({
    mutationFn: async () => {
      // Quem foi digitado e ainda não existe é cadastrado em Pessoas.
      const pessoas: string[] = [];
      for (const p of dados.pessoas) pessoas.push((await resolver(PESSOAS, p))!);
      const envio = { ...dados, pessoas: [...new Set(pessoas)], area: codigoArea(area) };
      if (envio.itens) envio.itens = envio.itens.filter((i) => i.texto.trim());
      const salva = tarefa
        ? await api<Tarefa>(`tarefas/${tarefa.id}`, "PATCH", envio)
        : await api<Tarefa>("tarefas", "POST", envio);
      const dono = { tipo: "tarefa", id: salva.id } as const;
      const erros = await enviarVarios(dono, "documento", arquivos, setAndamento);
      return { salva, erros };
    },
    onSuccess: ({ salva, erros }) => {
      atualizarDados();
      // Quem fechou o formulário durante um envio longo continua onde está.
      const aberto = !!form.current;
      if (aberto) props.aoSalvar();
      if (erros.length) {
        // A tarefa já está salva: leva até ela para tentar os arquivos de novo.
        avisar({ texto: `Tarefa salva, mas faltou anexo. ${erros.join(" ")}` });
        if (aberto) navegar(`/tarefas/${salva.id}`);
      } else avisar({ texto: `“${salva.titulo}” salva.` });
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!salvar.isPending) salvar.mutate();
  }

  const atalhos: [string, string | null][] = [
    ["Hoje", isoEm(0)],
    ["Amanhã", isoEm(1)],
    [dados.repeticao === "calendario" ? "Próximo da regra" : "Sem prazo", null],
  ];

  return (
    <form ref={form} onSubmit={enviar}>
      <Campo rotulo="O que precisa ser feito?">
        <input
          required
          maxLength={200}
          value={dados.titulo}
          onChange={(e) => mudar({ titulo: e.target.value })}
        />
      </Campo>
      <fieldset>
        <legend>Prazo</legend>
        <div className="linha">
          {atalhos.map(([nome, valor]) => (
            <button
              type="button"
              key={nome}
              className="opcao"
              aria-pressed={dados.proximo_prazo === valor}
              onClick={() => mudar({ proximo_prazo: valor })}
            >
              {nome}
            </button>
          ))}
          <input
            type="date"
            aria-label="Outra data"
            value={dados.proximo_prazo ?? ""}
            onChange={(e) => mudar({ proximo_prazo: e.target.value || null })}
          />
        </div>
      </fieldset>

      {completo ? (
        <>
          <VariosComCriacao
            campo={PESSOAS}
            valor={dados.pessoas}
            aoMudar={(pessoas) => mudar({ pessoas })}
          />
          <Selecao
            rotulo="Área"
            // A área nova passa a existir quando a tarefa é salva.
            opcoes={unicos([...Object.values(AREAS), ...todas.map((t) => nomeArea(t.area)), area])
              .sort((a, b) => a.localeCompare(b, "pt-BR"))
              .map((nome) => ({ id: nome, nome }))}
            escolhidas={[area]}
            resumo={<span>{area}</span>}
            limite={50}
            aoEscolher={setArea}
            aoCriar={setArea}
          />
          <div className="dupla">
            <Campo rotulo="Prioridade">
              <select
                value={dados.prioridade}
                onChange={(e) => mudar({ prioridade: e.target.value as Tarefa["prioridade"] })}
              >
                <option value="baixa">Baixa</option>
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
              </select>
            </Campo>
            <Campo rotulo="Repetição">
              <select
                value={dados.repeticao}
                onChange={(e) => {
                  const repeticao = e.target.value as Tarefa["repeticao"];
                  mudar({ repeticao, regra_repeticao: REGRA_INICIAL[repeticao] });
                }}
              >
                <option value="nenhuma">Não se repete</option>
                <option value="calendario">Em dias fixos</option>
                <option value="apos_conclusao">Depois de feita</option>
              </select>
            </Campo>
          </div>
          <EditorRegra
            tipo={dados.repeticao}
            regra={dados.regra_repeticao}
            aoMudar={(regra_repeticao) => mudar({ regra_repeticao })}
          />
          {!!dados.itens && (
            <Campo rotulo="Lista para marcar (um item por linha)">
              <textarea
                rows={Math.min(Math.max(dados.itens.length, 2), 8)}
                value={dados.itens.map((i) => i.texto).join("\n")}
                onChange={(e) =>
                  mudar({
                    itens: e.target.value
                      ? e.target.value.split("\n").map((t) => ({ texto: t.slice(0, 200), feito: false }))
                      : [],
                  })
                }
              />
            </Campo>
          )}
          <Campo rotulo="Detalhes (aceita Markdown)">
            <textarea
              rows={4}
              value={dados.detalhes}
              onChange={(e) => mudar({ detalhes: e.target.value })}
            />
          </Campo>
        </>
      ) : (
        <button type="button" onClick={() => setCompleto(true)}>
          <ChevronDown aria-hidden="true" />
          Repetição, pessoas e detalhes
        </button>
      )}
      <CampoArquivos arquivos={arquivos} aoMudar={setArquivos} />
      <Erro>{salvar.error?.message}</Erro>
      <div className="form-acoes">
        <button className="principal" disabled={salvar.isPending}>
          {(salvar.isPending && andamento) || "Salvar tarefa"}
        </button>
        {props.extra}
      </div>
    </form>
  );
}

function EditorRegra(props: {
  tipo: Tarefa["repeticao"];
  regra: Regra;
  aoMudar: (regra: Regra) => void;
}) {
  const { tipo, regra } = props;
  if (tipo === "nenhuma") return null;

  const intervalo = (
    <input
      type="number"
      inputMode="numeric"
      className="curto"
      aria-label="Intervalo"
      required
      min={1}
      max={999}
      value={regra.intervalo || ""}
      onChange={(e) => props.aoMudar({ ...regra, intervalo: e.target.valueAsNumber || 0 })}
    />
  );

  if (tipo === "apos_conclusao")
    return (
      <div className="linha bloco-linha">
        <span>Refazer</span>
        {intervalo}
        <select
          aria-label="Unidade"
          value={regra.unidade}
          onChange={(e) => props.aoMudar({ ...regra, unidade: e.target.value as Regra["unidade"] })}
        >
          <option value="dias">dias</option>
          <option value="semanas">semanas</option>
          <option value="meses">meses</option>
        </select>
        <span>depois de feita</span>
      </div>
    );

  const semanal = regra.frequencia === "semanal";
  const campo = semanal ? "dias_semana" : "dias_mes";
  const escolhidos = regra[campo] ?? [];
  const alternar = (dia: number) =>
    props.aoMudar({
      ...regra,
      [campo]: escolhidos.includes(dia)
        ? escolhidos.filter((d) => d !== dia)
        : [...escolhidos, dia].sort((a, b) => a - b),
    });

  return (
    <div className="bloco-form">
      <div className="linha">
        <span>A cada</span>
        {intervalo}
        <select
          aria-label="Frequência"
          value={regra.frequencia}
          onChange={(e) =>
            props.aoMudar(
              e.target.value === "semanal"
                ? { frequencia: "semanal", intervalo: regra.intervalo, dias_semana: [] }
                : { frequencia: "mensal", intervalo: regra.intervalo, dias_mes: [] },
            )
          }
        >
          <option value="semanal">{regra.intervalo === 1 ? "semana" : "semanas"}</option>
          <option value="mensal">{regra.intervalo === 1 ? "mês" : "meses"}</option>
        </select>
      </div>
      <div className={semanal ? "dias semana" : "dias"} role="group" aria-label="Dias">
        {(semanal ? SEMANA : Array.from({ length: 31 }, (_, i) => String(i + 1))).map((nome, i) => {
          const dia = semanal ? i : i + 1;
          return (
            <button
              type="button"
              key={nome}
              className="opcao"
              aria-pressed={escolhidos.includes(dia)}
              onClick={() => alternar(dia)}
            >
              {nome}
            </button>
          );
        })}
      </div>
      {!semanal && escolhidos.some((d) => d > 28) && (
        <small>Em meses mais curtos, vale o último dia do mês.</small>
      )}
    </div>
  );
}
