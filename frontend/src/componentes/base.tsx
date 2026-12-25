import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

type Consulta = { error: Error | null; refetch: () => unknown };

export function Carregando({ consulta }: { consulta: Consulta }) {
  if (!consulta.error) return <p className="vazio">Carregando…</p>;
  return (
    <div className="vazio" role="alert">
      <p>{consulta.error.message}</p>
      <button onClick={() => consulta.refetch()}>Tentar de novo</button>
    </div>
  );
}

export function Folha(props: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current!;
    if (!dialogo.open) dialogo.showModal();
    // showModal foca o primeiro botão; o campo principal vem antes.
    dialogo.querySelector<HTMLElement>("[data-foco]")?.focus();
  }, []);
  return (
    <dialog ref={ref} className="folha" aria-label={props.titulo} onClose={props.aoFechar}>
      <header>
        <h2>{props.titulo}</h2>
        <button type="button" className="discreto" onClick={() => ref.current?.close()}>
          Fechar
        </button>
      </header>
      {props.children}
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
    relogio.current = window.setTimeout(() => setAviso(null), 7000);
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
