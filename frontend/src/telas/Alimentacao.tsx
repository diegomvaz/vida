import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, RotateCw, Scale, Utensils } from "lucide-react";
import { type FormEvent, useState } from "react";

import { AbasSaude } from "../componentes/Abas";
import { Barras } from "../componentes/Barras";
import { Carregando, Folha } from "../componentes/base";
import { useEnviar } from "../componentes/enviar";
import { type CampoDef, FormRegistro } from "../componentes/FormRegistro";
import { LinhaTempo } from "../componentes/LinhaTempo";
import { type Periodo, SeletorPeriodo, usePeriodo } from "../componentes/Periodo";
import { Azulejo, Cabecalho, Numeros, Painel, Partes, Vazio } from "../componentes/ui";
import { dataCurta, dataLonga, hora, isoEm, MESES, numero, partesDaData, plural } from "../formato";
import { camposPeso, camposRefeicao, novaRefeicao, REFEICOES } from "../modulos/saude";
import type { DiaAlimentar, Peso, Refeicao } from "../tipos";

const kcal = (v: number) => `${Math.round(v).toLocaleString("pt-BR")} kcal`;
const quilos = (v: number | string) => `${numero(Number(v).toFixed(1))} kg`;
const variacao = (v: number) =>
  Math.abs(v) < 0.05 ? "estável" : `${v > 0 ? "+" : "−"}${quilos(Math.abs(v))}`;

/** A média considera só dias com alguma caloria informada. */
function mediaDiaria(dias: DiaAlimentar[]) {
  const com = dias.filter((d) => d.calorias !== null);
  return com.length ? com.reduce((s, d) => s + d.calorias!, 0) / com.length : null;
}

/** Os pesos vêm do mais novo para o mais antigo. */
const mudancaDePeso = (pesos: Peso[]) =>
  pesos.length > 1 ? Number(pesos[0].peso_kg) - Number(pesos.at(-1)!.peso_kg) : null;

type Aberto = { titulo: string; rota: string; id?: string; campos: CampoDef[]; inicial: object };

export function Alimentacao() {
  const periodo = usePeriodo();
  const { de, ate, tipo, hoje } = periodo;
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const { enviar, enviando } = useEnviar();
  const filtro = `de=${de}&ate=${ate}`;
  const consulta = useQuery<DiaAlimentar[]>({
    queryKey: [`refeicoes/por-dia?${filtro}`],
    placeholderData: keepPreviousData,
  });
  const todosPesos = useQuery<Peso[]>({ queryKey: ["pesos"] });
  const favoritas = useQuery<Refeicao[]>({ queryKey: ["refeicoes", "favoritas"] }).data ?? [];
  if (!consulta.data) return <Carregando consulta={consulta} />;
  if (!todosPesos.data) return <Carregando consulta={todosPesos} />;

  const dias = consulta.data;
  const pesos = todosPesos.data.filter((p) => p.data >= de && p.data <= ate);
  const total = dias.reduce((s, d) => s + (d.calorias ?? 0), 0);
  const media = mediaDiaria(dias);
  const mudanca = mudancaDePeso(pesos);
  const semCalorias = dias.reduce((s, d) => s + d.sem_calorias, 0);
  const ultimo = todosPesos.data.find((p) => p.data <= ate);
  const fechar = () => setAberto(null);
  const abrirRefeicao = (r: Refeicao) =>
    setAberto({ titulo: "Editar refeição", rota: "refeicoes", id: r.id, campos: camposRefeicao, inicial: r });
  const abrirPeso = (p: Peso) =>
    setAberto({ titulo: "Editar peso", rota: "pesos", id: p.id, campos: camposPeso, inicial: p });

  return (
    <>
      <Cabecalho titulo="Alimentação e peso" sub="Calorias e peso ao longo do tempo.">
        <button
          className="principal"
          onClick={() =>
            setAberto({ titulo: "Registrar refeição", rota: "refeicoes", campos: camposRefeicao, inicial: novaRefeicao() })
          }
        >
          <Plus aria-hidden="true" />
          Registrar refeição
        </button>
      </Cabecalho>
      <AbasSaude />
      <SeletorPeriodo periodo={periodo} />
      <Numeros
        itens={[
          ["Total no período", total ? kcal(total) : "sem registro"],
          ["Média por dia", media === null ? "sem registro" : kcal(media)],
          [ultimo ? `Peso em ${dataCurta(ultimo.data)}` : "Peso", ultimo ? quilos(ultimo.peso_kg) : "sem registro"],
          ["Mudança no período", mudanca === null ? "sem comparação" : variacao(mudanca)],
        ]}
      />
      <div className="colunas">
        <div className="pilha">
          <Painel titulo={tipo === "ano" ? "Calorias por dia, em média" : "Calorias por dia"}>
            <div className="recheio">
              <GraficoCalorias dias={dias} periodo={periodo} />
              {semCalorias > 0 && (
                <small>
                  {plural(semCalorias, "refeição está", "refeições estão")} sem calorias e não{" "}
                  {semCalorias === 1 ? "entra" : "entram"} na conta.
                </small>
              )}
            </div>
          </Painel>
          <Painel titulo="Peso">
            {pesos.length > 0 ? (
              <GraficoPeso key={filtro} pesos={[...pesos].reverse()} />
            ) : (
              <Vazio icone={Scale} titulo="Nenhum peso neste período" />
            )}
          </Painel>
          {tipo === "semana" ? (
            <RefeicoesDaSemana dias={dias} periodo={periodo} pesos={pesos} aoAbrir={abrirRefeicao} />
          ) : (
            <TabelaPeriodo dias={dias} periodo={periodo} pesos={pesos} />
          )}
        </div>
        <div className="pilha">
          <PesoDoDia key={todosPesos.data[0]?.atualizado_em ?? ""} pesos={todosPesos.data} hoje={hoje} aoAbrir={abrirPeso} />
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
                      <Partes itens={[REFEICOES[f.tipo], f.calorias !== null && kcal(f.calorias)]} />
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
      {aberto && (
        <Folha titulo={aberto.titulo} aoFechar={fechar}>
          <FormRegistro {...aberto} aoSalvar={fechar} aoExcluir={fechar} />
        </Folha>
      )}
    </>
  );
}

