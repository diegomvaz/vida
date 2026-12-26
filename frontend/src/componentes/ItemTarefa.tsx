import { CalendarClock, Paperclip, Repeat, SkipForward } from "lucide-react";
import { Link } from "react-router";

import { descreverRepeticao, diasAte, isoEm, nomeArea, prazo } from "../formato";
import type { Tarefa } from "../tipos";
import { useAcoesTarefa } from "./acoes";
import { contarArquivos } from "./Anexos";
import { useNomes } from "./nomes";
import { Avatares, BotaoIcone, Partes, Selo } from "./ui";

export function ItemTarefa({ tarefa, semPrazo }: { tarefa: Tarefa; semPrazo?: boolean }) {
  const { executar, ocupado } = useAcoesTarefa(tarefa);
  const { nomes } = useNomes();
  const dias = tarefa.proximo_prazo === null ? null : diasAte(tarefa.proximo_prazo);
  const atrasada = dias !== null && dias < 0;
  // Um dia depois do prazo; se estiver atrasada ou sem prazo, amanhã.
  const adiarPara = isoEm(1, tarefa.proximo_prazo && !atrasada ? tarefa.proximo_prazo : undefined);
  const repeticao = descreverRepeticao(tarefa.repeticao, tarefa.regra_repeticao);

  return (
    <li className={tarefa.prioridade === "alta" ? "alta" : undefined}>
      <button
        className="marcar"
        aria-label={`Concluir ${tarefa.titulo}`}
        title="Concluir"
        disabled={ocupado}
        onClick={() => executar("feita")}
      />
      <Link to={`/tarefas/${tarefa.id}`} className="corpo">
        {tarefa.titulo}
        <Partes
          itens={[
            tarefa.proximo_prazo && !(semPrazo && dias === 0) && (
              <span className={`so-estreito${atrasada ? " atraso" : ""}`}>
                {prazo(tarefa.proximo_prazo)}
              </span>
            ),
            tarefa.prioridade === "alta" && "prioridade alta",
            nomeArea(tarefa.area),
            tarefa.arquivos.length > 0 && (
              <>
                <Paperclip aria-hidden="true" style={{ width: 12, height: 12, verticalAlign: -1 }} />{" "}
                {contarArquivos(tarefa.arquivos.length)}
              </>
            ),
            repeticao && (
              <>
                <Repeat aria-hidden="true" style={{ width: 12, height: 12, verticalAlign: -1 }} />{" "}
                {repeticao}
              </>
            ),
          ]}
        />
      </Link>
      {tarefa.pessoas.length > 0 && (
        <span className="passa">
          <Avatares nomes={nomes(tarefa.pessoas)} />
        </span>
      )}
      {tarefa.proximo_prazo && !(semPrazo && dias === 0) && (
        <span className="passa so-largo">
          <Selo tom={atrasada ? "alerta" : dias === 0 ? "bom" : "neutro"}>
            {prazo(tarefa.proximo_prazo)}
          </Selo>
        </span>
      )}
      <div className="acoes">
        <BotaoIcone
          icone={CalendarClock}
          rotulo={`Adiar para ${prazo(adiarPara)}`}
          disabled={ocupado}
          onClick={() => executar({ adiarPara })}
        />
        <BotaoIcone
          icone={SkipForward}
          rotulo="Pular desta vez"
          disabled={ocupado}
          onClick={() => executar("pulada")}
        />
      </div>
    </li>
  );
}
