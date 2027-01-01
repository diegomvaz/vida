import { useQuery } from "@tanstack/react-query";
import { Cake, MapPin } from "lucide-react";
import { Link } from "react-router";

import {
  dataAproximada,
  dataLonga,
  isoEm,
  listar,
  partesDaData,
  plural,
  rotaDoDia,
  segundaDe,
} from "../formato";
import type { DadosHoje, Evento, Recordacao } from "../tipos";
import { modulosDoDia, Pontos } from "./ListaEventos";
import { anotarFormato, capaDe, Miniatura } from "./Anexos";
import { useImagemDeLink } from "./Links";
import { iconeDoTipo } from "../modulos/recordacoes-tipos";
import { textoPuro } from "./ListaRecordacoes";
import { useNomes } from "./nomes";
import { Reacoes } from "./Reacoes";
import { Avatar, Avatares, Painel } from "./ui";

/** A semana do dia mostrado; cada dia leva à visão dele. */
export function Semana({ dia: atual }: { dia: string }) {
  const hoje = isoEm(0);
  const inicio = segundaDe(atual);
  const eventos =
    useQuery<Evento[]>({ queryKey: [`agenda?de=${inicio}&ate=${isoEm(6, inicio)}`] }).data ?? [];
  return (
    <nav className="semana" aria-label="Semana">
      {Array.from({ length: 7 }, (_, i) => isoEm(i, inicio)).map((dia) => {
        const { dia: numero, semana } = partesDaData(dia);
        const quantos = eventos.filter((e) => e.data === dia).length;
        return (
          <Link
            key={dia}
            to={rotaDoDia(dia)}
            className={`${dia === hoje ? "hoje" : dia < hoje ? "passado" : ""}${dia === atual ? " atual" : ""}`}
            aria-current={dia === atual ? "date" : undefined}
            aria-label={`${dataLonga(dia)}, ${plural(quantos, "item", "itens")}`}
          >
            <small>{semana}</small>
            <b>{numero}</b>
            <Pontos modulos={modulosDoDia(eventos, dia)} />
          </Link>
        );
      })}
    </nav>
  );
}

const rotulo = (r: Recordacao, dia: string) => {
  if (r.inicio === dia) return dia === isoEm(0) ? "Hoje" : "Neste dia";
  if (r.fim && r.inicio < dia && dia <= r.fim) return "Durante estes dias";
  return `Há ${plural(Number(dia.slice(0, 4)) - Number(r.inicio.slice(0, 4)), "ano", "anos")}`;
};

function Lembranca({ r, dia }: { r: Recordacao; dia: string }) {
  const { nomes } = useNomes();
  const Icone = iconeDoTipo(r.tipo);
  const pessoas = nomes(r.pessoas);
  const locais = nomes(r.locais).join(", ");
  const capa = capaDe(r);
  const deLink = useImagemDeLink(r.links);
  return (
    <article className={capa || deLink.capa ? "com-foto" : undefined}>
      {capa ? (
        <Miniatura arquivo={capa} className="lembranca-foto" />
      ) : (
        deLink.capa && (
          <img
            className="lembranca-foto"
            src={deLink.capa}
            alt=""
            loading="lazy"
            onLoad={anotarFormato}
            onError={deLink.aoFalhar}
          />
        )
      )}
      <p className="lembranca-quando">
        <Icone aria-hidden="true" />
        <b>{rotulo(r, dia)}</b>
        <span>{dataAproximada(r.inicio, r.inicio_precisao)}</span>
      </p>
      <h2>
        <Link to={`/recordacoes/${r.id}`}>{r.titulo}</Link> <Reacoes emojis={r.emojis} />
      </h2>
      {r.relato && <p className="lembranca-relato">{textoPuro(r.relato)}</p>}
      {(locais || pessoas.length > 0) && (
        <footer>
          {pessoas.length > 0 && (
            <span>
              <Avatares pessoas={r.pessoas} />
              com {listar(pessoas.map((n) => n.split(" ")[0]))}
            </span>
          )}
          {locais && (
            <span>
              <MapPin aria-hidden="true" />
              {locais}
            </span>
          )}
        </footer>
      )}
    </article>
  );
}

/** Em destaque no alto da página: primeiro o que foi vivido no dia, depois os outros anos. */
export function Lembrancas(props: { dia: string; recordacoes: Recordacao[]; nesteDia: Recordacao[] }) {
  const todas = [...props.recordacoes, ...props.nesteDia];
  if (!todas.length) return null;
  return (
    <section className="lembrancas mod-recordacoes" aria-label="Recordações">
      {todas.map((r) => (
        <Lembranca key={r.id} r={r} dia={props.dia} />
      ))}
    </section>
  );
}

/** No alto do Hoje: quem faz aniversário no dia chama mais atenção que os próximos. */
export function AniversariosEmDestaque({ dia, aniversarios }: { dia: string; aniversarios: DadosHoje["aniversarios"] }) {
  if (!aniversarios.length) return null;
  return (
    <ul className="aniversarios" aria-label="Aniversários">
      {aniversarios.map((a) => {
        const hoje = a.data === dia;
        return (
          <li key={a.pessoa} className={hoje ? "hoje" : undefined}>
            <Avatar nome={a.nome} pessoa={a.pessoa} grande={hoje} />
            <span>
              {hoje && (
                <small>
                  <Cake aria-hidden="true" />
                  Aniversário hoje
                </small>
              )}
              <Link to={`/pessoas/${a.pessoa}`}>{a.nome}</Link>
              {hoje ? (
                a.idade && <small>Faz {a.idade} anos</small>
              ) : (
                <small>
                  <Cake aria-hidden="true" />
                  {[quandoSera(a.data), a.idade && `${a.idade} anos`].filter(Boolean).join(" · ")}
                </small>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** “amanhã” ou “segunda, 4 de jan.”: a lista vai só até a semana que vem, então o ano sobra. */
function quandoSera(iso: string) {
  if (iso === isoEm(1)) return "amanhã";
  const { dia, mes } = partesDaData(iso);
  const semana = new Date(`${iso}T12:00`).toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana.replace("-feira", "")}, ${dia} de ${mes}.`;
}

export function Aniversarios({ aniversarios }: { aniversarios: DadosHoje["aniversarios"] }) {
  if (!aniversarios.length) return null;
  return (
    <Painel titulo="Aniversários">
      <ul className="itens">
        {aniversarios.map((a) => (
          <li key={a.pessoa}>
            <Avatar nome={a.nome} pessoa={a.pessoa} />
            <Link to={`/pessoas/${a.pessoa}`} className="corpo">
              {a.nome}
              {a.idade && <small>{a.idade} anos</small>}
            </Link>
          </li>
        ))}
      </ul>
    </Painel>
  );
}
