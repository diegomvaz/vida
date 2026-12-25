import { BookHeart, Dumbbell, GraduationCap, ListChecks, type LucideIcon, Scale, Utensils } from "lucide-react";
import { useState } from "react";
import { useLocation } from "react-router";

import { camposSessao, novaSessao } from "../modulos/estudos";
import { camposRecordacao, novaRecordacao, prepararRecordacao } from "../modulos/recordacoes";
import { camposAtividade, camposRefeicao, camposPeso, novaAtividade, novaRefeicao, novoPeso } from "../modulos/saude";
import { Folha } from "./base";
import { FormRegistro } from "./FormRegistro";
import { FormTarefa } from "./FormTarefa";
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

export function Registrar({ aoFechar }: { aoFechar: () => void }) {
  const { pathname } = useLocation();
  const [tipo, setTipo] = useState(() => tipoInicial(pathname));
  return (
    <Folha titulo="Registrar" aoFechar={aoFechar}>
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
      {tipo === "tarefa" && <FormTarefa aoSalvar={aoFechar} />}
      {tipo === "refeicao" && (
        <FormRegistro key={tipo} rota="refeicoes" campos={camposRefeicao} inicial={novaRefeicao()} aoSalvar={aoFechar} />
      )}
      {tipo === "atividade" && (
        <FormRegistro key={tipo} rota="atividades" campos={camposAtividade} inicial={novaAtividade()} aoSalvar={aoFechar} />
      )}
      {tipo === "peso" && (
        <FormRegistro key={tipo} rota="pesos" campos={camposPeso} inicial={novoPeso()} aoSalvar={aoFechar} />
      )}
      {tipo === "recordacao" && (
        <FormRegistro
          key={tipo}
          rota="recordacoes"
          campos={camposRecordacao()}
          inicial={novaRecordacao()}
          preparar={prepararRecordacao}
          aoSalvar={aoFechar}
        />
      )}
      {tipo === "estudo" && (
        <FormRegistro key={tipo} rota="sessoes" campos={camposSessao()} inicial={novaSessao()} aoSalvar={aoFechar} />
      )}
    </Folha>
  );
}
