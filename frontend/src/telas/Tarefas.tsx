import { useQuery } from "@tanstack/react-query";
import { ListChecks, Search } from "lucide-react";
import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { Carregando } from "../componentes/base";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { useNomes } from "../componentes/nomes";
import { NovaRapida } from "../componentes/NovaRapida";
import { Azulejo, Cabecalho, Painel, Partes, Segmentado, Vazio } from "../componentes/ui";
import { dataCurta, diasAte, MESES, nomeArea, plural, semAcento } from "../formato";
import type { Tarefa } from "../tipos";

/** Um grupo e o seu lugar na lista; os de mesma ordem ficam em ordem alfabética. */
type Grupo = [ordem: number, nome: string];

function grupoPrazo({ situacao, proximo_prazo, ultima_vez }: Tarefa): Grupo {
  // Para o que já foi concluído importa quando foi feito, do mais recente ao mais antigo.
  if (situacao === "concluida") {
    if (!ultima_vez) return [0, "Sem data"];
    const [ano, mes] = ultima_vez.split("-").map(Number);
    return [-(ano * 12 + mes), `${MESES[mes - 1]} de ${ano}`];
  }
  if (!proximo_prazo) return [4, "Sem prazo"];
  const dias = diasAte(proximo_prazo);
  if (dias < 0) return [0, situacao === "ativa" ? "Atrasadas" : "Prazo vencido"];
  return dias === 0 ? [1, "Hoje"] : dias <= 7 ? [2, "Próximos 7 dias"] : [3, "Mais adiante"];
}

const VISOES = { prazo: "Por prazo", area: "Por área", pessoa: "Por pessoa" };
type Visao = keyof typeof VISOES;

/** Os grupos na ordem de exibição. Uma tarefa com duas pessoas aparece no grupo de cada uma. */
function agrupar(tarefas: Tarefa[], visao: Visao, nomes: (ids: string[]) => string[]) {
  const grupos = new Map<string, { ordem: number; tarefas: Tarefa[] }>();
  for (const t of tarefas) {
    const daTarefa: Grupo[] =
      visao === "prazo"
        ? [grupoPrazo(t)]
        : visao === "area"
          ? [[0, nomeArea(t.area)]]
          : t.pessoas.length
            ? nomes(t.pessoas).map((nome) => [0, nome])
            : [[1, "Sem ninguém"]];
    for (const [ordem, nome] of daTarefa)
      grupos.set(nome, { ordem, tarefas: [...(grupos.get(nome)?.tarefas ?? []), t] });
  }
  return [...grupos]
    .sort(([a, { ordem: x }], [b, { ordem: y }]) => x - y || a.localeCompare(b, "pt-BR"))
    .map(([nome, { tarefas }]) => [nome, tarefas] as const);
}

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
  // "Só um grupo" grava o parâmetro vazio; sem ele, vale o padrão.
  const depois = (params.get("depois") ?? "area") as Visao;
  const segunda = depois in VISOES && depois !== visao ? depois : null;
  const pedida = params.get("situacao") as Situacao;
  const situacao = pedida in SITUACOES ? pedida : "ativa";
  const visoes = situacao === "concluida" ? { ...VISOES, prazo: "Por mês" } : VISOES;
  const mudar = (chave: string, valor: string) =>
    setParams((p) => (p.set(chave, valor), p), { replace: true });

  // Escolher como primeiro o que já era o segundo troca os dois de lugar.
  const mudarVisao = (nova: Visao) =>
    setParams((p) => {
      if (nova === segunda) p.set("depois", visao);
      p.set("por", nova);
      return p;
    }, { replace: true });

  const { nomes } = useNomes();
  const consulta = useQuery<Tarefa[]>({ queryKey: ["tarefas"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const ativas = consulta.data.filter((t) => t.situacao === "ativa");
  const visiveis = consulta.data.filter(
    (t) =>
      t.situacao === situacao &&
      semAcento(`${t.titulo} ${nomes(t.pessoas).join(" ")} ${nomeArea(t.area)}`).includes(semAcento(filtro)),
  );
  if (situacao === "concluida")
    visiveis.sort((a, b) => (b.ultima_vez ?? "").localeCompare(a.ultima_vez ?? ""));
  const lista = (tarefas: Tarefa[]) => (
    <ul className="itens">
      {tarefas.map((t) =>
        situacao === "ativa" ? (
          <ItemTarefa key={t.id} tarefa={t} semPrazo={visao === "prazo" || segunda === "prazo"} />
        ) : (
          <li key={t.id}>
            <Azulejo modulo="tarefas" />
            <Link to={`/tarefas/${t.id}`} className="corpo">
              {t.titulo}
              <Partes itens={[nomeArea(t.area), nomes(t.pessoas).join(", ")]} />
            </Link>
            {t.ultima_vez && <span className="lado passa">feita em {dataCurta(t.ultima_vez)}</span>}
          </li>
        ),
      )}
    </ul>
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
        <span className="agrupadores">
          <select aria-label="Agrupar" value={visao} onChange={(e) => mudarVisao(e.target.value as Visao)}>
            {Object.entries(visoes).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
              </option>
            ))}
          </select>
          <select
            aria-label="Agrupar também"
            value={segunda ?? ""}
            onChange={(e) => mudar("depois", e.target.value)}
          >
            <option value="">{segunda ? "Só um grupo" : "e também…"}</option>
            {Object.entries(visoes)
              .filter(([v]) => v !== visao)
              .map(([v, nome]) => (
                <option key={v} value={v}>
                  e {nome.toLowerCase()}
                </option>
              ))}
          </select>
        </span>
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
      {agrupar(visiveis, visao, nomes).map(([nome, tarefas]) => (
        <Painel key={nome} titulo={nome} total={tarefas.length}>
          {segunda
            ? agrupar(tarefas, segunda, nomes).map(([sub, doSub]) => (
                <Fragment key={sub}>
                  <h3 className="subtitulo maiuscula">
                    {sub} <small>{doSub.length}</small>
                  </h3>
                  {lista(doSub)}
                </Fragment>
              ))
            : lista(tarefas)}
        </Painel>
      ))}
    </>
  );
}
