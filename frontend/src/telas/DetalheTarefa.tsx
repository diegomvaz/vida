import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, History, Pause, Pencil, Play, SkipForward, Undo2, X } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { api, atualizarDados, consultas } from "../api";
import { useAcoesTarefa } from "../componentes/acoes";
import { Anexos } from "../componentes/Anexos";
import { BotaoExcluir, Carregando, Folha, useAviso } from "../componentes/base";
import { useCampoVivo } from "../componentes/campoVivo";
import { DetalhesVivos } from "../componentes/DetalhesVivos";
import { useEnviar } from "../componentes/enviar";
import { type CampoDef, FormRegistro } from "../componentes/FormRegistro";
import { FormTarefa } from "../componentes/FormTarefa";
import { ListaDaTarefa } from "../componentes/ListaDaTarefa";
import { useNomes } from "../componentes/nomes";
import { Avatar, Cabecalho, Fatos, Painel, Selo, Vazio } from "../componentes/ui";
import { dataCurta, descreverRepeticao, diasAte, isoEm, nomeArea, prazo } from "../formato";
import type { Execucao, Tarefa } from "../tipos";

const CAMPOS_EXECUCAO: CampoDef[] = [
  { nome: "data", rotulo: "Quando foi feita", tipo: "data", obrigatorio: true },
  { nome: "observacao", rotulo: "Observação (ex.: peça trocada)", tipo: "longo" },
  {
    nome: "profissional",
    rotulo: "Quem fez o serviço",
    tipo: "ref",
    rota: "pessoas",
    criar: true,
    criarCom: { vinculo: "profissional" },
  },
];

