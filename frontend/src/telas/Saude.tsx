import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Bike,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Footprints,
  HeartPulse,
  type LucideIcon,
  RotateCw,
  Utensils,
} from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

import { AbasSaude } from "../componentes/Abas";
import { Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { FormRegistro } from "../componentes/FormRegistro";
import { Azulejo, BotaoIcone, Cabecalho, Numeros, Painel, Partes, Vazio } from "../componentes/ui";
import {
  dataCurta,
  dataLonga,
  duracao,
  hora,
  isoEm,
  numero,
  partesDaData,
  plural,
  segundaDe,
  semAcento,
} from "../formato";
import { camposAtividade, camposRefeicao, REFEICOES } from "../modulos/saude";
import type { Atividade, Refeicao } from "../tipos";

function iconeDaModalidade(modalidade: string): LucideIcon {
  const m = semAcento(modalidade);
  if (/corrida|caminhada|trilha/.test(m)) return Footprints;
  if (/bici|pedal/.test(m)) return Bike;
  return /muscula|treino/.test(m) ? Dumbbell : HeartPulse;
}

function Barras({ dias }: { dias: { dia: string; minutos: number }[] }) {
  const maior = Math.max(1, ...dias.map((d) => d.minutos));
  return (
    <ul className="barras mod-saude">
      {dias.map(({ dia, minutos }) => (
        <li key={dia} title={`${dataLonga(dia)}: ${duracao(minutos)}`}>
          <div>
            {minutos > 0 && (
              <>
                {minutos}
                <i style={{ height: `${(minutos / maior) * 78}%` }} />
              </>
            )}
          </div>
          {partesDaData(dia).semana}
        </li>
      ))}
    </ul>
  );
}

export function Saude() {
  const [params, setParams] = useSearchParams();
  const [refeicao, setRefeicao] = useState<Refeicao | null>(null);
  const [atividade, setAtividade] = useState<Atividade | null>(null);
  const { enviar, enviando } = useEnviar();

  const hoje = isoEm(0);
  const pedido = params.get("dia") ?? "";
  const inicio = segundaDe(/^\d{4}-\d{2}-\d{2}$/.test(pedido) ? pedido : hoje);
  const fim = isoEm(6, inicio);
  const periodo = `de=${inicio}&ate=${fim}`;
  const refeicoes = useQuery<Refeicao[]>({
    queryKey: [`refeicoes?${periodo}`],
    placeholderData: keepPreviousData,
  });
  const atividades = useQuery<Atividade[]>({
    queryKey: [`atividades?${periodo}`],
    placeholderData: keepPreviousData,
  });
  const favoritas = useQuery<Refeicao[]>({ queryKey: ["refeicoes", "favoritas"] }).data ?? [];

  if (!refeicoes.data) return <Carregando consulta={refeicoes} />;
  if (!atividades.data) return <Carregando consulta={atividades} />;

  const soma = (lista: Atividade[]) => lista.reduce((s, a) => s + a.duracao_min, 0);
  const km = atividades.data.reduce((s, a) => s + Number(a.distancia_km ?? 0), 0);
  const semana = Array.from({ length: 7 }, (_, i) => isoEm(i, inicio)).map((dia) => {
    const doDia = atividades.data.filter((a) => a.data_hora.startsWith(dia));
    return {
      dia,
      minutos: soma(doDia),
      registros: [
        ...doDia.map((a) => ({ momento: a.data_hora, atividade: a, refeicao: null })),
        ...refeicoes.data
          .filter((r) => r.data_hora.startsWith(dia))
          .map((r) => ({ momento: r.data_hora, atividade: null, refeicao: r })),
      ].sort((a, b) => b.momento.localeCompare(a.momento)),
    };
  });
  const comRegistro = semana.filter((d) => d.registros.length > 0).reverse();
  const irPara = (passo: number) => setParams({ dia: isoEm(passo, inicio) }, { replace: true });

  return (
    <>
      <Cabecalho titulo="Saúde" sub={`Semana de ${dataCurta(inicio)} a ${dataCurta(fim)}`}>
        <button disabled={inicio === segundaDe(hoje)} onClick={() => setParams({}, { replace: true })}>
          Esta semana
        </button>
        <BotaoIcone icone={ChevronLeft} rotulo="Semana anterior" onClick={() => irPara(-7)} />
        <BotaoIcone icone={ChevronRight} rotulo="Próxima semana" disabled={fim >= hoje} onClick={() => irPara(7)} />
      </Cabecalho>
      <AbasSaude />
      <Numeros
        itens={[
          ["Refeições", refeicoes.data.length],
          ["Atividades", atividades.data.length],
          ["Tempo ativo", duracao(soma(atividades.data))],
          ["Distância", `${numero(km.toFixed(1))} km`],
        ]}
      />
      <div className="colunas">
        <div className="pilha">
          {comRegistro.length === 0 && (
            <Painel>
              <Vazio icone={Utensils} titulo="Nenhum registro nesta semana">
                <p>Use Registrar para anotar uma refeição ou uma atividade.</p>
              </Vazio>
            </Painel>
          )}
          {comRegistro.map((d) => (
            <Painel key={d.dia} titulo={dataLonga(d.dia)}>
              <ul className="itens">
                {d.registros.map(({ momento, atividade: a, refeicao: r }) =>
                  a ? (
                    <li key={a.id}>
                      <Azulejo modulo="saude" icone={iconeDaModalidade(a.modalidade)} />
                      <button className="corpo" onClick={() => setAtividade(a)}>
                        {a.modalidade}
                        <Partes
                          itens={[
                            duracao(a.duracao_min),
                            a.distancia_km && `${numero(a.distancia_km)} km`,
                            a.series.length > 0 && plural(a.series.length, "série", "séries"),
                            a.esforco && `esforço ${a.esforco} de 5`,
                          ]}
                        />
                      </button>
                      <span className="lado passa">{hora(momento)}</span>
                    </li>
                  ) : (
                    <li key={r!.id}>
                      <Azulejo modulo="saude" icone={Utensils} />
                      <button className="corpo" onClick={() => setRefeicao(r)}>
                        {r!.descricao}
                        <small>{REFEICOES[r!.tipo]}</small>
                      </button>
                      <span className="lado passa">{hora(momento)}</span>
                    </li>
                  ),
                )}
              </ul>
            </Painel>
          ))}
        </div>
        <div className="pilha">
          <Painel titulo="Minutos ativos por dia">
            <div className="recheio">
              <Barras dias={semana} />
            </div>
          </Painel>
          {favoritas.length > 0 && (
            <Painel titulo="Repetir refeição">
              <ul className="itens">
                {favoritas.map((f) => (
                  <li key={f.id}>
                    <button
                      className="corpo"
                      disabled={enviando}
                      aria-label={`Repetir ${f.descricao}`}
                      onClick={() =>
                        enviar({ rota: `refeicoes/${f.id}/repetir`, aviso: `“${f.descricao}” registrada.` })
                      }
                    >
                      {f.descricao}
                      <small>{REFEICOES[f.tipo]}</small>
                    </button>
                    <span className="lado passa">
                      <RotateCw aria-hidden="true" />
                    </span>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
        </div>
      </div>

      {refeicao && (
        <Folha titulo="Refeição" aoFechar={() => setRefeicao(null)}>
          <FormRegistro
            rota="refeicoes"
            id={refeicao.id}
            campos={camposRefeicao}
            inicial={refeicao}
            aoSalvar={() => setRefeicao(null)}
            aoExcluir={() => setRefeicao(null)}
          />
        </Folha>
      )}
      {atividade && (
        <Folha titulo="Atividade" aoFechar={() => setAtividade(null)}>
          <FormRegistro
            rota="atividades"
            id={atividade.id}
            campos={camposAtividade}
            inicial={atividade}
            aoSalvar={() => setAtividade(null)}
            aoExcluir={() => setAtividade(null)}
          />
        </Folha>
      )}
    </>
  );
}
