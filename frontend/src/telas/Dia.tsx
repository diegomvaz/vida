import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  GraduationCap,
  ListChecks,
  type LucideIcon,
  Pencil,
  Plus,
  Scale,
  SkipForward,
  Utensils,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";

import { Carregando, Folha } from "../componentes/base";
import { Aniversarios, Lembrancas, Semana } from "../componentes/dia";
import { type CampoDef, type Dados, FormRegistro } from "../componentes/FormRegistro";
import { ItemTarefa } from "../componentes/ItemTarefa";
import { ListaEventos } from "../componentes/ListaEventos";
import { NovaRapida } from "../componentes/NovaRapida";
import {
  Azulejo,
  BotaoIcone,
  Cabecalho,
  type Modulo,
  Numeros,
  Painel,
  Partes,
  Selo,
} from "../componentes/ui";
import { dataLonga, diasAte, duracao, hora, isoEm, numero, plural } from "../formato";
import { camposSessao, novaSessao } from "../modulos/estudos";
import { camposRecordacao, novaRecordacao, prepararRecordacao } from "../modulos/recordacoes";
import {
  camposAtividade,
  camposPeso,
  camposRefeicao,
  novaAtividade,
  novaRefeicao,
  novoPeso,
  REFEICOES,
} from "../modulos/saude";
import type { DadosDia } from "../tipos";

type Aberto = {
  titulo: string;
  rota: string;
  id?: string;
  campos: CampoDef[];
  inicial: Dados;
  preparar?: (dados: Dados) => Dados;
};

function quando(dias: number) {
  if (dias === -1) return "Ontem";
  if (dias === 1) return "Amanhã";
  return dias < 0 ? `Há ${-dias} dias` : `Daqui a ${dias} dias`;
}

export function PaginaDia() {
  const { data = "" } = useParams();
  if (data === isoEm(0)) return <Navigate to="/" replace />;
  return <Conteudo key={data} data={data} />;
}

