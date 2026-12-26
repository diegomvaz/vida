import { useQuery } from "@tanstack/react-query";
import { ListChecks, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { Carregando } from "../componentes/base";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { useNomes } from "../componentes/nomes";
import { NovaRapida } from "../componentes/NovaRapida";
import { Azulejo, Cabecalho, Painel, Partes, Segmentado, Vazio } from "../componentes/ui";
import { dataCurta, diasAte, nomeArea, plural, semAcento } from "../formato";
import type { Tarefa } from "../tipos";

const GRUPOS_PRAZO = ["De outros dias", "Hoje", "Próximos 7 dias", "Mais adiante", "Sem prazo"];

function grupoPrazo({ proximo_prazo }: Tarefa) {
  if (!proximo_prazo) return GRUPOS_PRAZO[4];
  const dias = diasAte(proximo_prazo);
  return GRUPOS_PRAZO[dias < 0 ? 0 : dias === 0 ? 1 : dias <= 7 ? 2 : 3];
}

const VISOES = { prazo: "Por prazo", area: "Por área", pessoa: "Por pessoa" };
type Visao = keyof typeof VISOES;
const SEM_PESSOA = "Sem ninguém";
const SITUACOES = {
  ativa: "Ativas",
  pausada: "Pausadas",
  concluida: "Concluídas",
  cancelada: "Canceladas",
};
type Situacao = keyof typeof SITUACOES;

export function Tarefas() {
  const [params, setParams] = useSearchParams();
  const [filtro, setFiltro] = useState("");
  const por = params.get("por") as Visao;
  const visao = por in VISOES ? por : "prazo";
  const pedida = params.get("situacao") as Situacao;
  const situacao = pedida in SITUACOES ? pedida : "ativa";
  const mudar = (chave: string, valor: string) =>
    setParams((p) => (p.set(chave, valor), p), { replace: true });

  const { nomes } = useNomes();
  const consulta = useQuery<Tarefa[]>({ queryKey: ["tarefas"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const ativas = consulta.data.filter((t) => t.situacao === "ativa");
  const visiveis = consulta.data.filter(
    (t) =>
      t.situacao === situacao &&
      semAcento(`${t.titulo} ${nomes(t.pessoas).join(" ")} ${nomeArea(t.area)}`).includes(semAcento(filtro)),
  );
  const grupos = new Map<string, Tarefa[]>();
  for (const t of visiveis) {
    // Uma tarefa com duas pessoas aparece no grupo de cada uma.
    const chaves =
      visao === "prazo"
        ? [grupoPrazo(t)]
        : visao === "area"
          ? [nomeArea(t.area)]
          : t.pessoas.length
            ? nomes(t.pessoas)
            : [SEM_PESSOA];
    for (const nome of chaves) grupos.set(nome, [...(grupos.get(nome) ?? []), t]);
  }
  const titulos = [...grupos.keys()];
  titulos.sort((a, b) =>
    visao === "prazo"
      ? GRUPOS_PRAZO.indexOf(a) - GRUPOS_PRAZO.indexOf(b)
      : Number(a === SEM_PESSOA) - Number(b === SEM_PESSOA) || a.localeCompare(b, "pt-BR"),
  );

  return (
    <>
      <Cabecalho titulo="Tarefas" sub={plural(ativas.length, "tarefa ativa", "tarefas ativas")} />
      <div className="ferramentas">
        <Segmentado rotulo="Situação" opcoes={SITUACOES} valor={situacao} aoMudar={(v) => mudar("situacao", v)} />
        <span className="com-lupa empurra">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Filtrar tarefas"
            placeholder="Filtrar"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          />
        </span>
        {situacao === "ativa" && (
          <select aria-label="Agrupar" value={visao} onChange={(e) => mudar("por", e.target.value)}>
            {Object.entries(VISOES).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {situacao === "ativa" && (
        <Painel>
          <NovaRapida prazo={null} rotulo="Adicionar tarefa sem prazo" />
        </Painel>
      )}
      {visiveis.length === 0 && (
        <Vazio icone={ListChecks} titulo="Nenhuma tarefa aqui">
          <p>{filtro ? "Tente outro termo no filtro." : "Quando houver, elas aparecem nesta lista."}</p>
        </Vazio>
      )}
      {situacao === "ativa"
        ? titulos.map((nome) => (
            <Painel key={nome} titulo={nome} total={grupos.get(nome)!.length}>
              <ul className="itens">
                {grupos.get(nome)!.map((t) => (
                  <ItemTarefa key={t.id} tarefa={t} semPrazo={visao === "prazo"} />
                ))}
              </ul>
            </Painel>
          ))
        : visiveis.length > 0 && (
            <Painel>
              <ul className="itens">
                {visiveis.map((t) => (
                  <li key={t.id}>
                    <Azulejo modulo="tarefas" />
                    <Link to={`/tarefas/${t.id}`} className="corpo">
                      {t.titulo}
                      <Partes itens={[nomeArea(t.area), nomes(t.pessoas).join(", ")]} />
                    </Link>
                    {t.ultima_vez && (
                      <span className="lado passa">feita em {dataCurta(t.ultima_vez)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Painel>
          )}
    </>
  );
}
