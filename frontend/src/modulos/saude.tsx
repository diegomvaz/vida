import { useQuery } from "@tanstack/react-query";

import type { CampoDef, Dados } from "../componentes/FormRegistro";
import { Campo } from "../componentes/base";
import { agora, dataCurta, isoEm, semAcento } from "../formato";
import type { Atividade, Resultado, Serie } from "../tipos";

export const REFEICOES: Record<string, string> = {
  cafe: "Café da manhã",
  almoco: "Almoço",
  lanche: "Lanche",
  jantar: "Jantar",
  outro: "Outro",
};
export const CONSULTAS: Record<string, string> = {
  agendada: "Agendada",
  realizada: "Realizada",
  cancelada: "Cancelada",
  faltou: "Faltou",
};
export const EXAMES: Record<string, string> = {
  pedido: "Pedido",
  agendado: "Agendado",
  realizado: "Realizado",
  com_resultado: "Com resultado",
};

function tipoPeloHorario() {
  const h = new Date().getHours();
  if (h < 4) return "outro";
  return h < 11 ? "cafe" : h < 15 ? "almoco" : h < 18 ? "lanche" : h < 23 ? "jantar" : "outro";
}

export const novaRefeicao = () => ({
  descricao: "",
  calorias: null,
  tipo: tipoPeloHorario(),
  data_hora: agora(),
  observacao: "",
  favorita: false,
});
export const camposRefeicao: CampoDef[] = [
  { nome: "descricao", rotulo: "O que você comeu?", tipo: "longo", linhas: 2, obrigatorio: true, foco: true },
  { nome: "calorias", rotulo: "Calorias (kcal)", tipo: "numero", max: 20000, meia: true },
  { nome: "tipo", rotulo: "Refeição", tipo: "opcoes", opcoes: REFEICOES, meia: true },
  { nome: "data_hora", rotulo: "Quando", tipo: "datahora", obrigatorio: true },
  { nome: "observacao", rotulo: "Observação" },
  { nome: "favorita", rotulo: "Guardar nas favoritas, para repetir com um toque", tipo: "caixa" },
];

export const novoPeso = () => ({ data: isoEm(0), peso_kg: null });
export const camposPeso: CampoDef[] = [
  { nome: "peso_kg", rotulo: "Peso (kg)", tipo: "numero", min: 20, max: 500, passo: 0.01, obrigatorio: true, foco: true, meia: true },
  { nome: "data", rotulo: "Dia", tipo: "data", obrigatorio: true, meia: true },
];

export const MODALIDADES = ["Caminhada", "Corrida", "Musculação", "Bicicleta", "Natação", "Ioga"];
const ehMusculacao = (d: Dados) =>
  d.series?.length > 0 || semAcento(d.modalidade ?? "").includes("musculacao");

export const novaAtividade = () => ({
  modalidade: "",
  data: isoEm(0),
  distancia_km: null,
  esforco: null,
  observacao: "",
  series: [] as Serie[],
});
export const camposAtividade: CampoDef[] = [
  { nome: "modalidade", rotulo: "Modalidade", obrigatorio: true, maximo: 80, foco: true, sugestoes: MODALIDADES },
  { nome: "data", rotulo: "Dia", tipo: "data", obrigatorio: true, meia: true },
  {
    nome: "distancia_km",
    rotulo: "Distância (km)",
    tipo: "numero",
    passo: 0.01,
    meia: true,
    mostrar: (d) => !ehMusculacao(d),
  },
  {
    nome: "series",
    rotulo: "Séries",
    tipo: "livre",
    mostrar: ehMusculacao,
    render: (d, mudar) => (
      <EditorSeries atividade={d.id} series={d.series ?? []} aoMudar={(series) => mudar({ series })} />
    ),
  },
  { nome: "esforco", rotulo: "Esforço percebido, de 1 (leve) a 5 (máximo)", tipo: "escala" },
  { nome: "observacao", rotulo: "Observação" },
];

