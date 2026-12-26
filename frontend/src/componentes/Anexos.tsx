import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Paperclip, Upload, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { api, atualizarDados } from "../api";
import { plural } from "../formato";
import type { Arquivo } from "../tipos";
import { BotaoExcluir, useAviso } from "./base";
import { useEnviar } from "./enviar";
import { BotaoIcone, Painel, Partes, Selo } from "./ui";

// Com esta lista, o iPhone converte as fotos para JPG antes de enviar.
export const FOTOS = "image/jpeg,image/png,image/webp";
const ACEITOS = `application/pdf,${FOTOS}`;
const MAXIMO = 25 * 1024 * 1024;

/** O registro a que o arquivo pertence; o tipo é o nome usado pela API. */
export type Dono = { tipo: "exame" | "consulta" | "recordacao" | "tarefa" | "pessoa"; id: string };

export function enviarArquivo(dono: Dono, papel: string, arquivo: File) {
  if (arquivo.size > MAXIMO) return Promise.reject(new Error("O arquivo passa de 25 MB."));
  const dados = new FormData();
  dados.set("dono_tipo", dono.tipo);
  dados.set("dono_id", dono.id);
  dados.set("papel", papel);
  dados.set("arquivo", arquivo);
  return api("arquivos", "POST", dados);
}

/** Envia um por um: um arquivo recusado não impede os outros. Devolve os erros. */
export async function enviarVarios(
  dono: Dono,
  papel: string,
  arquivos: File[],
  aoAndar?: (feitos: number) => void,
) {
  const erros: string[] = [];
  for (const [i, arquivo] of arquivos.entries()) {
    aoAndar?.(i + 1);
    try {
      await enviarArquivo(dono, papel, arquivo);
    } catch (erro) {
      erros.push(`${arquivo.name}: ${(erro as Error).message}`);
    }
  }
  return erros;
}

export const ehFoto = (a: Arquivo) => a.tipo_mime.startsWith("image/");
const conteudo = (a: Arquivo) => `/api/arquivos/${a.id}/conteudo`;

export const tamanhoLegivel = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

/** A miniatura fica no app, então abre rápido mesmo com o original no Drive. */
export const Miniatura = ({ arquivo, className }: { arquivo: Arquivo; className?: string }) => (
  <img
    className={className}
    src={`/api/arquivos/${arquivo.id}/miniatura`}
    alt=""
    loading="lazy"
    onError={(e) => {
      // Sem miniatura (foto antiga ou danificada), usa o original uma única vez.
      const original = conteudo(arquivo);
      if (!e.currentTarget.src.endsWith(original)) e.currentTarget.src = original;
    }}
  />
);

/** Botão que abre a câmera, as fotos ou os arquivos do aparelho. */
export function EscolherArquivo(props: {
  rotulo: string;
  ocupado?: boolean;
  varios?: boolean;
  soFotos?: boolean;
  aoEscolher: (arquivos: File[]) => void;
}) {
  return (
    <label className={`botao escolher${props.ocupado ? " ocupado" : ""}`}>
      <Upload aria-hidden="true" />
      {props.rotulo}
      <input
        type="file"
        className="oculto"
        accept={props.soFotos ? FOTOS : ACEITOS}
        multiple={props.varios}
        disabled={props.ocupado}
        onChange={(e) => {
          const arquivos = [...(e.target.files ?? [])];
          // Permite escolher o mesmo arquivo de novo depois de um erro.
          e.target.value = "";
          if (arquivos.length) props.aoEscolher(arquivos);
        }}
      />
    </label>
  );
}

type PropsAnexos = {
  dono: Dono;
  papel: string;
  titulo: string;
  vazio: ReactNode;
  /** Mostra as fotos em mosaico, com visualização em tela cheia. */
  galeria?: boolean;
};

