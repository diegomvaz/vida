import { useMutation } from "@tanstack/react-query";
import { FileText, Paperclip, Upload } from "lucide-react";
import type { ReactNode } from "react";

import { api, atualizarDados } from "../api";
import type { Anexo, Exame } from "../tipos";
import { BotaoExcluir, useAviso } from "./base";
import { useEnviar } from "./enviar";
import { Painel, Partes } from "./ui";

// Com esta lista, o iPhone converte as fotos para JPG antes de enviar.
const ACEITOS = "application/pdf,image/jpeg,image/png,image/webp";
const MAXIMO = 15 * 1024 * 1024;

export function enviarAnexo(exame: string, tipo: Anexo["tipo"], arquivo: File) {
  if (arquivo.size > MAXIMO) return Promise.reject(new Error("O arquivo passa de 15 MB."));
  const dados = new FormData();
  dados.set("tipo", tipo);
  dados.set("arquivo", arquivo);
  return api(`exames/${exame}/anexos`, "POST", dados);
}

const tamanho = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

/** Botão que abre a câmera, as fotos ou os arquivos do aparelho. */
export function EscolherArquivo(props: {
  rotulo: string;
  ocupado?: boolean;
  aoEscolher: (arquivo: File) => void;
}) {
  return (
    <label className={`botao escolher${props.ocupado ? " ocupado" : ""}`}>
      <Upload aria-hidden="true" />
      {props.ocupado ? "Enviando…" : props.rotulo}
      <input
        type="file"
        className="oculto"
        accept={ACEITOS}
        disabled={props.ocupado}
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          // Permite escolher o mesmo arquivo de novo depois de um erro.
          e.target.value = "";
          if (arquivo) props.aoEscolher(arquivo);
        }}
      />
    </label>
  );
}

export function Anexos(props: {
  exame: Exame;
  tipo: Anexo["tipo"];
  titulo: string;
  vazio: ReactNode;
}) {
  const { exame, tipo } = props;
  const avisar = useAviso();
  const { enviar } = useEnviar();
  const anexos = exame.anexos.filter((a) => a.tipo === tipo);
  const envio = useMutation({
    mutationFn: (arquivo: File) => enviarAnexo(exame.id, tipo, arquivo),
    onSuccess: () => avisar({ texto: "Arquivo anexado." }),
    onError: (e) => avisar({ texto: e.message }),
    onSettled: () => atualizarDados(),
  });
  return (
    <Painel titulo={props.titulo} total={anexos.length}>
      {anexos.length > 0 && (
        <ul className="itens">
          {anexos.map((a) => (
            <li key={a.id}>
              {a.tipo_mime === "application/pdf" ? (
                <span className="azulejo passa mod-saude">
                  <FileText aria-hidden="true" />
                </span>
              ) : (
                <img className="miniatura passa" src={`/api/anexos-exame/${a.id}`} alt="" loading="lazy" />
              )}
              <a className="corpo" href={`/api/anexos-exame/${a.id}`} target="_blank" rel="noreferrer">
                {a.nome}
                <Partes itens={[a.tipo_mime === "application/pdf" ? "PDF" : "Foto", tamanho(a.tamanho)]} />
              </a>
              <BotaoExcluir
                aoConfirmar={() =>
                  enviar({ rota: `anexos-exame/${a.id}`, metodo: "DELETE", aviso: "Anexo excluído." })
                }
              />
            </li>
          ))}
        </ul>
      )}
      <div className="recheio">
        {anexos.length === 0 && <p className="apoio">{props.vazio}</p>}
        <div className="linha">
          <EscolherArquivo
            rotulo={anexos.length ? "Anexar outro" : "Anexar foto ou PDF"}
            ocupado={envio.isPending}
            aoEscolher={envio.mutate}
          />
        </div>
      </div>
    </Painel>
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
          aoEscolher={props.aoMudar}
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
