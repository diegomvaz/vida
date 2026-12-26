import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";

import { Carregando } from "../componentes/base";
import { ListaEventos, moduloDoEvento, modulosDoDia, Pontos } from "../componentes/ListaEventos";
import { BotaoIcone, Cabecalho, Painel } from "../componentes/ui";
import { dataLonga, isoEm, MESES, plural, rotaDoDia, segundaDe, SEMANA } from "../formato";
import type { Evento } from "../tipos";

const POR_DIA = 3;

export function Agenda() {
  const navegar = useNavigate();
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
  const adiante = consulta.data.filter((e) => e.data >= hoje && e.data.startsWith(mes)).slice(0, 8);

  return (
    <>
      <Cabecalho titulo={`${MESES[numeroMes - 1]} de ${ano}`} sub="Escolha um dia para ver tudo dele.">
        <button onClick={() => ir(hoje)}>Hoje</button>
        <BotaoIcone icone={ChevronLeft} rotulo="Mês anterior" onClick={() => mudarMes(-1)} />
        <BotaoIcone icone={ChevronRight} rotulo="Próximo mês" onClick={() => mudarMes(1)} />
      </Cabecalho>
      <div className={adiante.length ? "colunas" : undefined}>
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
                aria-label={`${dataLonga(d)}, ${plural(eventos.length, "item", "itens")}`}
                onClick={() => navegar(rotaDoDia(d))}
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
        {adiante.length > 0 && (
          <Painel titulo="Em seguida">
            <ListaEventos eventos={adiante} />
          </Painel>
        )}
      </div>
    </>
  );
}
