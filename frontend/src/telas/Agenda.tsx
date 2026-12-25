import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router";

import { Carregando } from "../componentes/base";
import { ListaEventos, moduloDoEvento, modulosDoDia, Pontos } from "../componentes/ListaEventos";
import { BotaoIcone, Cabecalho, Painel, Vazio } from "../componentes/ui";
import { dataLonga, isoEm, MESES, plural, segundaDe, SEMANA } from "../formato";
import type { Evento } from "../tipos";

const POR_DIA = 3;

export function Agenda() {
  const [params, setParams] = useSearchParams();
  const hoje = isoEm(0);
  const pedido = params.get("dia") ?? "";
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(pedido) ? pedido : hoje;
  const mes = dia.slice(0, 7);
  const [ano, numeroMes] = mes.split("-").map(Number);

  const primeiro = segundaDe(`${mes}-01`);
  const dias = Array.from({ length: 42 }, (_, i) => isoEm(i, primeiro));
  if (dias[35].slice(0, 7) !== mes) dias.length = 35;
  const consulta = useQuery<Evento[]>({
    queryKey: [`agenda?de=${dias[0]}&ate=${dias.at(-1)}`],
    placeholderData: keepPreviousData,
  });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const ir = (d: string) => setParams({ dia: d }, { replace: true });
  const mudarMes = (passo: number) => {
    const total = ano * 12 + numeroMes - 1 + passo;
    const novo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
    ir(novo === hoje.slice(0, 7) ? hoje : `${novo}-01`);
  };
  const doDia = consulta.data.filter((e) => e.data === dia);
  const adiante = consulta.data.filter((e) => e.data > dia).slice(0, 5);

  return (
    <>
      <Cabecalho titulo={`${MESES[numeroMes - 1]} de ${ano}`}>
        <button onClick={() => ir(hoje)}>Hoje</button>
        <BotaoIcone icone={ChevronLeft} rotulo="Mês anterior" onClick={() => mudarMes(-1)} />
        <BotaoIcone icone={ChevronRight} rotulo="Próximo mês" onClick={() => mudarMes(1)} />
      </Cabecalho>
      <div className="colunas">
        <div className="mes">
          {SEMANA.map((s) => (
            <small key={s}>{s}</small>
          ))}
          {dias.map((d) => {
            const eventos = consulta.data.filter((e) => e.data === d);
            // Com um a mais, mostrar “+1” ocuparia o mesmo espaço do próprio item.
            const visiveis = eventos.length === POR_DIA + 1 ? eventos : eventos.slice(0, POR_DIA);
            return (
              <button
                key={d}
                className={`${d === hoje ? "hoje" : ""}${d.slice(0, 7) !== mes ? " fora" : ""}`}
                aria-pressed={d === dia}
                aria-label={`${dataLonga(d)}, ${plural(eventos.length, "item", "itens")}`}
                onClick={() => ir(d)}
              >
                <b>{Number(d.slice(8))}</b>
                <Pontos modulos={modulosDoDia(eventos, d)} />
                {visiveis.map((e) => (
                  <span key={e.tipo + e.id} className={`evento mod-${moduloDoEvento(e)}`} title={e.titulo}>
                    {e.hora && `${e.hora} `}
                    {e.titulo}
                  </span>
                ))}
                {eventos.length > visiveis.length && (
                  <span className="mais-eventos">mais {eventos.length - visiveis.length}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="pilha">
          <Painel titulo={dataLonga(dia)}>
            {doDia.length ? (
              <ListaEventos eventos={doDia} semQuando />
            ) : (
              <Vazio icone={CalendarDays} titulo="Nada marcado neste dia" />
            )}
          </Painel>
          {adiante.length > 0 && (
            <Painel titulo="Em seguida">
              <ListaEventos eventos={adiante} />
            </Painel>
          )}
        </div>
      </div>
    </>
  );
}
