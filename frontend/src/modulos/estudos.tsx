import { Square, Timer } from "lucide-react";
import { useEffect, useState } from "react";

import type { CampoDef } from "../componentes/FormRegistro";
import { Campo } from "../componentes/base";
import { agora, duracao, isoEm } from "../formato";

export const TIPOS_CURSO: Record<string, string> = {
  graduacao: "Graduação",
  pos_graduacao: "Pós-graduação",
  certificacao: "Certificação",
  curso_livre: "Curso livre",
};
export const SITUACOES_CURSO: Record<string, string> = {
  em_andamento: "Em andamento",
  planejado: "Planejado",
  trancado: "Trancado",
  concluido: "Concluído",
  abandonado: "Abandonado",
};
export const SITUACOES_DISCIPLINA: Record<string, string> = {
  planejada: "Planejada",
  cursando: "Cursando",
  aprovada: "Aprovada",
  reprovada: "Reprovada",
  trancada: "Trancada",
  dispensada: "Dispensada",
};
export const TIPOS_AVALIACAO: Record<string, string> = {
  prova: "Prova",
  trabalho: "Trabalho",
  simulado: "Simulado",
  prova_certificacao: "Prova de certificação",
};
export const SITUACOES_AVALIACAO: Record<string, string> = {
  prevista: "Prevista",
  realizada: "Realizada",
  cancelada: "Cancelada",
};
export const SITUACOES_TOPICO: Record<string, string> = {
  nao_iniciado: "Não iniciado",
  estudando: "Estudando",
  revisar: "Revisar",
  dominado: "Dominado",
};
export const TIPOS_MATERIAL: Record<string, string> = {
  livro: "Livro",
  videoaula: "Videoaula",
  apostila: "Apostila",
  site: "Site",
};
export const SITUACOES_MATERIAL: Record<string, string> = {
  a_ver: "A ver",
  em_uso: "Em uso",
  concluido: "Concluído",
};

export const novoCurso = () => ({
  nome: "",
  tipo: "graduacao",
  situacao: "em_andamento",
  instituicao: "",
  detalhes: {},
});
export const camposCurso: CampoDef[] = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, foco: true },
  { nome: "tipo", rotulo: "Tipo", tipo: "opcoes", opcoes: TIPOS_CURSO, meia: true },
  { nome: "situacao", rotulo: "Situação", tipo: "opcoes", opcoes: SITUACOES_CURSO, meia: true },
  { nome: "instituicao", rotulo: "Instituição ou emissor" },
  { nome: "inicio", rotulo: "Início", tipo: "data", meia: true },
  { nome: "fim_previsto", rotulo: "Fim previsto", tipo: "data", meia: true },
  { nome: "fim", rotulo: "Fim", tipo: "data", meia: true, mostrar: (d) => d.situacao === "concluido" },
  { nome: "meta_semanal_min", rotulo: "Meta por semana (min)", tipo: "numero", max: 10080, meia: true },
  { nome: "link", rotulo: "Link", tipo: "url" },
  {
    nome: "detalhes",
    rotulo: "Detalhes",
    tipo: "livre",
    render: (d, mudar) => (
      <div className="dupla">
        {(d.tipo === "certificacao"
          ? [["codigo_prova", "Código da prova"], ["versao_prova", "Versão da prova"]]
          : [["matricula", "Matrícula"], ["carga_horaria", "Carga horária"]]
        ).map(([campo, rotulo]) => (
          <Campo key={campo} rotulo={rotulo}>
            <input
              maxLength={200}
              value={d.detalhes?.[campo] ?? ""}
              onChange={(e) => mudar({ detalhes: { ...d.detalhes, [campo]: e.target.value } })}
            />
          </Campo>
        ))}
      </div>
    ),
  },
  { nome: "observacoes", rotulo: "Observações (aceita Markdown)", tipo: "longo" },
];

const nota = (nome: string, rotulo: string): CampoDef => ({
  nome,
  rotulo,
  tipo: "numero",
  passo: 0.01,
  meia: true,
});

const disciplina = (curso: string): CampoDef => ({
  nome: "disciplina",
  rotulo: "Disciplina",
  tipo: "ref",
  rota: `disciplinas?curso=${curso}`,
});

export const camposDisciplina: CampoDef[] = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, foco: true },
  { nome: "periodo", rotulo: "Período (ex.: 2027.1)", maximo: 20, meia: true },
  { nome: "situacao", rotulo: "Situação", tipo: "opcoes", opcoes: SITUACOES_DISCIPLINA, meia: true },
  { nome: "professor", rotulo: "Professor", tipo: "ref", rota: "pessoas", criar: true },
  { nome: "carga_horaria", rotulo: "Carga horária", tipo: "numero", meia: true },
  { nome: "creditos", rotulo: "Créditos", tipo: "numero", meia: true },
  { nome: "faltas", rotulo: "Faltas", tipo: "numero", meia: true },
  { nome: "limite_faltas", rotulo: "Limite de faltas", tipo: "numero", meia: true },
  nota("media_minima", "Média mínima"),
  nota("nota_final", "Nota final"),
];

