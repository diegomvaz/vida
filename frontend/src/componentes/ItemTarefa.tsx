import { Link } from "react-router";

import { descreverRepeticao, diasAte, isoEm, nomeArea, prazo } from "../formato";
import type { Tarefa } from "../tipos";
import { useAcoesTarefa } from "./acoes";

export function ItemTarefa({ tarefa }: { tarefa: Tarefa }) {
  const { executar, ocupado } = useAcoesTarefa(tarefa);
  const atrasada = tarefa.proximo_prazo !== null && diasAte(tarefa.proximo_prazo) < 0;
  // Um dia depois do prazo; se estiver atrasada ou sem prazo, amanhã.
  const adiarPara = isoEm(1, tarefa.proximo_prazo && !atrasada ? tarefa.proximo_prazo : undefined);
  const extras = [
    tarefa.comodo || nomeArea(tarefa.area),
    descreverRepeticao(tarefa.repeticao, tarefa.regra_repeticao),
  ].filter(Boolean);

  return (
    <li className="item">
      <button
        className="marcar"
        aria-label={`Concluir ${tarefa.titulo}`}
        disabled={ocupado}
        onClick={() => executar("feita")}
      />
      <Link to={`/tarefas/${tarefa.id}`} className="corpo">
        <strong>
          {tarefa.titulo}
          {tarefa.prioridade === "alta" && <span className="selo">prioridade alta</span>}
        </strong>
        <small>
          {tarefa.proximo_prazo && (
            <span className={atrasada ? "atraso" : undefined}>{prazo(tarefa.proximo_prazo)}</span>
          )}
          {extras.map((e) => (
            <span key={e}>{e}</span>
          ))}
        </small>
      </Link>
      <div className="acoes">
        <button className="discreto" disabled={ocupado} onClick={() => executar("pulada")}>
          Pular
        </button>
        <button
          className="discreto"
          disabled={ocupado}
          aria-label={`Adiar ${tarefa.titulo} para ${prazo(adiarPara)}`}
          title={`Adiar para ${prazo(adiarPara)}`}
          onClick={() => executar({ adiarPara })}
        >
          Adiar
        </button>
      </div>
    </li>
  );
}