export function DetalheTarefa() {
  const { id } = useParams();
  const consulta = useQuery<Tarefa>({ queryKey: ["tarefas", id] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  return <Conteudo key={id} tarefa={consulta.data} />;
}

function Conteudo({ tarefa }: { tarefa: Tarefa }) {
  const navegar = useNavigate();
  const avisar = useAviso();
  const [folha, setFolha] = useState<"editar" | "registrar" | null>(null);
  const historico = useQuery<Execucao[]>({ queryKey: ["tarefas", tarefa.id, "execucoes"] });
  const { executar, ocupado } = useAcoesTarefa(tarefa);
  const { enviar } = useEnviar();
  const detalhes = useCampoVivo(tarefa, "detalhes");
  const itens = useCampoVivo(tarefa, "itens");
  const { pessoas } = useNomes();
  const comQuem = pessoas.filter((p) => tarefa.pessoas.includes(p.id));
  const rota = `tarefas/${tarefa.id}`;
  const fechar = () => setFolha(null);
  const mudarSituacao = (situacao: Tarefa["situacao"]) =>
    enviar({ rota, metodo: "PATCH", dados: { situacao } });

  const excluir = useMutation({
    mutationFn: () => api(rota, "DELETE"),
    onSuccess: () => {
      navegar("/tarefas", { replace: true });
      consultas.removeQueries({ queryKey: ["tarefas", tarefa.id] });
      atualizarDados();
    },
    onError: (e) => avisar({ texto: e.message }),
  });

  const ativa = tarefa.situacao === "ativa";
  const atrasada = tarefa.proximo_prazo !== null && diasAte(tarefa.proximo_prazo) < 0;

  return (
    <>
      <Cabecalho titulo={tarefa.titulo} voltar={["/tarefas", "Tarefas"]}>
        <button onClick={() => setFolha("editar")}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
        {ativa ? (
          <button className="principal" disabled={ocupado} onClick={() => executar("feita")}>
            <Check aria-hidden="true" />
            Concluir
          </button>
        ) : (
          <button className="principal" onClick={() => mudarSituacao("ativa")}>
            <Play aria-hidden="true" />
            Reativar
          </button>
        )}
      </Cabecalho>
      <div className="colunas">
        <div className="pilha">
          <DetalhesVivos campo={detalhes} />
          <ListaDaTarefa campo={itens} repete={tarefa.repeticao !== "nenhuma"} />
          <Anexos
            dono={{ tipo: "tarefa", id: tarefa.id }}
            arquivos={tarefa.arquivos}
            papel="documento"
            titulo="Fotos e documentos"
            vazio="Nota fiscal, garantia, manual ou fotos do que precisa ser feito."
            galeria
          />
          <Painel
            titulo="Histórico"
            total={historico.data?.length}
            acao={
              !!historico.data?.length && (
                <button className="discreto" disabled={ocupado} onClick={() => executar("desfazer")}>
                  <Undo2 aria-hidden="true" />
                  Desfazer o último
                </button>
              )
            }
          >
            {!historico.data ? (
              <Carregando consulta={historico} />
            ) : historico.data.length === 0 ? (
              <Vazio icone={History} titulo="Ainda não foi feita">
                <p>Cada conclusão fica guardada aqui, com data e observações.</p>
              </Vazio>
            ) : (
              <ul className="historico">
                {historico.data.map((e) => (
                  <li key={e.id} className={e.resultado}>
                    <div>
                      <strong>{e.resultado === "feita" ? "Feita" : "Pulada"}</strong>
                      {(e.observacao || e.profissional_nome) && (
                        <p className="apoio">
                          {[e.observacao, e.profissional_nome && `por ${e.profissional_nome}`]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                    <small className="num">{dataCurta(e.data)}</small>
                  </li>
                ))}
              </ul>
            )}
          </Painel>
        </div>

        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              <Fatos
                itens={[
                  !ativa && ["Situação", <Selo>{tarefa.situacao.replace("concluida", "concluída")}</Selo>],
                  [
                    "Prazo",
                    tarefa.proximo_prazo ? (
                      <Selo tom={atrasada ? "alerta" : "neutro"}>{prazo(tarefa.proximo_prazo)}</Selo>
                    ) : (
                      "sem prazo"
                    ),
                  ],
                  ["Repetição", descreverRepeticao(tarefa.repeticao, tarefa.regra_repeticao)],
                  ["Última vez", tarefa.ultima_vez ? dataCurta(tarefa.ultima_vez) : "ainda não feita"],
                  ["Área", nomeArea(tarefa.area)],
                  ["Prioridade", tarefa.prioridade !== "normal" && tarefa.prioridade],
                  [
                    "Ligada a",
                    tarefa.origem?.rota && (
                      <Link to={tarefa.origem.rota}>{tarefa.origem.titulo}</Link>
                    ),
                  ],
                ].filter((f): f is [string, string] => Array.isArray(f))}
              />
            </div>
          </Painel>
          {comQuem.length > 0 && (
            <Painel titulo="Pessoas" total={comQuem.length}>
              <ul className="itens">
                {comQuem.map((p) => (
                  <li key={p.id}>
                    <Avatar nome={p.nome} pessoa={p.id} />
                    <Link to={`/pessoas/${p.id}`} className="corpo">
                      {p.nome}
                      {p.telefone && <small>{p.telefone}</small>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Painel>
          )}
          {ativa && (
            <Painel titulo="Ações">
              <div className="recheio">
                <button disabled={ocupado} onClick={() => setFolha("registrar")}>
                  <Check aria-hidden="true" />
                  Concluir com detalhes
                </button>
                {tarefa.repeticao !== "nenhuma" && (
                  <button disabled={ocupado} onClick={() => executar("pulada")}>
                    <SkipForward aria-hidden="true" />
                    Pular desta vez
                  </button>
                )}
                <label className="campo">
                  <span>Adiar para</span>
                  <input
                    type="date"
                    min={isoEm(0)}
                    disabled={ocupado}
                    value=""
                    onChange={(e) => e.target.value && executar({ adiarPara: e.target.value })}
                  />
                </label>
              </div>
            </Painel>
          )}
          <div className="linha">
            {ativa && (
              <>
                <button className="discreto" onClick={() => mudarSituacao("pausada")}>
                  <Pause aria-hidden="true" />
                  Pausar
                </button>
                <button className="discreto" onClick={() => mudarSituacao("cancelada")}>
                  <X aria-hidden="true" />
                  Cancelar
                </button>
              </>
            )}
            <BotaoExcluir aoConfirmar={() => excluir.mutate()} />
          </div>
        </div>
      </div>

      {folha === "editar" && (
        <Folha titulo="Editar tarefa" aoFechar={fechar}>
          {/* O texto pode ter acabado de ser escrito e ainda estar sendo salvo. */}
          <FormTarefa tarefa={{ ...tarefa, detalhes: detalhes.valor }} aoSalvar={fechar} />
        </Folha>
      )}
      {folha === "registrar" && (
        <Folha titulo="Concluir com detalhes" aoFechar={fechar}>
          <FormRegistro
            rota={`${rota}/execucoes`}
            campos={CAMPOS_EXECUCAO}
            inicial={{ resultado: "feita", data: isoEm(0), observacao: "", profissional: null }}
            botao="Concluir"
            aoSalvar={fechar}
          />
        </Folha>
      )}
    </>
  );
}
