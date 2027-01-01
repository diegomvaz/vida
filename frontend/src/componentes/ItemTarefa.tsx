import { CalendarClock, Flag, Paperclip, Repeat, SkipForward } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { descreverRepeticao, diasAte, nomeArea, prazo } from "../formato";
import type { Tarefa } from "../tipos";
import { useAcoesTarefa } from "./acoes";
import { contarArquivos } from "./Anexos";
import { MudarDia } from "./MudarDia";
import { Avatares, BotaoIcone, Partes, Selo } from "./ui";

export function ItemTarefa({ tarefa, semPrazo }: { tarefa: Tarefa; semPrazo?: boolean }) {
  const { executar, ocupado } = useAcoesTarefa(tarefa);
  const [mudandoDia, setMudandoDia] = useState(false);
  const dias = tarefa.proximo_prazo === null ? null : diasAte(tarefa.proximo_prazo);
  const atrasada = dias !== null && dias < 0;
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
            tarefa.prioridade === "alta" && (
              <span className="prioridade">
                <Flag aria-hidden="true" /> prioridade alta
              </span>
            ),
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
          <Avatares pessoas={tarefa.pessoas} />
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
        {tarefa.repeticao !== "nenhuma" && (
          <BotaoIcone
            icone={SkipForward}
            rotulo="Pular desta vez"
            disabled={ocupado}
            onClick={() => executar("pulada")}
          />
        )}
        <BotaoIcone
          icone={CalendarClock}
          rotulo="Mudar o dia"
          disabled={ocupado}
          onClick={() => setMudandoDia(true)}
        />
        {mudandoDia && (
          <MudarDia
            tarefa={tarefa}
            aoFechar={() => setMudandoDia(false)}
            aoEscolher={(adiarPara) => {
              setMudandoDia(false);
              executar({ adiarPara });
            }}
          />
        )}
      </div>
    </li>
  );
}
