import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bike, Check, Dumbbell, Footprints, HeartPulse, type LucideIcon, Plus } from "lucide-react";
import { useState } from "react";

import { AbasSaude } from "../componentes/Abas";
import { Barras } from "../componentes/Barras";
import { Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { FormRegistro } from "../componentes/FormRegistro";
import { SeletorPeriodo, usePeriodo } from "../componentes/Periodo";
import { Cabecalho, DataBloco, Numeros, Painel, Partes, Vazio } from "../componentes/ui";
import {
  dataLonga,
  diasAte,
  MESES,
  numero,
  partesDaData,
  plural,
  segundaDe,
  semAcento,
  SEMANA,
} from "../formato";
import { camposAtividade, MODALIDADES, novaAtividade } from "../modulos/saude";
import type { Atividade } from "../tipos";

function iconeDaModalidade(modalidade: string): LucideIcon {
  const m = semAcento(modalidade);
  if (/corrida|caminhada|trilha/.test(m)) return Footprints;
  if (/bici|pedal/.test(m)) return Bike;
  return /muscula|treino/.test(m) ? Dumbbell : HeartPulse;
}

/** Duas atividades no mesmo dia contam como um dia de exercício. */
const contarDias = (atividades: Atividade[]) => new Set(atividades.map((a) => a.data)).size;

export function Atividades() {
  const periodo = usePeriodo();
  const { tipo, de, ate, hoje, anterior } = periodo;
  const [folha, setFolha] = useState<Atividade | { data: string } | null>(null);
  const { enviar, enviando } = useEnviar();
  const consulta = useQuery<Atividade[]>({
    queryKey: [`atividades?de=${de}&ate=${ate}`],
    placeholderData: keepPreviousData,
  });
  const antes =
    useQuery<Atividade[]>({ queryKey: [`atividades?de=${anterior.de}&ate=${anterior.ate}`] }).data ?? [];
  const deHoje = useQuery<Atividade[]>({ queryKey: [`atividades?de=${hoje}&ate=${hoje}`] }).data ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const atividades = consulta.data;
  const dias = contarDias(atividades);
  const semanas = periodo.decorridos / 7;
  const porTipo = [...new Set(atividades.map((a) => a.modalidade))]
    .map((modalidade) => ({
      modalidade,
      dias: contarDias(atividades.filter((a) => a.modalidade === modalidade)),
    }))
    .sort((a, b) => b.dias - a.dias);
  const sugeridas = [...new Set([...porTipo.map((t) => t.modalidade), ...MODALIDADES])].slice(0, 6);
  const nomeAnterior = { semana: "Semana anterior", mes: "Mês anterior", ano: "Ano anterior" }[tipo];
  const fechar = () => setFolha(null);

  function abrirDia(dia: string) {
    const doDia = atividades.filter((a) => a.data === dia);
    if (doDia.length > 1 && tipo !== "semana") periodo.ir("semana", dia);
    else setFolha(doDia[0] ?? { data: dia });
  }

  return (
    <>
      <Cabecalho titulo="Atividades físicas" sub="Em quantos dias você se exercitou.">
        <button className="principal" onClick={() => setFolha({ data: hoje })}>
          <Plus aria-hidden="true" />
          Registrar exercício
        </button>
      </Cabecalho>
      <AbasSaude />
      <SeletorPeriodo periodo={periodo} />
      <Numeros
        itens={[
          ["Dias com exercício", `${dias} de ${periodo.decorridos}`],
          tipo === "semana"
            ? ["Tipos diferentes", porTipo.length]
            : ["Média por semana", semanas ? plural(+(dias / semanas).toFixed(1), "dia", "dias").replace(".", ",") : "0 dias"],
          [nomeAnterior, plural(contarDias(antes), "dia", "dias")],
        ]}
      />
      <div className="colunas">
        <div className="pilha">
          <Painel titulo={tipo === "ano" ? "Dias com exercício por mês" : "Dias com exercício"}>
            <div className="recheio mod-saude">
              {tipo === "ano" ? (
                <Barras
                  resumo="Toque em um mês para abrir"
                  formatar={(v) => plural(v, "dia", "dias")}
                  itens={MESES.map((mes, i) => {
                    const prefixo = `${de.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
                    return {
                      chave: prefixo,
                      rotulo: mes.slice(0, 3),
                      titulo: mes,
                      valor: contarDias(atividades.filter((a) => a.data.startsWith(prefixo))),
                      aoClicar: () => periodo.ir("mes", `${prefixo}-01`),
                    };
                  })}
                />
              ) : (
                <div className="dias-mes">
                  {SEMANA.map((s) => (
                    <small key={s}>{s}</small>
                  ))}
                  {Array.from({ length: diasAte(de) - diasAte(segundaDe(de)) }, (_, i) => (
                    <span key={i} />
                  ))}
                  {periodo.dias.map((dia) => {
                    const doDia = atividades.filter((a) => a.data === dia);
                    const nomes = doDia.map((a) => a.modalidade).join(", ");
                    return (
                      <button
                        key={dia}
                        className={`${doDia.length ? "feito" : ""}${dia === hoje ? " atual" : ""}`}
                        disabled={dia > hoje}
                        title={nomes || undefined}
                        aria-label={`${dataLonga(dia)}: ${nomes || "sem exercício registrado"}`}
                        onClick={() => abrirDia(dia)}
                      >
                        {partesDaData(dia).dia}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Painel>
          {tipo !== "ano" && (
            <Painel titulo="Registros" total={atividades.length}>
              {atividades.length ? (
                <ul className="itens">
                  {atividades.map((a) => (
                    <li key={a.id}>
                      <DataBloco iso={a.data} modulo="saude" />
                      <button className="corpo" onClick={() => setFolha(a)}>
                        {a.modalidade}
                        <Partes
                          itens={[
                            partesDaData(a.data).semana,
                            a.distancia_km && `${numero(a.distancia_km)} km`,
                            a.series.length > 0 && plural(a.series.length, "série", "séries"),
                            a.esforco && `esforço ${a.esforco} de 5`,
                            a.observacao,
                          ]}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio icone={HeartPulse} titulo="Nenhum exercício neste período">
                  <p>Toque em um dia para registrar.</p>
                </Vazio>
              )}
            </Painel>
          )}
        </div>
        <div className="pilha">
          <Painel titulo="Fiz hoje">
            <div className="recheio">
              <div className="linha">
                {sugeridas.map((modalidade) => {
                  const feita = deHoje.some((a) => a.modalidade === modalidade);
                  const Icone = feita ? Check : iconeDaModalidade(modalidade);
                  return (
                    <button
                      key={modalidade}
                      className="opcao"
                      aria-pressed={feita}
                      disabled={enviando || feita}
                      onClick={() =>
                        enviar({
                          rota: "atividades",
                          dados: { modalidade },
                          aviso: `${modalidade} registrada hoje.`,
                        })
                      }
                    >
                      <Icone aria-hidden="true" />
                      {modalidade}
                    </button>
                  );
                })}
              </div>
            </div>
          </Painel>
          {porTipo.length > 0 && (
            <Painel titulo="Dias por tipo">
              <div className="recheio">
                {porTipo.map((t) => (
                  <div key={t.modalidade} className="progresso mod-saude">
                    <span>
                      {t.modalidade} <b>{plural(t.dias, "dia", "dias")}</b>
                    </span>
                    <progress max={porTipo[0].dias} value={t.dias} aria-label={t.modalidade} />
                  </div>
                ))}
              </div>
            </Painel>
          )}
        </div>
      </div>
      {folha && (
        <Folha titulo={"id" in folha ? "Editar exercício" : "Registrar exercício"} aoFechar={fechar}>
          <FormRegistro
            rota="atividades"
            id={"id" in folha ? folha.id : undefined}
            campos={camposAtividade}
            inicial={"id" in folha ? folha : { ...novaAtividade(), data: folha.data }}
            aoSalvar={fechar}
            aoExcluir={fechar}
          />
        </Folha>
      )}
    </>
  );
}
