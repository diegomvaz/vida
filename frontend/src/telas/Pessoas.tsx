import { useQuery } from "@tanstack/react-query";
import { Cake, Mail, Pencil, Phone, Plus, Search, UsersRound } from "lucide-react";
import { useState } from "react";
import Markdown from "react-markdown";
import { useNavigate, useParams, Link } from "react-router";

import { Carregando, Folha } from "../componentes/base";
import { FormRegistro } from "../componentes/FormRegistro";
import { FotoDoPerfil } from "../componentes/FotoPerfil";
import { ItemTarefa } from "../componentes/ItemTarefa";
import {
  Avatar,
  Cabecalho,
  Fatos,
  Painel,
  Partes,
  Segmentado,
  Selo,
  Vazio,
} from "../componentes/ui";
import { VividoCom } from "../componentes/VividoCom";
import { MESES, plural, semAcento, VINCULOS } from "../formato";
import { camposPessoa, novaPessoa } from "../modulos/cadastros";
import type { Pessoa, Tarefa } from "../tipos";

const aniversario = (p: Pessoa) =>
  p.aniversario_dia && p.aniversario_mes
    ? `${p.aniversario_dia} de ${MESES[p.aniversario_mes - 1]}`
    : "";

const FILTROS = { todos: "Todos", ...VINCULOS };

export function ListaPessoas() {
  const navegar = useNavigate();
  const [filtro, setFiltro] = useState("");
  const [vinculo, setVinculo] = useState("todos");
  const [criando, setCriando] = useState(false);
  const consulta = useQuery<Pessoa[]>({ queryKey: ["pessoas"] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const visiveis = consulta.data.filter(
    (p) =>
      (vinculo === "todos" || p.vinculo === vinculo) &&
      semAcento(`${p.nome} ${p.apelido}`).includes(semAcento(filtro)),
  );
  return (
    <>
      <Cabecalho titulo="Pessoas" sub={plural(consulta.data.length, "pessoa", "pessoas")}>
        <button className="principal" onClick={() => setCriando(true)}>
          <Plus aria-hidden="true" />
          Nova pessoa
        </button>
      </Cabecalho>
      <div className="ferramentas">
        <Segmentado rotulo="Vínculo" opcoes={FILTROS} valor={vinculo} aoMudar={setVinculo} />
        <span className="com-lupa empurra">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Filtrar pessoas"
            placeholder="Filtrar"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          />
        </span>
      </div>
      {visiveis.length ? (
        <Painel>
          <ul className="itens">
            {visiveis.map((p) => (
              <li key={p.id}>
                <Avatar nome={p.nome} pessoa={p.id} />
                <Link to={`/pessoas/${p.id}`} className="corpo">
                  {p.nome}
                  <Partes itens={[p.apelido, aniversario(p)]} />
                </Link>
                <span className="passa">
                  <Selo>{VINCULOS[p.vinculo]}</Selo>
                </span>
              </li>
            ))}
          </ul>
        </Painel>
      ) : (
        <Vazio icone={UsersRound} titulo="Ninguém por aqui">
          <p>Família, amigos e quem presta serviços. Só o nome é obrigatório.</p>
        </Vazio>
      )}
      {criando && (
        <Folha titulo="Nova pessoa" aoFechar={() => setCriando(false)}>
          <FormRegistro<Pessoa>
            rota="pessoas"
            campos={camposPessoa}
            inicial={novaPessoa()}
            aoSalvar={(p) => navegar(`/pessoas/${p.id}`)}
          />
        </Folha>
      )}
    </>
  );
}

function TarefasCom({ pessoa }: { pessoa: string }) {
  const { data } = useQuery<Tarefa[]>({ queryKey: [`tarefas?situacao=ativa&pessoa=${pessoa}`] });
  if (!data?.length) return null;
  return (
    <Painel titulo="Tarefas" total={data.length}>
      <ul className="itens">
        {data.map((t) => (
          <ItemTarefa key={t.id} tarefa={t} />
        ))}
      </ul>
    </Painel>
  );
}

export function PaginaPessoa() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [editando, setEditando] = useState(false);
  const consulta = useQuery<Pessoa>({ queryKey: ["pessoas", id] });
  if (!consulta.data) return <Carregando consulta={consulta} />;
  const p = consulta.data;
  const contato = p.telefone || p.email || aniversario(p) || p.como_conheci;
  return (
    <>
      <Cabecalho
        titulo={p.nome}
        sub={[p.apelido, VINCULOS[p.vinculo]].filter(Boolean).join(", ")}
        voltar={["/pessoas", "Pessoas"]}
        icone={<FotoDoPerfil pessoa={p} />}
      >
        <button onClick={() => setEditando(true)}>
          <Pencil aria-hidden="true" />
          Editar
        </button>
      </Cabecalho>
      <div className="colunas">
        <div className="pilha">
          <TarefasCom pessoa={p.id} />
          <VividoCom filtro={`pessoa=${p.id}`} titulo="Vivido juntos" vazio="Nenhuma recordação com esta pessoa" />
        </div>
        <div className="pilha">
          <Painel titulo="Informações">
            <div className="recheio">
              {contato ? (
                <Fatos
                  itens={[
                    [
                      "Aniversário",
                      aniversario(p) && (
                        <>
                          <Cake aria-hidden="true" style={{ width: 14, verticalAlign: -4 }} />{" "}
                          {aniversario(p)}
                          {p.aniversario_ano && ` de ${p.aniversario_ano}`}
                        </>
                      ),
                    ],
                    [
                      "Telefone",
                      p.telefone && (
                        <a href={`tel:${p.telefone.replace(/[^\d+]/g, "")}`}>
                          <Phone aria-hidden="true" style={{ width: 14, verticalAlign: -4 }} /> {p.telefone}
                        </a>
                      ),
                    ],
                    [
                      "E-mail",
                      p.email && (
                        <a href={`mailto:${p.email}`}>
                          <Mail aria-hidden="true" style={{ width: 14, verticalAlign: -4 }} /> {p.email}
                        </a>
                      ),
                    ],
                    ["Conheci", p.como_conheci],
                  ]}
                />
              ) : (
                <p className="apoio">Só o nome por enquanto. Edite para completar.</p>
              )}
            </div>
          </Painel>
          {p.observacoes && (
            <Painel titulo="Observações">
              <div className="recheio markdown">
                <Markdown>{p.observacoes}</Markdown>
              </div>
            </Painel>
          )}
        </div>
      </div>
      {editando && (
        <Folha titulo="Editar pessoa" aoFechar={() => setEditando(false)}>
          <FormRegistro
            rota="pessoas"
            id={p.id}
            campos={camposPessoa}
            inicial={p}
            aoSalvar={() => setEditando(false)}
            aoExcluir={() => navegar("/pessoas", { replace: true })}
          />
        </Folha>
      )}
    </>
  );
}
