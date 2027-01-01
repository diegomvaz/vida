import { useQuery } from "@tanstack/react-query";
import { BookHeart, Dumbbell, GraduationCap, ListChecks, type LucideIcon, PenLine, Scale, Sparkles, Utensils } from "lucide-react";
import { type RefObject, useState } from "react";
import { useLocation } from "react-router";

import { camposSessao, novaSessao } from "../modulos/estudos";
import { camposRecordacao, novaRecordacao, prepararRecordacao } from "../modulos/recordacoes";
import { camposAtividade, camposRefeicao, camposPeso, novaAtividade, novaRefeicao, novoPeso } from "../modulos/saude";
import type { DadosSessao } from "../tipos";
import { Folha } from "./base";
import { ComIA } from "./ComIA";
import { type CampoDef, type Dados, FormRegistro } from "./FormRegistro";
import { FormTarefa, NOVA } from "./FormTarefa";
import type { Modulo } from "./ui";

const TIPOS: Record<string, [nome: string, icone: LucideIcon, modulo: Modulo]> = {
  tarefa: ["Tarefa", ListChecks, "tarefas"],
  refeicao: ["Refeição", Utensils, "saude"],
  atividade: ["Atividade", Dumbbell, "saude"],
  peso: ["Peso", Scale, "saude"],
  recordacao: ["Recordação", BookHeart, "recordacoes"],
  estudo: ["Estudo", GraduationCap, "estudos"],
};

/** Começa pelo tipo mais provável para a tela em que a pessoa está. */
function tipoInicial(caminho: string) {
  if (caminho.startsWith("/saude/alimentacao")) return "refeicao";
  if (caminho.startsWith("/saude")) return "atividade";
  if (caminho.startsWith("/recordacoes") || caminho.startsWith("/mapa")) return "recordacao";
  return caminho.startsWith("/estudos") ? "estudo" : "tarefa";
}

const NOVOS: Record<string, () => Dados> = {
  tarefa: () => ({ ...NOVA, proximo_prazo: null }),
  refeicao: novaRefeicao,
  atividade: novaAtividade,
  peso: novoPeso,
  recordacao: novaRecordacao,
  estudo: novaSessao,
};

const REGISTROS: Record<string, { rota: string; campos: () => CampoDef[]; preparar?: (d: Dados) => Dados }> = {
  refeicao: { rota: "refeicoes", campos: () => camposRefeicao },
  atividade: { rota: "atividades", campos: () => camposAtividade },
  peso: { rota: "pesos", campos: () => camposPeso },
  recordacao: { rota: "recordacoes", campos: () => camposRecordacao(), preparar: prepararRecordacao },
  estudo: { rota: "sessoes", campos: () => camposSessao() },
};

function Formulario(props: {
  tipo: string;
  /** Sem ele, o formulário começa vazio. */
  inicial?: Dados;
  espelho?: RefObject<Dados>;
  aoSalvar: () => void;
}) {
  const { tipo, inicial, espelho, aoSalvar } = props;
  if (tipo === "tarefa") return <FormTarefa inicial={inicial} espelho={espelho} aoSalvar={aoSalvar} />;
  const { rota, campos, preparar } = REGISTROS[tipo];
  return (
    <FormRegistro
      key={tipo}
      rota={rota}
      campos={campos()}
      inicial={inicial ?? NOVOS[tipo]()}
      preparar={preparar}
      espelho={espelho}
      aoSalvar={aoSalvar}
    />
  );
}

export function Registrar({ aoFechar }: { aoFechar: () => void }) {
  const { pathname } = useLocation();
  const [tipo, setTipo] = useState(() => tipoInicial(pathname));
  const [ia, setIa] = useState(false);
  const temIa = !!useQuery<DadosSessao>({ queryKey: ["sessao"], staleTime: Infinity }).data?.assistente;
  return (
    <Folha titulo="Registrar" aoFechar={aoFechar} firme={ia}>
      {temIa && (
        <button type="button" className="com-ia" onClick={() => setIa(!ia)}>
          {ia ? <PenLine aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {ia ? "Preencher à mão" : "Preencher com IA"}
        </button>
      )}
      {ia ? (
        <ComIA
          novo={(t) => NOVOS[t]()}
          formulario={(t, inicial, espelho) => (
            <>
              <p className={`tipo-sugerido mod-${TIPOS[t][2]}`}>{TIPOS[t][0]}</p>
              <Formulario tipo={t} inicial={inicial} espelho={espelho} aoSalvar={aoFechar} />
            </>
          )}
        />
      ) : (
        <>
          <div className="tipos" role="group" aria-label="O que registrar">
            {Object.entries(TIPOS).map(([valor, [nome, Icone, modulo]]) => (
              <button
                key={valor}
                type="button"
                className={`mod-${modulo}`}
                aria-pressed={tipo === valor}
                onClick={() => setTipo(valor)}
              >
                <Icone aria-hidden="true" />
                {nome}
              </button>
            ))}
          </div>
          <Formulario tipo={tipo} aoSalvar={aoFechar} />
        </>
      )}
    </Folha>
  );
}
