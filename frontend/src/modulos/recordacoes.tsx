import type { CampoDef, Dados } from "../componentes/FormRegistro";
import { Campo } from "../componentes/base";
import { isoEm, MESES } from "../formato";
import type { Precisao } from "../tipos";

export const TIPOS: Record<string, string> = {
  show: "Show",
  exposicao: "Exposição",
  evento: "Evento",
  viagem: "Viagem",
  passeio: "Passeio",
  encontro: "Encontro",
  outro: "Outro",
};
export const nomeTipo = (tipo: string) => TIPOS[tipo] ?? tipo;

export const DETALHES: Record<string, Record<string, string>> = {
  show: { artistas: "Artistas", turne: "Turnê", setor: "Setor", musicas: "Músicas marcantes" },
  exposicao: { artistas: "Artistas", curadoria: "Curadoria", obras: "Obras marcantes" },
  evento: { organizador: "Organizador", categoria: "Categoria" },
  viagem: { motivo: "Motivo", transporte: "Transporte", hospedagem: "Hospedagem" },
};

export const novaRecordacao = (parte_de: string | null = null) => ({
  titulo: "",
  tipo: "passeio",
  inicio: isoEm(0),
  inicio_precisao: "dia",
  fim: null,
  fim_precisao: "dia",
  locais: [],
  pessoas: [],
  relato: "",
  nota: null,
  detalhes: {},
  parte_de,
  ocultar_no_painel: false,
});

/** Mantém só os detalhes preenchidos que pertencem ao tipo escolhido. */
export function prepararRecordacao(dados: Dados): Dados {
  const permitidos = DETALHES[dados.tipo] ?? {};
  return {
    ...dados,
    tipo: dados.tipo?.trim() || "outro",
    detalhes: Object.fromEntries(
      Object.entries(dados.detalhes ?? {}).filter(([k, v]) => k in permitidos && v),
    ),
  };
}

export const camposRecordacao = (id?: string): CampoDef[] => [
  { nome: "titulo", rotulo: "O que você viveu?", obrigatorio: true, foco: true },
  { nome: "tipo", rotulo: "Tipo", maximo: 50, mapa: TIPOS },
  {
    nome: "inicio",
    rotulo: "Quando",
    tipo: "livre",
    chaves: ["inicio", "inicio_precisao"],
    render: (d, mudar) => <DataAproximada rotulo="Quando" nome="inicio" dados={d} mudar={mudar} />,
  },
  { nome: "pessoas", rotulo: "Com quem", tipo: "refs", rota: "pessoas", criar: true },
  { nome: "locais", rotulo: "Onde", tipo: "refs", rota: "locais", criar: true },
  { nome: "relato", rotulo: "Como foi (aceita Markdown)", tipo: "longo", linhas: 4 },
  { nome: "nota", rotulo: "Nota", tipo: "nota" },
  {
    nome: "detalhes",
    rotulo: "Detalhes",
    tipo: "livre",
    mostrar: (d) => d.tipo in DETALHES,
    render: (d, mudar) => (
      <div className="dupla">
        {Object.entries(DETALHES[d.tipo]).map(([campo, rotulo]) => (
          <Campo key={campo} rotulo={rotulo}>
            <input
              value={d.detalhes?.[campo] ?? ""}
              onChange={(e) => mudar({ detalhes: { ...d.detalhes, [campo]: e.target.value } })}
            />
          </Campo>
        ))}
      </div>
    ),
  },
  {
    nome: "fim",
    rotulo: "Até quando",
    tipo: "livre",
    chaves: ["fim", "fim_precisao"],
    render: (d, mudar) => (
      <DataAproximada rotulo="Até quando (opcional)" nome="fim" dados={d} mudar={mudar} opcional />
    ),
  },
  { nome: "parte_de", rotulo: "Faz parte de", tipo: "ref", rota: "recordacoes", exceto: id },
  { nome: "ocultar_no_painel", rotulo: "Não mostrar na tela Hoje", tipo: "caixa" },
];

function DataAproximada(props: {
  rotulo: string;
  nome: "inicio" | "fim";
  dados: Dados;
  mudar: (parte: Dados) => void;
  opcional?: boolean;
}) {
  const { nome, dados, mudar } = props;
  const precisao: Precisao = dados[`${nome}_precisao`] ?? "dia";
  const [ano = "", mes = "01"] = (dados[nome] ?? "").split("-");
  const definir = (a: string, m: string) =>
    mudar({ [nome]: a ? `${a.padStart(4, "0")}-${m}-01` : null });
  return (
    <fieldset>
      <legend>{props.rotulo}</legend>
      <div className="linha">
        <select
          aria-label={`${props.rotulo}: precisão`}
          value={precisao}
          onChange={(e) => mudar({ [`${nome}_precisao`]: e.target.value })}
        >
          <option value="dia">Dia exato</option>
          <option value="mes">Só o mês</option>
          <option value="ano">Só o ano</option>
        </select>
        {precisao === "dia" ? (
          <input
            type="date"
            aria-label={props.rotulo}
            required={!props.opcional}
            value={dados[nome] ?? ""}
            onChange={(e) => mudar({ [nome]: e.target.value || null })}
          />
        ) : (
          <>
            {precisao === "mes" && (
              <select
                aria-label={`${props.rotulo}: mês`}
                value={mes}
                onChange={(e) => definir(ano, e.target.value)}
              >
                {MESES.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, "0")}>
                    {m}
                  </option>
                ))}
              </select>
            )}
            <input
              type="number"
              className="curto"
              aria-label={`${props.rotulo}: ano`}
              placeholder="Ano"
              required={!props.opcional}
              min={1900}
              max={2200}
              value={ano ? Number(ano) : ""}
              onChange={(e) => definir(e.target.value.slice(0, 4), mes)}
            />
          </>
        )}
      </div>
    </fieldset>
  );
}