/** Meses do ano, cada um com os seus dias e pesos. */
const porMes = (ano: string, dias: DiaAlimentar[], pesos: Peso[]) =>
  MESES.map((nome, i) => {
    const prefixo = `${ano}-${String(i + 1).padStart(2, "0")}`;
    return {
      nome,
      prefixo,
      dias: dias.filter((d) => d.data.startsWith(prefixo)),
      pesos: pesos.filter((p) => p.data.startsWith(prefixo)),
    };
  });

function GraficoCalorias({ dias, periodo: p }: { dias: DiaAlimentar[]; periodo: Periodo }) {
  if (p.tipo === "ano")
    return (
      <Barras
        resumo="Toque em um mês para abrir"
        formatar={kcal}
        itens={porMes(p.de.slice(0, 4), dias, []).map((m) => ({
          chave: m.prefixo,
          rotulo: m.nome.slice(0, 3),
          titulo: `${m.nome}, média por dia`,
          valor: mediaDiaria(m.dias),
          aoClicar: () => p.ir("mes", `${m.prefixo}-01`),
        }))}
      />
    );
  return (
    <Barras
      resumo={p.tipo === "mes" ? "Toque em um dia para abrir a semana" : "Soma das refeições de cada dia"}
      formatar={kcal}
      itens={p.dias.map((dia) => {
        const { dia: numeroDia, semana } = partesDaData(dia);
        const marcar = Number(numeroDia) === 1 || Number(numeroDia) % 5 === 0;
        return {
          chave: dia,
          rotulo: p.tipo === "semana" ? semana : marcar ? numeroDia : "",
          titulo: dataLonga(dia),
          valor: dias.find((d) => d.data === dia)?.calorias ?? null,
          aoClicar: p.tipo === "mes" ? () => p.ir("semana", dia) : undefined,
        };
      })}
    />
  );
}

function GraficoPeso({ pesos }: { pesos: Peso[] }) {
  const [ativo, setAtivo] = useState(pesos.length - 1);
  const indice = Math.min(ativo, pesos.length - 1);
  const desdeInicio = Number(pesos[indice].peso_kg) - Number(pesos[0].peso_kg);
  return (
    <div className="recheio">
      <p className="leitura">
        <small>
          {dataCurta(pesos[indice].data)}
          {indice > 0 && `, ${variacao(desdeInicio)} desde ${dataCurta(pesos[0].data)}`}
        </small>
        <strong>{quilos(pesos[indice].peso_kg)}</strong>
      </p>
      <LinhaTempo
        pontos={pesos.map((p) => ({ data: p.data, valor: Number(p.peso_kg) }))}
        rotulo="Peso ao longo do período"
        ativo={indice}
        aoAtivar={setAtivo}
      />
    </div>
  );
}

