import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { FormRegistro } from "../componentes/FormRegistro";
import { dataCurta, dataLonga, duracao, hora, isoEm, numero, segundaDe } from "../formato";
import { camposAtividade, camposRefeicao, REFEICOES } from "../modulos/saude";
import type { Atividade, Refeicao } from "../tipos";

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

  const minutos = atividades.data.reduce((s, a) => s + a.duracao_min, 0);
  const km = atividades.data.reduce((s, a) => s + Number(a.distancia_km ?? 0), 0);
  const dias = Array.from({ length: 7 }, (_, i) => isoEm(i, inicio))
    .map((dia) => ({
      dia,
      refeicoes: refeicoes.data.filter((r) => r.data_hora.startsWith(dia)).reverse(),
      atividades: atividades.data.filter((a) => a.data_hora.startsWith(dia)).reverse(),
    }))
    .filter((d) => d.refeicoes.length + d.atividades.length > 0)
    .reverse();
  const irPara = (passo: number) => setParams({ dia: isoEm(passo, inicio) }, { replace: true });

  return (
    <>
      <header className="topo">
        <h1>Saúde</h1>
        <Link to="/saude/medico" className="botao">
          Acompanhamento médico
        </Link>
      </header>

      {favoritas.length > 0 && (
        <section>
          <h2>Repetir agora</h2>
          <div className="linha">
            {favoritas.map((f) => (
              <button
                key={f.id}
                disabled={enviando}
                onClick={() =>
                  enviar({ rota: `refeicoes/${f.id}/repetir`, aviso: `“${f.descricao}” registrada.` })
                }
              >
                {f.descricao}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <header className="topo">
          <h2>
            {dataCurta(inicio)} a {dataCurta(fim)}
          </h2>
          <span className="linha">
            <button aria-label="Semana anterior" onClick={() => irPara(-7)}>
              ‹
            </button>
            <button aria-label="Próxima semana" disabled={fim >= hoje} onClick={() => irPara(7)}>
              ›
            </button>
          </span>
        </header>
        <dl className="fatos">
          <div>
            <dt>Refeições</dt>
            <dd>{refeicoes.data.length}</dd>
          </div>
          <div>
            <dt>Atividades</dt>
            <dd>{atividades.data.length}</dd>
          </div>
          <div>
            <dt>Tempo ativo</dt>
            <dd>{duracao(minutos)}</dd>
          </div>
          {km > 0 && (
            <div>
              <dt>Distância</dt>
              <dd>{numero(km.toFixed(2))} km</dd>
            </div>
          )}
        </dl>
      </section>

      {dias.length === 0 && (
        <p className="vazio">Nenhum registro nesta semana. Toque em + para anotar uma refeição ou atividade.</p>
      )}
      {dias.map((d) => (
        <section key={d.dia}>
          <h2 className="frase">{dataLonga(d.dia)}</h2>
          <ul className="simples">
            {d.atividades.map((a) => (
              <li key={a.id}>
                <button className="abrir" onClick={() => setAtividade(a)}>
                  {a.modalidade}
                  <small className="bloco">
                    {[
                      duracao(a.duracao_min),
                      a.distancia_km && `${numero(a.distancia_km)} km`,
                      a.series.length > 0 && `${a.series.length} séries`,
                      a.esforco && `esforço ${a.esforco} de 5`,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </small>
                </button>
                <small>{hora(a.data_hora)}</small>
              </li>
            ))}
            {d.refeicoes.map((r) => (
              <li key={r.id}>
                <button className="abrir" onClick={() => setRefeicao(r)}>
                  {r.descricao}
                  <small className="bloco">{REFEICOES[r.tipo]}</small>
                </button>
                <small>{hora(r.data_hora)}</small>
              </li>
            ))}
          </ul>
        </section>
      ))}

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
