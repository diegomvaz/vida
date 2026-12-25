import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";

import { Carregando } from "../componentes/base";
import { ListaEventos } from "../componentes/ListaEventos";
import { dataLonga, isoEm, MESES, segundaDe, SEMANA } from "../formato";
import type { Evento } from "../tipos";

export function Agenda() {
  const [params, setParams] = useSearchParams();
  const hoje = isoEm(0);
  const mes = /^\d{4}-\d{2}$/.test(params.get("mes") ?? "") ? params.get("mes")! : hoje.slice(0, 7);
  const dia = params.get("dia");
  const consulta = useQuery<Evento[]>({
    queryKey: [`agenda?mes=${mes}`],
    placeholderData: keepPreviousData,
  });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const [ano, numeroMes] = mes.split("-").map(Number);
  const irPara = (passo: number) => {
    const total = ano * 12 + numeroMes - 1 + passo;
    const novo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
    setParams({ mes: novo }, { replace: true });
  };
  const primeiro = segundaDe(`${mes}-01`);
  const dias = Array.from({ length: 42 }, (_, i) => isoEm(i, primeiro));
  if (dias[35].slice(0, 7) !== mes) dias.length = 35;
  if (dias[28].slice(0, 7) !== mes) dias.length = 28;
  const visiveis = dia ? consulta.data.filter((e) => e.data === dia) : consulta.data;

  return (
    <>
      <header className="topo">
        <h1>
          {MESES[numeroMes - 1]} de {ano}
        </h1>
        <span className="linha">
          <button aria-label="Mês anterior" onClick={() => irPara(-1)}>
            ‹
          </button>
          <button aria-label="Próximo mês" onClick={() => irPara(1)}>
            ›
          </button>
        </span>
      </header>
      <div className="calendario">
        {SEMANA.map((s) => (
          <small key={s}>{s}</small>
        ))}
        {dias.map((d) => {
          const quantos = consulta.data.filter((e) => e.data === d).length;
          return d.slice(0, 7) !== mes ? (
            <span key={d} />
          ) : (
            <button
              key={d}
              className={d === hoje ? "hoje" : undefined}
              aria-pressed={d === dia}
              aria-label={`${dataLonga(d)}, ${quantos === 1 ? "1 item" : `${quantos} itens`}`}
              onClick={() => setParams(d === dia ? { mes } : { mes, dia: d }, { replace: true })}
            >
              {Number(d.slice(8))}
              <i>{"•".repeat(Math.min(3, quantos))}</i>
            </button>
          );
        })}
      </div>
      <section>
        <h2>{dia ? dataLonga(dia) : "O mês todo"}</h2>
        {visiveis.length ? (
          <ListaEventos eventos={visiveis} />
        ) : (
          <p className="vazio">Nada marcado {dia ? "neste dia" : "neste mês"}.</p>
        )}
      </section>
    </>
  );
}
