import {
  BookHeart,
  ChevronLeft,
  GraduationCap,
  HeartPulse,
  ListChecks,
  type LucideIcon,
  UserRound,
} from "lucide-react";
import { type ButtonHTMLAttributes, type ReactNode, useState } from "react";
import { Link } from "react-router";

import { partesDaData } from "../formato";
import type { Precisao } from "../tipos";
import { useFoto, useNomes } from "./nomes";

export type Modulo = "tarefas" | "saude" | "recordacoes" | "estudos" | "pessoas";
export const ICONES: Record<Modulo, LucideIcon> = {
  tarefas: ListChecks,
  saude: HeartPulse,
  recordacoes: BookHeart,
  estudos: GraduationCap,
  pessoas: UserRound,
};

export function moduloDaRota(rota: string): Modulo {
  const inicio = rota.split(/[/?]/)[1];
  return inicio in ICONES ? (inicio as Modulo) : "pessoas";
}

/** Quatro pétalas, uma por módulo. */
export const Marca = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="var(--tarefas)" d="M11.2 11.2H6a5.2 5.2 0 1 1 5.2-5.2Z" />
    <path fill="var(--saude)" d="M12.8 11.2V6a5.2 5.2 0 1 1 5.2 5.2Z" />
    <path fill="var(--recordacoes)" d="M11.2 12.8V18a5.2 5.2 0 1 1-5.2-5.2Z" />
    <path fill="var(--estudos)" d="M12.8 12.8H18a5.2 5.2 0 1 1-5.2 5.2Z" />
  </svg>
);

export function Azulejo(props: { modulo: Modulo; icone?: LucideIcon; grande?: boolean }) {
  const Icone = props.icone ?? ICONES[props.modulo];
  return (
    <span className={`azulejo passa mod-${props.modulo}${props.grande ? " grande" : ""}`}>
      <Icone aria-hidden="true" />
    </span>
  );
}

export function Cabecalho(props: {
  titulo: string;
  sub?: ReactNode;
  voltar?: [rota: string, nome: string];
  icone?: ReactNode;
  children?: ReactNode;
}) {
  const textos = (
    <div className="pilha" style={{ gap: "0.2rem" }}>
      <h1>{props.titulo}</h1>
      {props.sub && <p className="apoio">{props.sub}</p>}
    </div>
  );
  return (
    <header className="cabecalho">
      <div>
        {props.voltar && (
          <Link to={props.voltar[0]} className="voltar">
            <ChevronLeft aria-hidden="true" />
            {props.voltar[1]}
          </Link>
        )}
        {props.icone ? (
          <div className="com-icone">
            {props.icone}
            {textos}
          </div>
        ) : (
          textos
        )}
      </div>
      {props.children && <div className="linha">{props.children}</div>}
    </header>
  );
}

export function Painel(props: {
  titulo?: string;
  total?: number;
  acao?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`painel ${props.className ?? ""}`}>
      {props.titulo && (
        <header>
          <h2>
            {props.titulo}
            {props.total !== undefined && <span> {props.total}</span>}
          </h2>
          {props.acao}
        </header>
      )}
      {props.children}
    </section>
  );
}

export function Vazio(props: { icone: LucideIcon; titulo: string; children?: ReactNode }) {
  const Icone = props.icone;
  return (
    <div className="vazio">
      <Icone aria-hidden="true" />
      <strong>{props.titulo}</strong>
      {props.children}
    </div>
  );
}

export function BotaoIcone({
  icone: Icone,
  rotulo,
  ...resto
}: { icone: LucideIcon; rotulo: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="icone" aria-label={rotulo} title={rotulo} {...resto}>
      <Icone aria-hidden="true" />
    </button>
  );
}

export type Tom = "bom" | "ruim" | "alerta" | "info" | "neutro";
export const Selo = ({ tom = "neutro", children }: { tom?: Tom; children: ReactNode }) => (
  <span className={`selo ${tom}`}>{children}</span>
);

/** Tons das situações de todos os módulos. */
const TONS: Record<string, Tom> = {
  realizada: "bom",
  concluido: "bom",
  concluida: "bom",
  aprovada: "bom",
  com_resultado: "bom",
  dominado: "bom",
  agendada: "info",
  agendado: "info",
  em_andamento: "info",
  cursando: "info",
  em_uso: "info",
  prevista: "info",
  pedido: "alerta",
  faltou: "alerta",
  reprovada: "alerta",
};
export const Situacao = ({ valor, nomes }: { valor: string; nomes: Record<string, string> }) => (
  <Selo tom={TONS[valor]}>{nomes[valor] ?? valor}</Selo>
);