export function Anexos(props: PropsAnexos & { arquivos: Arquivo[] }) {
  const { dono, papel } = props;
  const avisar = useAviso();
  const { enviar } = useEnviar();
  const [feitos, setFeitos] = useState<[number, number] | null>(null);
  const [visto, setVisto] = useState<number | null>(null);
  const arquivos = props.arquivos.filter((a) => a.papel === papel);
  const fotos = props.galeria ? arquivos.filter(ehFoto) : [];
  const lista = arquivos.filter((a) => !fotos.includes(a));

  const envio = useMutation({
    mutationFn: async (novos: File[]) => {
      const erros = await enviarVarios(dono, papel, novos, (i) => setFeitos([i, novos.length]));
      if (erros.length) throw new Error(erros.join(" "));
      return novos.length;
    },
    onSuccess: (n) => avisar({ texto: n === 1 ? "Arquivo anexado." : `${n} arquivos anexados.` }),
    onError: (e) => avisar({ texto: e.message }),
    onSettled: () => {
      setFeitos(null);
      atualizarDados();
    },
  });
  const excluir = (a: Arquivo) =>
    enviar({ rota: `arquivos/${a.id}`, metodo: "DELETE", aviso: "Arquivo excluído." });

  return (
    <Painel titulo={props.titulo} total={arquivos.length}>
      {fotos.length > 0 && (
        <ul className="galeria">
          {fotos.map((a, i) => (
            <li key={a.id}>
              <button aria-label={`Ver ${a.nome}`} onClick={() => setVisto(i)}>
                <Miniatura arquivo={a} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista.length > 0 && (
        <ul className="itens">
          {lista.map((a) => (
            <li key={a.id}>
              {ehFoto(a) ? (
                <Miniatura arquivo={a} className="miniatura passa" />
              ) : (
                <span className="azulejo passa">
                  <FileText aria-hidden="true" />
                </span>
              )}
              <a className="corpo" href={conteudo(a)} target="_blank" rel="noreferrer">
                {a.nome}
                <Partes itens={[ehFoto(a) ? "Foto" : "PDF", tamanhoLegivel(a.tamanho)]} />
              </a>
              {a.situacao === "ausente" && <Selo tom="alerta">apagado no Drive</Selo>}
              <BotaoExcluir aoConfirmar={() => excluir(a)} />
            </li>
          ))}
        </ul>
      )}
      <div className="recheio">
        {arquivos.length === 0 && <p className="apoio">{props.vazio}</p>}
        <div className="linha">
          <EscolherArquivo
            varios
            ocupado={envio.isPending}
            rotulo={
              feitos
                ? `Enviando ${feitos[0]} de ${feitos[1]}…`
                : arquivos.length
                  ? "Adicionar mais"
                  : "Adicionar fotos ou PDF"
            }
            aoEscolher={envio.mutate}
          />
        </div>
      </div>
      {visto !== null && fotos.length > 0 && (
        <Visor
          fotos={fotos}
          indice={Math.min(visto, fotos.length - 1)}
          aoMudar={setVisto}
          aoFechar={() => setVisto(null)}
          aoExcluir={excluir}
        />
      )}
    </Painel>
  );
}

/** Para telas que ainda não trazem a lista de arquivos junto com o registro. */
export function AnexosDe(props: PropsAnexos) {
  const { tipo, id } = props.dono;
  const { data } = useQuery<Arquivo[]>({
    queryKey: [`arquivos?dono_tipo=${tipo}&dono_id=${id}`],
  });
  return data ? <Anexos {...props} arquivos={data} /> : null;
}

function Visor(props: {
  fotos: Arquivo[];
  indice: number;
  aoMudar: (indice: number) => void;
  aoFechar: () => void;
  aoExcluir: (a: Arquivo) => void;
}) {
  const { fotos, indice } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const foto = fotos[indice];
  const [falhou, setFalhou] = useState<string | null>(null);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);
  const ir = (passo: number) => props.aoMudar((indice + passo + fotos.length) % fotos.length);
  return (
    <dialog
      ref={ref}
      className="visor"
      aria-label={foto.nome}
      onClose={props.aoFechar}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") ir(-1);
        if (e.key === "ArrowRight") ir(1);
      }}
    >
      <header>
        <span>
          {foto.nome}
          {fotos.length > 1 && `, ${indice + 1} de ${fotos.length}`}
        </span>
        {fotos.length > 1 && (
          <>
            <BotaoIcone icone={ChevronLeft} rotulo="Foto anterior" onClick={() => ir(-1)} />
            <BotaoIcone icone={ChevronRight} rotulo="Próxima foto" onClick={() => ir(1)} />
          </>
        )}
        <a className="botao icone" href={conteudo(foto)} target="_blank" rel="noreferrer" aria-label="Abrir original" title="Abrir original">
          <ExternalLink aria-hidden="true" />
        </a>
        <BotaoExcluir key={foto.id} aoConfirmar={() => props.aoExcluir(foto)} />
        <BotaoIcone icone={X} rotulo="Fechar" onClick={() => ref.current?.close()} />
      </header>
      {falhou === foto.id ? (
        <p className="vazio">
          Não foi possível abrir esta foto. Ela pode ter sido apagada no Google Drive, ou a conexão
          caiu.
        </p>
      ) : (
        <img key={foto.id} src={conteudo(foto)} alt={foto.nome} onError={() => setFalhou(foto.id)} />
      )}
    </dialog>
  );
}

/** Pedido escolhido ainda no cadastro; é enviado depois que o exame é salvo. */
export function CampoPedido(props: { arquivo: File | null; aoMudar: (arquivo: File | null) => void }) {
  return (
    <fieldset>
      <legend>Pedido do exame (opcional)</legend>
      <div className="linha">
        <EscolherArquivo
          rotulo={props.arquivo ? "Trocar arquivo" : "Anexar foto ou PDF"}
          aoEscolher={([arquivo]) => props.aoMudar(arquivo)}
        />
        {props.arquivo && (
          <button type="button" className="ficha" onClick={() => props.aoMudar(null)}>
            <Paperclip aria-hidden="true" />
            {props.arquivo.name} ×
          </button>
        )}
      </div>
    </fieldset>
  );
}

/** Arquivos escolhidos antes de o registro existir; vão junto quando ele é salvo. */
export function CampoArquivos(props: {
  arquivos: File[];
  aoMudar: (arquivos: File[]) => void;
  legenda?: string;
  /** Quantos o registro já tem; esses aparecem na página dele. */
  guardados?: number;
}) {
  const { arquivos } = props;
  return (
    <fieldset>
      <legend>{props.legenda ?? "Fotos e documentos"}</legend>
      <div className="linha">
        <EscolherArquivo
          varios
          rotulo={arquivos.length ? "Adicionar mais" : "Anexar fotos ou PDF"}
          aoEscolher={(novos) => props.aoMudar([...arquivos, ...novos])}
        />
        {arquivos.map((a, i) => (
          <button
            key={i}
            type="button"
            className="ficha"
            aria-label={`Tirar ${a.name}`}
            onClick={() => props.aoMudar(arquivos.filter((_, j) => j !== i))}
          >
            <Paperclip aria-hidden="true" />
            {a.name} ×
          </button>
        ))}
      </div>
      {!!props.guardados && (
        <small>{contarArquivos(props.guardados)} já na página, onde dá para ver e excluir.</small>
      )}
    </fieldset>
  );
}

export const contarArquivos = (n: number) => plural(n, "arquivo", "arquivos");