function Conteudo({ data }: { data: string }) {
  const navegar = useNavigate();
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const consulta = useQuery<DadosDia>({ queryKey: ["dia", data] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const d = consulta.data;

  const passado = data < isoEm(0);
  const feitas = d.execucoes.filter((e) => e.resultado === "feita").length;
  const calorias = d.refeicoes.reduce((s, r) => s + (r.calorias ?? 0), 0);
  const estudo = d.sessoes.reduce((s, x) => s + x.duracao_min, 0);
  const fechar = () => setAberto(null);
  const meioDia = `${data}T12:00`;
  const ano = data.slice(0, 4);
  const titulo = dataLonga(data) + (ano === isoEm(0).slice(0, 4) ? "" : ` de ${ano}`);

  return (
    <>
      <Cabecalho titulo={titulo} sub={quando(diasAte(data))} voltar={[`/agenda?dia=${data}`, "Agenda"]}>
        <BotaoIcone
          icone={ChevronLeft}
          rotulo="Dia anterior"
          onClick={() => navegar(`/dia/${isoEm(-1, data)}`)}
        />
        <button onClick={() => navegar("/")}>Hoje</button>
        <BotaoIcone
          icone={ChevronRight}
          rotulo="Próximo dia"
          onClick={() => navegar(`/dia/${isoEm(1, data)}`)}
        />
      </Cabecalho>
      <Semana dia={data} />
      <Lembrancas dia={data} recordacoes={d.recordacoes} nesteDia={d.neste_dia} />
      {passado && (
        <Numeros
          itens={[
            ["Tarefas feitas", feitas],
            ["Calorias", calorias ? `${calorias.toLocaleString("pt-BR")} kcal` : "sem registro"],
            ["Peso", d.peso ? `${numero(d.peso.peso_kg)} kg` : "sem registro"],
            ["Exercício", d.atividades.length ? "sim" : "sem registro"],
            ["Estudo", estudo ? duracao(estudo) : "sem registro"],
          ]}
        />
      )}

      <div className="colunas">
        <div className="pilha">
          <Painel titulo="Tarefas" total={d.execucoes.length + d.tarefas.length}>
            {d.execucoes.length > 0 && (
              <ul className="itens">
                {d.execucoes.map((e) => (
                  <li key={e.id}>
                    <Azulejo modulo="tarefas" icone={e.resultado === "feita" ? Check : SkipForward} />
                    <Link to={e.rota} className="corpo">
                      {e.titulo}
                      {e.observacao && <small>{e.observacao}</small>}
                    </Link>
                    <span className="passa">
                      <Selo tom={e.resultado === "feita" ? "bom" : "neutro"}>{e.resultado}</Selo>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {d.tarefas.length > 0 && (
              <>
                {passado && <h3 className="subtitulo">Ficaram para fazer</h3>}
                <ul className="itens">
                  {d.tarefas.map((t) => (
                    <ItemTarefa key={t.id} tarefa={t} semPrazo />
                  ))}
                </ul>
              </>
            )}
            {passado ? (
              d.execucoes.length + d.tarefas.length === 0 && (
                <Nada icone={ListChecks}>Nenhuma tarefa registrada neste dia.</Nada>
              )
            ) : (
              <NovaRapida prazo={data} rotulo="Adicionar tarefa para este dia" />
            )}
          </Painel>

          {passado && (
            <>
              <PainelDoDia
                titulo="Refeições"
                total={d.refeicoes.length}
                icone={Utensils}
                vazio="Nenhuma refeição anotada."
                aoAdicionar={() =>
                  setAberto({
                    titulo: "Registrar refeição",
                    rota: "refeicoes",
                    campos: camposRefeicao,
                    inicial: { ...novaRefeicao(), tipo: "almoco", data_hora: meioDia },
                  })
                }
              >
                {d.refeicoes.map((r) => (
                  <Linha
                    key={r.id}
                    modulo="saude"
                    icone={Utensils}
                    titulo={r.descricao}
                    detalhes={[REFEICOES[r.tipo], hora(r.data_hora), r.observacao]}
                    lado={r.calorias === null ? "sem calorias" : `${r.calorias.toLocaleString("pt-BR")} kcal`}
                    aoAbrir={() =>
                      setAberto({
                        titulo: "Editar refeição",
                        rota: "refeicoes",
                        id: r.id,
                        campos: camposRefeicao,
                        inicial: r,
                      })
                    }
                  />
                ))}
              </PainelDoDia>
              <PainelDoDia
                titulo="Exercícios"
                total={d.atividades.length}
                icone={Dumbbell}
                vazio="Nenhum exercício registrado."
                aoAdicionar={() =>
                  setAberto({
                    titulo: "Registrar exercício",
                    rota: "atividades",
                    campos: camposAtividade,
                    inicial: { ...novaAtividade(), data },
                  })
                }
              >
                {d.atividades.map((a) => (
                  <Linha
                    key={a.id}
                    modulo="saude"
                    icone={Dumbbell}
                    titulo={a.modalidade}
                    detalhes={[
                      a.distancia_km && `${numero(a.distancia_km)} km`,
                      a.series.length > 0 && plural(a.series.length, "série", "séries"),
                      a.esforco && `esforço ${a.esforco} de 5`,
                      a.observacao,
                    ]}
                    aoAbrir={() =>
                      setAberto({
                        titulo: "Editar exercício",
                        rota: "atividades",
                        id: a.id,
                        campos: camposAtividade,
                        inicial: a,
                      })
                    }
                  />
                ))}
              </PainelDoDia>
              <PainelDoDia
                titulo="Estudos"
                total={d.sessoes.length}
                icone={GraduationCap}
                vazio="Nenhum estudo registrado."
                aoAdicionar={() =>
                  setAberto({
                    titulo: "Registrar estudo",
                    rota: "sessoes",
                    campos: camposSessao(),
                    inicial: { ...novaSessao(), data_hora: meioDia },
                  })
                }
              >
                {d.sessoes.map((s) => (
                  <Linha
                    key={s.id}
                    modulo="estudos"
                    icone={GraduationCap}
                    titulo={s.curso_nome}
                    detalhes={[hora(s.data_hora), s.observacao]}
                    lado={duracao(s.duracao_min)}
                    aoAbrir={() =>
                      setAberto({
                        titulo: "Editar estudo",
                        rota: "sessoes",
                        id: s.id,
                        campos: camposSessao(s.curso),
                        inicial: s,
                      })
                    }
                  />
                ))}
              </PainelDoDia>
            </>
          )}
        </div>

        <div className="pilha">
          {(d.compromissos.length > 0 || !passado) && (
            <Painel titulo="Compromissos" total={d.compromissos.length}>
              {d.compromissos.length ? (
                <ListaEventos eventos={d.compromissos} semQuando />
              ) : (
                <div className="recheio apoio">Nada marcado.</div>
              )}
            </Painel>
          )}
          {passado && (
            <Painel
              titulo="Recordações"
              acao={
                <BotaoIcone
                  icone={Plus}
                  rotulo="Adicionar recordação deste dia"
                  onClick={() =>
                    setAberto({
                      titulo: "Nova recordação",
                      rota: "recordacoes",
                      campos: camposRecordacao(),
                      inicial: { ...novaRecordacao(), inicio: data },
                      preparar: prepararRecordacao,
                    })
                  }
                />
              }
            >
              <div className="recheio apoio">
                {d.recordacoes.length
                  ? "Aconteceu mais alguma coisa neste dia? Guarde também."
                  : "Viveu algo especial neste dia? Guarde aqui."}
              </div>
            </Painel>
          )}
          {passado && (
            <Painel
              titulo="Peso"
              acao={
                <BotaoIcone
                  icone={d.peso ? Pencil : Plus}
                  rotulo={d.peso ? "Corrigir o peso deste dia" : "Adicionar o peso deste dia"}
                  onClick={() =>
                    setAberto({
                      titulo: d.peso ? "Editar peso" : "Registrar peso",
                      rota: "pesos",
                      id: d.peso?.id,
                      campos: camposPeso,
                      inicial: d.peso ?? { ...novoPeso(), data },
                    })
                  }
                />
              }
            >
              <div className="recheio">
                {d.peso ? (
                  <span className="linha">
                    <Azulejo modulo="saude" icone={Scale} />
                    <strong className="num">{numero(d.peso.peso_kg)} kg</strong>
                  </span>
                ) : (
                  <span className="apoio">Sem peso registrado.</span>
                )}
              </div>
            </Painel>
          )}
          <Aniversarios aniversarios={d.aniversarios} />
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

const Nada = ({ icone: Icone, children }: { icone: LucideIcon; children: ReactNode }) => (
  <div className="recheio apoio">
    <span className="linha">
      <Icone aria-hidden="true" />
      {children}
    </span>
  </div>
);

function PainelDoDia(props: {
  titulo: string;
  total: number;
  icone: LucideIcon;
  vazio: string;
  aoAdicionar: () => void;
  children: ReactNode;
}) {
  return (
    <Painel
      titulo={props.titulo}
      total={props.total}
      acao={
        <button className="discreto" onClick={props.aoAdicionar}>
          <Plus aria-hidden="true" />
          Adicionar
        </button>
      }
    >
      {props.total ? (
        <ul className="itens">{props.children}</ul>
      ) : (
        <Nada icone={props.icone}>{props.vazio}</Nada>
      )}
    </Painel>
  );
}

function Linha(props: {
  modulo: Modulo;
  icone: LucideIcon;
  titulo: string;
  detalhes: ReactNode[];
  lado?: string;
  aoAbrir: () => void;
}) {
  return (
    <li>
      <Azulejo modulo={props.modulo} icone={props.icone} />
      <button className="corpo" onClick={props.aoAbrir}>
        {props.titulo}
        <Partes itens={props.detalhes} />
      </button>
      {props.lado && <span className="lado passa">{props.lado}</span>}
    </li>
  );
}