const CORES: Modulo[] = ["tarefas", "saude", "recordacoes", "estudos"];
/** A foto da pessoa ou, sem ela, as iniciais. */
export function Avatar(props: {
  nome: string;
  pessoa?: string;
  /** Usada no lugar da foto salva, como a prévia de uma foto nova. */
  imagem?: string | null;
  grande?: boolean;
}) {
  const { nome, grande } = props;
  const salva = useFoto(props.pessoa);
  const imagem = props.imagem ?? salva;
  const [falhou, setFalhou] = useState<string | null>(null);
  const partes = nome.trim().replace(/^(Dra?|Prof|Seu)\.?\s+/, "").split(/\s+/);
  const iniciais = (partes[0]?.[0] ?? "") + (partes.length > 1 ? partes.at(-1)![0] : "");
  const soma = [...nome].reduce((s, c) => s + c.charCodeAt(0), 0);
  return (
    <span
      className={`avatar passa mod-${CORES[soma % 4]}${grande ? " grande" : ""}`}
      title={nome}
      aria-hidden="true"
    >
      {imagem && imagem !== falhou ? (
        <img src={imagem} alt="" loading="lazy" onError={() => setFalhou(imagem)} />
      ) : (
        iniciais.toUpperCase()
      )}
    </span>
  );
}

/** Com `comNome`, uma pessoa sozinha aparece também pelo nome; mais de uma não caberia. */
export function Avatares({ pessoas, comNome }: { pessoas: string[]; comNome?: boolean }) {
  const { pessoas: todas } = useNomes();
  const presentes = todas.filter((p) => pessoas.includes(p.id));
  if (!presentes.length) return null;
  const nomes = `Com ${presentes.map((p) => p.nome).join(", ")}`;
  return (
    <span className="avatares" role="img" aria-label={nomes} title={nomes}>
      {presentes.slice(0, 4).map((p) => (
        <Avatar key={p.id} nome={p.nome} pessoa={p.id} />
      ))}
      {comNome && presentes.length === 1 && <small>{presentes[0].nome}</small>}
      {presentes.length > 4 && <small>+{presentes.length - 4}</small>}
    </span>
  );
}

export function DataBloco(props: { iso: string; precisao?: Precisao; modulo?: Modulo }) {
  const { dia, mes } = partesDaData(props.iso);
  const precisao = props.precisao ?? "dia";
  return (
    <span className={`data-bloco passa${props.modulo ? ` mod-${props.modulo}` : ""}`}>
      {precisao === "ano" ? (
        <i>{props.iso.slice(0, 4)}</i>
      ) : (
        <>
          {precisao === "dia" && <b>{dia}</b>}
          <i>{mes}</i>
        </>
      )}
    </span>
  );
}

export function Segmentado<T extends string>(props: {
  rotulo: string;
  opcoes: Partial<Record<T, string>>;
  valor: T;
  aoMudar: (valor: T) => void;
}) {
  return (
    <div className="segmentado" role="group" aria-label={props.rotulo}>
      {(Object.keys(props.opcoes) as T[]).map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === props.valor}
          onClick={() => props.aoMudar(o)}
        >
          {props.opcoes[o]}
        </button>
      ))}
    </div>
  );
}

export type Fato = [nome: string, valor: ReactNode];
export function Fatos({ itens }: { itens: Fato[] }) {
  return (
    <dl className="fatos">
      {itens
        .filter(([, valor]) => valor)
        .map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
    </dl>
  );
}

export const Numeros = ({ itens }: { itens: Fato[] }) => (
  <Painel>
    <dl className="numeros">
      {itens.map(([nome, valor]) => (
        <div key={nome}>
          <dt>{nome}</dt>
          <dd>{valor}</dd>
        </div>
      ))}
    </dl>
  </Painel>
);

/** Partes de uma linha de apoio, separadas por pontos. */
export const Partes = ({ itens }: { itens: (ReactNode | false | null | undefined)[] }) => {
  const validos = itens.filter(Boolean);
  return validos.length ? (
    <small>
      {validos.map((i, n) => (
        <span key={n}>{i}</span>
      ))}
    </small>
  ) : null;
};
