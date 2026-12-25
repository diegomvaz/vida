import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { api, consultas } from "../api";
import { Carregando } from "../componentes/base";
import { ListaEventos } from "../componentes/ListaEventos";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { dataLonga, prazo } from "../formato";
import type { DadosHoje } from "../tipos";

async function sair() {
  await api("sair", "POST");
  consultas.clear();
  window.location.assign("/entrar");
}

export function Hoje() {
  const consulta = useQuery<DadosHoje>({ queryKey: ["hoje"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const { data, atrasadas, do_dia, compromissos, registros, aniversarios, recordacoes } = consulta.data;

  return (
    <>
      <header className="topo">
        <h1>{dataLonga(data)}</h1>
        <button className="discreto" onClick={sair}>
          Sair
        </button>
      </header>

      {atrasadas.length + do_dia.length === 0 && (
        <p className="vazio">Nenhuma tarefa pendente para hoje.</p>
      )}
      {do_dia.length > 0 && (
        <section>
          <h2>Para hoje</h2>
          <ul className="lista">
            {do_dia.map((t) => (
              <ItemTarefa key={t.id} tarefa={t} />
            ))}
          </ul>
        </section>
      )}
      {atrasadas.length > 0 && (
        <section>
          <h2>De outros dias</h2>
          <ul className="lista">
            {atrasadas.map((t) => (
              <ItemTarefa key={t.id} tarefa={t} />
            ))}
          </ul>
        </section>
      )}
      {compromissos.length > 0 && (
        <section>
          <h2>Próximos compromissos</h2>
          <ListaEventos eventos={compromissos} />
        </section>
      )}
      {recordacoes.length > 0 && (
        <section>
          <h2>Neste dia</h2>
          <ul className="simples">
            {recordacoes.map((r) => (
              <li key={r.id}>
                <Link to={r.rota}>{r.titulo}</Link>
                <small>há {r.anos === 1 ? "1 ano" : `${r.anos} anos`}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {aniversarios.length > 0 && (
        <section>
          <h2>Aniversários</h2>
          <ul className="simples">
            {aniversarios.map((a) => (
              <li key={a.pessoa}>
                <Link to={`/pessoas/${a.pessoa}`}>{a.nome}</Link>
                <small>
                  {prazo(a.data)}
                  {a.idade ? `, ${a.idade} anos` : ""}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {registros.length > 0 && (
        <section>
          <h2>Registros de hoje</h2>
          <ul className="simples">
            {registros.map((r) => (
              <li key={r.id}>
                <Link to={r.rota}>{r.titulo}</Link>
                <small>{r.detalhe}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
