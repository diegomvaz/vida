import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";

import { Carregando } from "../componentes/base";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { dataCurta, diasAte, nomeArea } from "../formato";
import type { Tarefa } from "../tipos";

const GRUPOS_PRAZO = ["De outros dias", "Hoje", "Próximos 7 dias", "Mais adiante", "Sem prazo"];

function grupoPrazo({ proximo_prazo }: Tarefa) {
  if (!proximo_prazo) return GRUPOS_PRAZO[4];
  const dias = diasAte(proximo_prazo);
  return GRUPOS_PRAZO[dias < 0 ? 0 : dias === 0 ? 1 : dias <= 7 ? 2 : 3];
}

const VISOES = {
  prazo: { nome: "Prazo", grupo: grupoPrazo },
  area: { nome: "Área", grupo: (t: Tarefa) => nomeArea(t.area) },
  comodo: { nome: "Cômodo", grupo: (t: Tarefa) => t.comodo || "Sem cômodo" },
};
const SITUACOES = { ativa: "Ativas", pausada: "Pausadas", concluida: "Concluídas", cancelada: "Canceladas" };

export function Tarefas() {
  const [params, setParams] = useSearchParams();
  const visao = (params.get("por") ?? "prazo") as keyof typeof VISOES;
  const situacao = (params.get("situacao") ?? "ativa") as keyof typeof SITUACOES;
  const mudar = (chave: string, valor: string) =>
    setParams((p) => (p.set(chave, valor), p), { replace: true });

  const consulta = useQuery<Tarefa[]>({ queryKey: ["tarefas"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;

  const visiveis = consulta.data.filter((t) => t.situacao === situacao);
  const grupos = new Map<string, Tarefa[]>();
  for (const t of visiveis) {
    const nome = (VISOES[visao] ?? VISOES.prazo).grupo(t);
    grupos.set(nome, [...(grupos.get(nome) ?? []), t]);
  }
  const nomes = [...grupos.keys()];
  if (visao !== "prazo") nomes.sort((a, b) => a.localeCompare(b, "pt-BR"));

  return (
    <>
      <header className="topo">
        <h1>Tarefas</h1>
        <select
          aria-label="Situação"
          value={situacao}
          onChange={(e) => mudar("situacao", e.target.value)}
        >
          {Object.entries(SITUACOES).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
      </header>
      {visiveis.length === 0 && (
        <p className="vazio">
          {situacao === "ativa"
            ? "Nenhuma tarefa ativa. Toque em + para criar uma."
            : "Nenhuma tarefa nesta situação."}
        </p>
      )}
      {situacao === "ativa" && visiveis.length > 0 && (
        <>
          <div className="linha" role="group" aria-label="Agrupar por">
            {Object.entries(VISOES).map(([valor, { nome }]) => (
              <button
                key={valor}
                className="opcao"
                aria-pressed={visao === valor}
                onClick={() => mudar("por", valor)}
              >
                {nome}
              </button>
            ))}
          </div>
          {nomes.map((nome) => (
            <section key={nome}>
              <h2>{nome}</h2>
              <ul className="lista">
                {grupos.get(nome)!.map((t) => (
                  <ItemTarefa key={t.id} tarefa={t} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
      {situacao !== "ativa" && (
        <ul className="simples">
          {visiveis.map((t) => (
            <li key={t.id}>
              <Link to={`/tarefas/${t.id}`}>{t.titulo}</Link>
              <small>{t.ultima_vez ? `feita em ${dataCurta(t.ultima_vez)}` : nomeArea(t.area)}</small>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