export const camposAvaliacao = (curso: string): CampoDef[] => [
  { nome: "titulo", rotulo: "Título", obrigatorio: true, foco: true },
  { nome: "tipo", rotulo: "Tipo", tipo: "opcoes", opcoes: TIPOS_AVALIACAO, meia: true },
  { nome: "situacao", rotulo: "Situação", tipo: "opcoes", opcoes: SITUACOES_AVALIACAO, meia: true },
  { nome: "data_hora", rotulo: "Dia da prova ou prazo de entrega", tipo: "datahora", obrigatorio: true },
  disciplina(curso),
  { nome: "local", rotulo: "Local", tipo: "ref", rota: "locais", criar: true },
  nota("nota", "Nota"),
  { nome: "nota_maxima", rotulo: "Nota máxima", tipo: "numero", min: 1, passo: 0.01, obrigatorio: true, meia: true },
  nota("nota_minima", "Nota mínima"),
  nota("peso", "Peso"),
];

export const camposTopico = (curso: string, id?: string): CampoDef[] => [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, foco: true },
  { nome: "situacao", rotulo: "Situação", tipo: "opcoes", opcoes: SITUACOES_TOPICO, meia: true },
  { nome: "peso", rotulo: "Peso na prova (%)", tipo: "numero", passo: 0.01, meia: true },
  { nome: "topico_pai", rotulo: "Dentro de", tipo: "ref", rota: `topicos?curso=${curso}`, exceto: id },
  disciplina(curso),
  { nome: "ordem", rotulo: "Ordem", tipo: "numero", obrigatorio: true },
];

export const camposMaterial: CampoDef[] = [
  { nome: "titulo", rotulo: "Título", obrigatorio: true, foco: true },
  { nome: "tipo", rotulo: "Tipo", tipo: "opcoes", opcoes: TIPOS_MATERIAL, meia: true },
  { nome: "situacao", rotulo: "Situação", tipo: "opcoes", opcoes: SITUACOES_MATERIAL, meia: true },
  { nome: "autor", rotulo: "Autor" },
  { nome: "link", rotulo: "Link", tipo: "url" },
];

export const novaSessao = (curso: string | null = null) => ({
  curso,
  duracao_min: null,
  data_hora: agora(),
  disciplina: null,
  topicos: [],
  material: null,
  observacao: "",
});
/** Disciplina, tópicos e material dependem do curso, já conhecido quando há `curso`. */
export const camposSessao = (curso?: string): CampoDef[] => [
  ...(curso
    ? []
    : [{ nome: "curso", rotulo: "Curso", tipo: "ref", rota: "cursos", obrigatorio: true } as CampoDef]),
  {
    nome: "duracao_min",
    rotulo: "Duração (min)",
    tipo: "livre",
    render: (d, mudar) => (
      <Campo rotulo="Duração (min)">
        <span className="linha">
          <input
            type="number"
            inputMode="numeric"
            className="curto"
            data-foco
            required
            min={1}
            max={1440}
            value={d.duracao_min ?? ""}
            onChange={(e) =>
              mudar({ duracao_min: e.target.value === "" ? null : Number(e.target.value) })
            }
          />
          <Cronometro aoParar={(duracao_min) => mudar({ duracao_min })} />
        </span>
      </Campo>
    ),
  },
  { nome: "data_hora", rotulo: "Quando", tipo: "datahora", obrigatorio: true },
  ...(curso
    ? ([
        disciplina(curso),
        { nome: "topicos", rotulo: "Tópicos", tipo: "refs", rota: `topicos?curso=${curso}` },
        { nome: "material", rotulo: "Material", tipo: "ref", rota: `materiais?curso=${curso}` },
      ] as CampoDef[])
    : []),
  { nome: "observacao", rotulo: "Observação (ex.: onde parou)" },
];

export const novoCertificado = () => ({ data_emissao: isoEm(0), validade: null, codigo: "", link: "" });
export const camposCertificado: CampoDef[] = [
  { nome: "data_emissao", rotulo: "Emissão", tipo: "data", obrigatorio: true, meia: true },
  { nome: "validade", rotulo: "Validade", tipo: "data", meia: true },
  { nome: "codigo", rotulo: "Código da credencial" },
  { nome: "link", rotulo: "Link de verificação", tipo: "url" },
];

const CHAVE = "vida.cronometro";
function lerInicio(): number | null {
  try {
    return Number(localStorage.getItem(CHAVE)) || null;
  } catch {
    return null;
  }
}

/** O início fica no aparelho: fechar a tela ou o app não perde a contagem. */
export function Cronometro({ aoParar }: { aoParar: (minutos: number) => void }) {
  const [inicio, setInicio] = useState(lerInicio);
  const [, atualizar] = useState(0);
  useEffect(() => {
    if (!inicio) return;
    const relogio = window.setInterval(() => atualizar((n) => n + 1), 5000);
    return () => window.clearInterval(relogio);
  }, [inicio]);

  function mudar(valor: number | null) {
    try {
      if (valor) localStorage.setItem(CHAVE, String(valor));
      else localStorage.removeItem(CHAVE);
    } catch {
      // Sem armazenamento, o cronômetro vale só enquanto a tela estiver aberta.
    }
    setInicio(valor);
  }

  if (!inicio)
    return (
      <button type="button" onClick={() => mudar(Date.now())}>
        <Timer aria-hidden="true" />
        Iniciar cronômetro
      </button>
    );
  const minutos = Math.floor((Date.now() - inicio) / 60_000);
  return (
    <button
      type="button"
      onClick={() => {
        mudar(null);
        aoParar(Math.min(1440, Math.max(1, minutos)));
      }}
    >
      <Square aria-hidden="true" />
      Parar cronômetro ({duracao(minutos)})
    </button>
  );
}
