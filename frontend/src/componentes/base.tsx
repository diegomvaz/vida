import { Trash2, X } from "lucide-react";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { BotaoIcone } from "./ui";

type Consulta = { error: Error | null; refetch: () => unknown };

export function Carregando({ consulta }: { consulta: Consulta }) {
  if (!consulta.error)
    return (
      <div className="esqueleto" role="status" aria-label="Carregando">
        <i />
        <i />
        <i />
      </div>
    );
  return (
    <div className="vazio" role="alert">
      <strong>Não foi possível carregar</strong>
      <p>{consulta.error.message}</p>
      <button onClick={() => consulta.refetch()}>Tentar de novo</button>
    </div>
  );
}

// Tocar nisto muda o que está na janela sem passar por um campo de texto.
const ESCOLHAS = ".opcao, .ficha, [role=option], canvas";

/** Um clique no fundo tem o próprio dialog como alvo, mas cai fora do retângulo dele. */
function noFundo(e: MouseEvent<HTMLDialogElement>) {
  if (e.target !== e.currentTarget) return false;
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}

/** Janela no centro da tela; no celular, sobe de baixo. Tocar fora dela também fecha. */
export function Folha(props: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  /** Só fecha de propósito: para o que não dá para ver ou medir de novo. */
  firme?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const mexeu = useRef(false);
  const comecouFora = useRef(false);
  const [perguntando, setPerguntando] = useState(false);
  useEffect(() => {
    const dialogo = ref.current!;
    if (!dialogo.open) dialogo.showModal();
    // Nenhum campo começa em foco: no celular, isso abriria o teclado sozinho.
    dialogo.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className="folha"
      aria-label={props.titulo}
      // O React repassa também o fechamento de uma janela aberta a partir desta.
      onClose={(e) => e.target === e.currentTarget && props.aoFechar()}
      onInput={() => (mexeu.current = true)}
      // Selecionar um texto e soltar o botão do lado de fora não é tocar fora.
      onPointerDown={(e) => (comecouFora.current = noFundo(e))}
      onClick={(e) => {
        if ((e.target as Element).closest(ESCOLHAS)) mexeu.current = true;
        if (props.firme || !comecouFora.current || !noFundo(e)) return;
        if (mexeu.current) setPerguntando(true);
        else ref.current?.close();
      }}
    >
      <header>
        <h2>{props.titulo}</h2>
        <BotaoIcone icone={X} rotulo="Fechar" onClick={() => ref.current?.close()} />
        {perguntando && (
          <div className="descartar" role="alert">
            <span>Fechar sem salvar?</span>
            <button type="button" className="perigo" onClick={() => ref.current?.close()}>
              Descartar
            </button>
            <button type="button" autoFocus onClick={() => setPerguntando(false)}>
              Continuar
            </button>
          </div>
        )}
      </header>
      <div className="folha-corpo">{props.children}</div>
    </dialog>
  );
}

export function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      {children}
    </label>
  );
}

export function Erro({ children }: { children?: ReactNode }) {
  return children ? (
    <p className="erro" role="alert">
      {children}
    </p>
  ) : null;
}

/** Pede um segundo toque antes de excluir. */
export function BotaoExcluir({ aoConfirmar }: { aoConfirmar: () => void }) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando)
    return (
      <button type="button" className="discreto" onClick={() => setConfirmando(true)}>
        <Trash2 aria-hidden="true" />
        Excluir
      </button>
    );
  return (
    <span className="linha">
      <button type="button" className="perigo" onClick={aoConfirmar}>
        Excluir de vez
      </button>
      <button type="button" className="discreto" onClick={() => setConfirmando(false)}>
        Manter
      </button>
    </span>
  );
}

type Aviso = { texto: string; desfazer?: () => void };
const ContextoAviso = createContext<(aviso: Aviso) => void>(() => {});
export const useAviso = () => useContext(ContextoAviso);

export function AvisoProvedor({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const relogio = useRef<number>(undefined);
  const mostrar = useCallback((novo: Aviso) => {
    window.clearTimeout(relogio.current);
    setAviso(novo);
    relogio.current = window.setTimeout(() => setAviso(null), novo.desfazer ? 7000 : 3500);
  }, []);
  return (
    <ContextoAviso.Provider value={mostrar}>
      {children}
      <div className="aviso" role="status">
        {aviso && (
          <div>
            <span>{aviso.texto}</span>
            {aviso.desfazer && (
              <button
                onClick={() => {
                  setAviso(null);
                  aviso.desfazer!();
                }}
              >
                Desfazer
              </button>
            )}
          </div>
        )}
      </div>
    </ContextoAviso.Provider>
  );
}