function PesoDoDia(props: { pesos: Peso[]; hoje: string; aoAbrir: (p: Peso) => void }) {
  const { pesos, hoje } = props;
  const registrado = pesos.find((p) => p.data === hoje);
  const [valor, setValor] = useState(registrado ? String(Number(registrado.peso_kg)) : "");
  const { enviar, enviando } = useEnviar();
  return (
    <Painel titulo="Peso de hoje">
      <form
        className="recheio"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          enviar({ rota: "pesos", dados: { data: hoje, peso_kg: valor }, aviso: "Peso de hoje salvo." });
        }}
      >
        <div className="linha">
          <input
            type="number"
            inputMode="decimal"
            aria-label="Peso de hoje, em quilos"
            placeholder={pesos[0] ? numero(pesos[0].peso_kg) : "Ex.: 72,5"}
            required
            min={20}
            max={500}
            step={0.01}
            style={{ flex: 1, minWidth: 0 }}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
          kg
          <button className="principal" disabled={enviando}>
            {registrado ? "Corrigir" : "Salvar"}
          </button>
        </div>
      </form>
      {pesos.length > 0 && (
        <ul className="itens" style={{ borderTop: "1px solid var(--linha)" }}>
          {pesos.slice(0, 4).map((p, i) => (
            <li key={p.id}>
              <button className="corpo" onClick={() => props.aoAbrir(p)}>
                {quilos(p.peso_kg)}
                <small>{dataCurta(p.data)}</small>
              </button>
              {pesos[i + 1] && (
                <span className="lado passa">
                  {variacao(Number(p.peso_kg) - Number(pesos[i + 1].peso_kg))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Painel>
  );
}

function TabelaPeriodo({ dias, periodo: p, pesos }: { dias: DiaAlimentar[]; periodo: Periodo; pesos: Peso[] }) {
  const linhas =
    p.tipo === "ano"
      ? porMes(p.de.slice(0, 4), dias, pesos)
          .filter((m) => m.dias.length + m.pesos.length > 0)
          .map((m) => ({
            chave: m.prefixo,
            nome: m.nome,
            calorias: mediaDiaria(m.dias),
            total: m.dias.reduce((s, d) => s + (d.calorias ?? 0), 0),
            peso: m.pesos[0]?.peso_kg,
            abrir: () => p.ir("mes", `${m.prefixo}-01`),
          }))
      : p.dias
          .map((data) => {
            const dia = dias.find((d) => d.data === data);
            return {
              chave: data,
              nome: `${partesDaData(data).semana}, ${dataCurta(data)}`,
              calorias: dia?.calorias ?? null,
              total: dia?.refeicoes ?? 0,
              peso: pesos.find((x) => x.data === data)?.peso_kg,
              abrir: () => p.ir("semana", data),
            };
          })
          .filter((l) => l.total > 0 || l.peso);
  if (!linhas.length) return null;
  const doAno = p.tipo === "ano";
  return (
    <Painel titulo={doAno ? "Mês a mês" : "Dia a dia"}>
      <div className="rolagem">
        <table>
          <thead>
            <tr>
              <th>{doAno ? "Mês" : "Dia"}</th>
              <th className="direita">{doAno ? "Total" : "Refeições"}</th>
              <th className="direita">{doAno ? "Média por dia" : "Calorias"}</th>
              <th className="direita">{doAno ? "Último peso" : "Peso"}</th>
            </tr>
          </thead>
          <tbody>
            {linhas.reverse().map((l) => (
              <tr key={l.chave} className="clicavel" onClick={l.abrir}>
                <td>
                  <button className="corpo maiuscula">{l.nome}</button>
                </td>
                <td className="direita">{doAno ? kcal(l.total) : l.total}</td>
                <td className="direita">{l.calorias === null ? "" : kcal(l.calorias)}</td>
                <td className="direita">{l.peso ? quilos(l.peso) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Painel>
  );
}

function RefeicoesDaSemana(props: {
  dias: DiaAlimentar[];
  periodo: Periodo;
  pesos: Peso[];
  aoAbrir: (r: Refeicao) => void;
}) {
  const { de, ate } = props.periodo;
  const consulta = useQuery<Refeicao[]>({
    queryKey: [`refeicoes?de=${de}&ate=${ate}`],
    placeholderData: keepPreviousData,
  });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const dias = [...props.dias].reverse();
  if (!dias.length)
    return (
      <Painel titulo="Refeições">
        <Vazio icone={Utensils} titulo="Nenhuma refeição nesta semana">
          <p>Anote o que comeu e, se souber, as calorias.</p>
        </Vazio>
      </Painel>
    );
  return dias.map((dia) => {
    const peso = props.pesos.find((p) => p.data === dia.data);
    return (
      <Painel
        key={dia.data}
        titulo={dia.data === isoEm(0) ? "Hoje" : dataLonga(dia.data)}
        acao={
          <span className="lado" style={{ paddingRight: "0.5rem" }}>
            {[dia.calorias !== null && kcal(dia.calorias), peso && quilos(peso.peso_kg)].filter(Boolean).join(" · ")}
          </span>
        }
      >
        <ul className="itens">
          {consulta.data
            .filter((r) => r.data_hora.startsWith(dia.data))
            .map((r) => (
              <li key={r.id}>
                <Azulejo modulo="saude" icone={Utensils} />
                <button className="corpo" onClick={() => props.aoAbrir(r)}>
                  {r.descricao}
                  <Partes itens={[REFEICOES[r.tipo], hora(r.data_hora), r.observacao]} />
                </button>
                <span className="lado passa">{r.calorias === null ? "sem calorias" : kcal(r.calorias)}</span>
              </li>
            ))}
        </ul>
      </Painel>
    );
  });
}
