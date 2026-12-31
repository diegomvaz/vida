import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CircleCheckBig, NotebookPen, TriangleAlert } from "lucide-react";
import { Link } from "react-router";

import { Carregando } from "../componentes/base";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { AniversariosEmDestaque, Lembrancas, Semana } from "../componentes/dia";
import { ListaEventos } from "../componentes/ListaEventos";
import { NovaRapida } from "../componentes/NovaRapida";
import { Azulejo, Cabecalho, moduloDaRota, Painel, Vazio } from "../componentes/ui";
import { dataLonga, plural } from "../formato";
import type { DadosHoje, Sistema } from "../tipos";

/** Só aparece quando o backup ou o Google Drive precisam de atenção. */
function Avisos() {
  const avisos = useQuery<Sistema>({ queryKey: ["sistema"] }).data?.avisos ?? [];
  return avisos.map((aviso) => (
    <Link key={aviso} to="/configuracoes" className="alerta-sistema">
      <TriangleAlert aria-hidden="true" />
      <span>{aviso}</span>
      <b>Resolver</b>
    </Link>
  ));
}

export function Hoje() {
  const consulta = useQuery<DadosHoje>({ queryKey: ["hoje"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const { data, atrasadas, do_dia, compromissos, registros, aniversarios, recordacoes, neste_dia } =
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
      <Avisos />
      <Semana dia={data} />
      <AniversariosEmDestaque dia={data} aniversarios={aniversarios} />
      <Lembrancas dia={data} recordacoes={recordacoes} nesteDia={neste_dia} />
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
        </div>
      </div>
    </>
  );
}