function EditorSeries(props: {
  atividade?: string;
  series: Serie[];
  aoMudar: (series: Serie[]) => void;
}) {
  const { series } = props;
  const atividades = useQuery<Atividade[]>({ queryKey: ["atividades"] }).data ?? [];
  const anterior = atividades.find((a) => a.id !== props.atividade && a.series.length > 0);
  const mudar = (i: number, parte: Partial<Serie>) =>
    props.aoMudar(series.map((s, j) => (j === i ? { ...s, ...parte } : s)));
  const exercicios = [...new Set(atividades.flatMap((a) => a.series.map((s) => s.exercicio)))];

  return (
    <fieldset>
      <legend>Séries</legend>
      {series.length > 0 && (
        <div className="series">
          <small>Exercício</small>
          <small>Repet.</small>
          <small>Carga (kg)</small>
          <span />
          {series.map((s, i) => (
            <div key={i} className="serie">
              <input
                aria-label={`Exercício da série ${i + 1}`}
                required
                maxLength={120}
                list="exercicios"
                value={s.exercicio}
                onChange={(e) => mudar(i, { exercicio: e.target.value })}
              />
              <input
                aria-label={`Repetições da série ${i + 1}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={9999}
                value={s.repeticoes ?? ""}
                onChange={(e) =>
                  mudar(i, { repeticoes: e.target.value === "" ? null : Number(e.target.value) })
                }
              />
              <input
                aria-label={`Carga da série ${i + 1}`}
                type="number"
                inputMode="decimal"
                min={0}
                max={9999}
                step={0.01}
                value={s.carga_kg === null ? "" : Number(s.carga_kg)}
                onChange={(e) =>
                  mudar(i, { carga_kg: e.target.value === "" ? null : Number(e.target.value) })
                }
              />
              <button
                type="button"
                className="discreto"
                aria-label={`Remover série ${i + 1}`}
                onClick={() => props.aoMudar(series.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <datalist id="exercicios">
        {exercicios.map((e) => (
          <option key={e} value={e} />
        ))}
      </datalist>
      <div className="linha">
        <button
          type="button"
          onClick={() =>
            props.aoMudar([
              ...series,
              series.at(-1) ?? { exercicio: "", repeticoes: null, carga_kg: null },
            ])
          }
        >
          {series.length ? "Mais uma série" : "Adicionar série"}
        </button>
        {series.length === 0 && anterior && (
          <button type="button" onClick={() => props.aoMudar(anterior.series)}>
            Copiar treino de {dataCurta(anterior.data)}
          </button>
        )}
      </div>
    </fieldset>
  );
}

export const ESPECIALIDADES = [
  "Cardiologia", "Clínica geral", "Dermatologia", "Endocrinologia", "Gastroenterologia",
  "Ginecologia", "Nutrição", "Odontologia", "Oftalmologia", "Ortopedia", "Otorrinolaringologia",
  "Psicologia", "Psiquiatria", "Urologia",
];

export const camposProfissional: CampoDef[] = [
  { nome: "especialidade", rotulo: "Especialidade", maximo: 120, meia: true, sugestoes: ESPECIALIDADES },
  { nome: "registro", rotulo: "Registro (ex.: CRM)", maximo: 60, meia: true },
  { nome: "local", rotulo: "Onde atende", tipo: "ref", rota: "locais", criar: true },
  { nome: "ativo", rotulo: "Ainda me atendo com este profissional", tipo: "caixa" },
];
export const camposNovoProfissional: CampoDef[] = [
  { nome: "pessoa", rotulo: "Nome", tipo: "ref", rota: "pessoas", criar: true, criarCom: { vinculo: "profissional" }, obrigatorio: true, foco: true },
  ...camposProfissional.slice(0, 3),
];

export const novaConsulta = () => ({
  profissional: null,
  data_hora: "",
  local: null,
  situacao: "agendada",
  motivo: "",
});
export const camposConsulta: CampoDef[] = [
  { nome: "profissional", rotulo: "Profissional", tipo: "ref", rota: "profissionais", criar: true, criarCom: (d) => ({ especialidade: d.especialidade ?? "" }), obrigatorio: true, foco: true },
  {
    nome: "especialidade",
    rotulo: "Especialidade do novo profissional",
    maximo: 120,
    obrigatorio: true,
    sugestoes: ESPECIALIDADES,
    // Quem já está cadastrado já tem especialidade.
    mostrar: (d) => typeof d.profissional === "object" && d.profissional !== null,
  },
  { nome: "data_hora", rotulo: "Quando", tipo: "datahora", obrigatorio: true, meia: true },
  { nome: "situacao", rotulo: "Situação", tipo: "opcoes", opcoes: CONSULTAS, meia: true },
  { nome: "local", rotulo: "Local (em branco, vale o do profissional)", tipo: "ref", rota: "locais", criar: true },
  { nome: "motivo", rotulo: "Motivo", maximo: 300 },
];
export const camposDepoisDaConsulta: CampoDef[] = [
  { nome: "anotacoes", rotulo: "Orientações recebidas (aceita Markdown)", tipo: "longo", linhas: 6 },
  { nome: "retorno_previsto", rotulo: "Retorno previsto", tipo: "data" },
];

export const novoExame = (consultas: string[] = [], especialidade = "") => ({
  nome: "",
  situacao: "pedido",
  consultas,
  especialidade,
  data_agendada: null,
  data_realizacao: null,
  local: null,
  observacao: "",
  resultados: [] as Resultado[],
});
const feito = (d: Dados) => d.situacao === "realizado" || d.situacao === "com_resultado";
export const camposExame: CampoDef[] = [
  { nome: "nome", rotulo: "Exame", obrigatorio: true, foco: true },
  {
    nome: "situacao",
    rotulo: "Situação",
    tipo: "livre",
    chaves: ["situacao", "data_realizacao"],
    meia: true,
    render: (d, mudar) => (
      <Campo rotulo="Situação">
        <select
          value={d.situacao}
          onChange={(e) => {
            const situacao = e.target.value;
            // Sugere a data marcada, ou hoje, quando o exame passa a realizado.
            const data_realizacao =
              feito({ situacao }) && !d.data_realizacao
                ? (d.data_agendada?.slice(0, 10) ?? isoEm(0))
                : d.data_realizacao;
            mudar({ situacao, data_realizacao });
          }}
        >
          {Object.entries(EXAMES).map(([v, nome]) => (
            <option key={v} value={v}>
              {nome}
            </option>
          ))}
        </select>
      </Campo>
    ),
  },
  { nome: "data_agendada", rotulo: "Marcado para", tipo: "datahora", obrigatorio: true, meia: true, mostrar: (d) => d.situacao === "agendado" },
  { nome: "data_realizacao", rotulo: "Feito em", tipo: "data", obrigatorio: true, meia: true, mostrar: feito },
  { nome: "consultas", rotulo: "Consultas ligadas (opcional)", tipo: "refs", rota: "consultas", emLista: true },
  {
    nome: "especialidade",
    rotulo: "Especialidade (opcional)",
    maximo: 120,
    sugestoes: ESPECIALIDADES,
    // Com consulta, vale a especialidade dela.
    mostrar: (d) => !d.consultas?.length,
  },
  { nome: "local", rotulo: "Laboratório ou clínica", tipo: "ref", rota: "locais", criar: true },
  {
    nome: "resultados",
    rotulo: "Resultados",
    tipo: "livre",
    mostrar: (d) => d.situacao === "com_resultado",
    render: (d, mudar) => (
      <EditorResultados
        resultados={d.resultados ?? []}
        aoMudar={(resultados) => mudar({ resultados })}
      />
    ),
  },
  { nome: "observacao", rotulo: "Observação", tipo: "longo", linhas: 2 },
];

const RESULTADO_VAZIO: Resultado = {
  marcador: "",
  valor: "",
  unidade: "",
  referencia_min: null,
  referencia_max: null,
  referencia_texto: "",
};

function EditorResultados(props: { resultados: Resultado[]; aoMudar: (r: Resultado[]) => void }) {
  const { resultados } = props;
  const mudar = (i: number, parte: Partial<Resultado>) =>
    props.aoMudar(resultados.map((r, j) => (j === i ? { ...r, ...parte } : r)));
  const texto = (i: number, nome: "marcador" | "valor" | "unidade" | "referencia_texto", rotulo: string) => (
    <Campo rotulo={rotulo}>
      <input
        required={nome === "marcador" || nome === "valor"}
        maxLength={{ marcador: 120, valor: 120, unidade: 40, referencia_texto: 200 }[nome]}
        value={resultados[i][nome]}
        onChange={(e) => mudar(i, { [nome]: e.target.value })}
      />
    </Campo>
  );
  const limite = (i: number, nome: "referencia_min" | "referencia_max", rotulo: string) => (
    <Campo rotulo={rotulo}>
      <input
        type="number"
        inputMode="decimal"
        step="any"
        value={resultados[i][nome] === null ? "" : Number(resultados[i][nome])}
        onChange={(e) => mudar(i, { [nome]: e.target.value === "" ? null : e.target.value })}
      />
    </Campo>
  );
  return (
    <fieldset>
      <legend>Resultados, como estão no laudo</legend>
      {resultados.map((_, i) => (
        <div key={i} className="bloco-form">
          {texto(i, "marcador", "Marcador (ex.: Glicose)")}
          <div className="dupla">
            {texto(i, "valor", "Valor")}
            {texto(i, "unidade", "Unidade")}
            {limite(i, "referencia_min", "Mínimo da faixa")}
            {limite(i, "referencia_max", "Máximo da faixa")}
          </div>
          {texto(i, "referencia_texto", "Faixa em texto, se não for numérica")}
          <button
            type="button"
            className="discreto"
            onClick={() => props.aoMudar(resultados.filter((_, j) => j !== i))}
          >
            Remover resultado
          </button>
        </div>
      ))}
      <button type="button" onClick={() => props.aoMudar([...resultados, RESULTADO_VAZIO])}>
        Adicionar resultado
      </button>
    </fieldset>
  );
}
