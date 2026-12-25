import { useState } from "react";
import { useLocation } from "react-router";

import { camposSessao, novaSessao } from "../modulos/estudos";
import { camposRecordacao, novaRecordacao, prepararRecordacao } from "../modulos/recordacoes";
import { camposAtividade, camposRefeicao, novaAtividade, novaRefeicao } from "../modulos/saude";
import { Folha } from "./base";
import { FormRegistro } from "./FormRegistro";
import { FormTarefa } from "./FormTarefa";

const TIPOS = {
  tarefa: "Tarefa",
  refeicao: "Refeição",
  atividade: "Atividade",
  recordacao: "Recordação",
  estudo: "Estudo",
};
type Tipo = keyof typeof TIPOS;

/** Começa pelo tipo mais provável para a tela em que a pessoa está. */
function tipoInicial(caminho: string): Tipo {
  if (caminho.startsWith("/saude")) return "refeicao";
  if (caminho.startsWith("/recordacoes") || caminho.startsWith("/mapa")) return "recordacao";
  return caminho.startsWith("/estudos") ? "estudo" : "tarefa";
}

export function Registrar({ aoFechar }: { aoFechar: () => void }) {
  const { pathname } = useLocation();
  const [tipo, setTipo] = useState(() => tipoInicial(pathname));
  return (
    <Folha titulo="Registrar" aoFechar={aoFechar}>
      <div className="linha tipos" role="group" aria-label="O que registrar">
        {Object.entries(TIPOS).map(([valor, nome]) => (
          <button
            key={valor}
            type="button"
            className="opcao"
            aria-pressed={tipo === valor}
            onClick={() => setTipo(valor as Tipo)}
          >
            {nome}
          </button>
        ))}
      </div>
      {tipo === "tarefa" && <FormTarefa aoSalvar={aoFechar} />}
      {tipo === "refeicao" && (
        <FormRegistro rota="refeicoes" campos={camposRefeicao} inicial={novaRefeicao()} aoSalvar={aoFechar} />
      )}
      {tipo === "atividade" && (
        <FormRegistro rota="atividades" campos={camposAtividade} inicial={novaAtividade()} aoSalvar={aoFechar} />
      )}
      {tipo === "recordacao" && (
        <FormRegistro
          rota="recordacoes"
          campos={camposRecordacao()}
          inicial={novaRecordacao()}
          preparar={prepararRecordacao}
          aoSalvar={aoFechar}
        />
      )}
      {tipo === "estudo" && (
        <FormRegistro rota="sessoes" campos={camposSessao()} inicial={novaSessao()} aoSalvar={aoFechar} />
      )}
    </Folha>
  );
}
