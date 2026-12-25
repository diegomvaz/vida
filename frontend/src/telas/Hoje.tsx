import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CircleCheckBig, NotebookPen } from "lucide-react";
import { Link } from "react-router";

import { Carregando } from "../componentes/base";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { ListaEventos, modulosDoDia, Pontos } from "../componentes/ListaEventos";
import { NovaRapida } from "../componentes/NovaRapida";
import { Avatar, Azulejo, Cabecalho, moduloDaRota, Painel, Vazio } from "../componentes/ui";
import { dataLonga, isoEm, partesDaData, plural, prazo, segundaDe } from "../formato";
import type { DadosHoje, Evento } from "../tipos";

function Semana({ hoje }: { hoje: string }) {
  const inicio = segundaDe(hoje);
  const eventos =
    useQuery<Evento[]>({ queryKey: [`agenda?de=${inicio}&ate=${isoEm(6, inicio)}`] }).data ?? [];
  return (
    <nav className="semana" aria-label="Esta semana">
      {Array.from({ length: 7 }, (_, i) => isoEm(i, inicio)).map((dia) => {
        const { dia: numero, semana } = partesDaData(dia);
        const quantos = eventos.filter((e) => e.data === dia).length;
        return (
          <Link
            key={dia}
            to={`/agenda?dia=${dia}`}
            className={dia === hoje ? "hoje" : dia < hoje ? "passado" : undefined}
            aria-label={`${dataLonga(dia)}, ${plural(quantos, "item", "itens")}`}
          >
            <small>{semana}</small>
            <b>{numero}</b>
            <Pontos modulos={modulosDoDia(eventos, dia)} />
          </Link>
        );
      })}
    </nav>
  );
}

export function Hoje() {
  const consulta = useQuery<DadosHoje>({ queryKey: ["hoje"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const { data, atrasadas, do_dia, compromissos, registros, aniversarios, recordacoes } =
    consulta.data;
  const pendentes = atrasadas.length + do_dia.length;
  const resumo = [
    pendentes ? plural(pendentes, "tarefa para fazer", "tarefas para fazer") : "Nenhuma tarefa pendente",
    compromissos.length > 0 &&
      `${plural(compromissos.length, "compromisso", "compromissos")} nas próximas duas semanas`,
  ]
    .filter(Boolean)
    .join(" e ");

  return (
    <>
      <Cabecalho titulo={dataLonga(data)} sub={`${resumo}.`} />
      <Semana hoje={data} />
      <div className="colunas">
        <div className="pilha">
          <Painel titulo="Tarefas" total={pendentes} acao={<Link className="botao discreto" to="/tarefas">Ver todas</Link>}>
            {pendentes === 0 && (
              <Vazio icone={CircleCheckBig} titulo="Tudo em dia">
                <p>Nada pendente para hoje.</p>
              </Vazio>
            )}
            {do_dia.length > 0 && (
              <ul className="itens">
                {do_dia.map((t) => (
                  <ItemTarefa key={t.id} tarefa={t} semPrazo />
                ))}
              </ul>
            )}
            {atrasadas.length > 0 && (
              <>
                <h3 className="subtitulo">De outros dias</h3>
                <ul className="itens">
                  {atrasadas.map((t) => (
                    <ItemTarefa key={t.id} tarefa={t} />
                  ))}
                </ul>
              </>
            )}
            <NovaRapida prazo={data} rotulo="Adicionar tarefa para hoje" />
          </Painel>
          <Painel titulo="Registros de hoje" total={registros.length}>
            {registros.length ? (
              <ul className="itens">
                {registros.map((r) => (
                  <li key={r.id}>
                    <Azulejo modulo={moduloDaRota(r.rota)} />
                    <Link to={r.rota} className="corpo">
                      {r.titulo}
                    </Link>
                    <span className="lado passa">{r.detalhe}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio icone={NotebookPen} titulo="Nada registrado ainda">
                <p>Refeições, treinos, estudos e tarefas feitas hoje aparecem aqui.</p>
              </Vazio>
            )}
          </Painel>
        </div>

        <div className="pilha">
          <Painel titulo="Próximos compromissos">
            {compromissos.length ? (
              <ListaEventos eventos={compromissos.slice(0, 6)} />
            ) : (
              <Vazio icone={CalendarCheck} titulo="Agenda livre">
                <p>Consultas, exames, provas e entregas das próximas duas semanas aparecem aqui.</p>
              </Vazio>
            )}
          </Painel>
          {recordacoes.length > 0 && (
            <Painel titulo="Neste dia">
              <ul className="itens">
                {recordacoes.map((r) => (
                  <li key={r.id}>
                    <Azulejo modulo="recordacoes" />
                    <Link to={r.rota} className="corpo">
                      {r.titulo}
                      <small>há {plural(r.anos, "ano", "anos")}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
          {aniversarios.length > 0 && (
            <Painel titulo="Aniversários">
              <ul className="itens">
                {aniversarios.map((a) => (
                  <li key={a.pessoa}>
                    <Avatar nome={a.nome} />
                    <Link to={`/pessoas/${a.pessoa}`} className="corpo">
                      {a.nome}
                      {a.idade && <small>{a.idade} anos</small>}
                    </Link>
                    <span className="lado passa">{prazo(a.data)}</span>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
        </div>
      </div>
    </>
  );
}
