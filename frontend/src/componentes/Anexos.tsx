import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Film,
  Music,
  Paperclip,
  Play,
  Plus,
  Upload,
  X,
} from "lucide-react";
import {
  lazy,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router";

import { atualizarDados } from "../api";
import { type Dono, enviarVarios } from "../envio";
import { plural } from "../formato";
import type { Arquivo, Recordacao } from "../tipos";
import { BotaoExcluir, useAviso } from "./base";
import { useEnviar } from "./enviar";
import { BotaoIcone, Painel, Partes, Selo } from "./ui";

// Com esta lista, o iPhone converte as fotos para JPG antes de enviar.
export const FOTOS = "image/jpeg,image/png,image/webp";
// Alguns navegadores não reconhecem todo vídeo pelo tipo, só pela extensão.
const MIDIAS = `${FOTOS},video/*,.mov,.mkv,.avi`;
const AUDIOS = "audio/*,.mp3,.m4a,.wav,.ogg,.opus,.flac,.aac";
const ACEITOS = `application/pdf,${MIDIAS},${AUDIOS}`;
const oQueCabe = (semPdf?: boolean) => (semPdf ? "fotos ou vídeos" : "fotos, vídeos, áudios ou PDF");

export const ehFoto = (a: Arquivo) => a.tipo_mime.startsWith("image/");
export const ehVideo = (a: Arquivo) => a.tipo_mime.startsWith("video/");
const ehAudio = (a: Arquivo) => a.tipo_mime.startsWith("audio/");
const ehMidia = (a: Arquivo) => ehFoto(a) || ehVideo(a);
const nomeDoTipo = (a: Arquivo) => (ehFoto(a) ? "Foto" : ehVideo(a) ? "Vídeo" : ehAudio(a) ? "Áudio" : "PDF");
/** O que representa a recordação nas listas: a capa escolhida, a primeira foto ou, sem nenhuma, um vídeo. */
export const capaDe = ({ arquivos, capa }: Pick<Recordacao, "arquivos" | "capa">) =>
  arquivos.find((a) => a.id === capa) ?? arquivos.find(ehFoto) ?? arquivos.find(ehVideo);
export const midiasDe = (arquivos: Arquivo[]) => arquivos.filter(ehMidia);
const ehPdf = (a: Arquivo) => a.tipo_mime === "application/pdf";
/** O leitor é pesado: só é baixado por quem abre um PDF no celular. */
const LeitorPdf = lazy(() => import("./LeitorPdf"));
/** No app instalado no celular, o que abre em outra aba fica sem caminho de volta. */
const noCelular = () => matchMedia("(max-width: 859px), (pointer: coarse)").matches;
const conteudo = (a: Arquivo) => `/api/arquivos/${a.id}/conteudo`;

const UNIDADES = ["KB", "MB", "GB", "TB"];
export function tamanhoLegivel(bytes: number) {
  let valor = bytes / 1024;
  let i = 0;
  while (valor >= 1024 && i < UNIDADES.length - 1) {
    valor /= 1024;
    i++;
  }
  const casas = i === 0 ? 0 : 1;
  return `${Math.max(1, valor).toLocaleString("pt-BR", { maximumFractionDigits: casas })} ${UNIDADES[i]}`;
}

/** A partir desta proporção, a imagem é tratada como horizontal. */
export const DEITADA = 1.15;

/** Anota na imagem o formato dela. As quase quadradas preenchem o quadro da galeria sem perda visível. */
export function anotarFormato({ currentTarget: img }: { currentTarget: HTMLImageElement }) {
  const proporcao = img.naturalWidth / img.naturalHeight;
  img.dataset.formato = proporcao >= DEITADA ? "deitada" : proporcao > 0.87 ? "quadrada" : "em-pe";
}

/** A miniatura fica no app, então abre rápido mesmo com o original no Drive. */
export function Miniatura({ arquivo, className = "" }: { arquivo: Arquivo; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  if (falhou && ehVideo(arquivo))
    return (
      <span className={`${className} sem-capa`}>
        <Film aria-hidden="true" />
      </span>
    );
  return (
    <img
      className={className}
      // Sem miniatura (foto antiga ou danificada), usa o original.
      src={falhou ? conteudo(arquivo) : `/api/arquivos/${arquivo.id}/miniatura`}
      alt=""
      loading="lazy"
      onLoad={anotarFormato}
      onError={() => setFalhou(true)}
    />
  );
}

/** Marca, sobre a miniatura, que aquilo é um vídeo. */
export const SinalDeVideo = () => (
  <span className="tocar">
    <Play aria-hidden="true" />
  </span>
);

/** Botão que abre a câmera, as fotos ou os arquivos do aparelho. */
export function EscolherArquivo(props: {
  rotulo: string;
  ocupado?: boolean;
  varios?: boolean;
  soFotos?: boolean;
  semPdf?: boolean;
  /** Discreto, para o cabeçalho de um painel. */
  noCabecalho?: boolean;
  aoEscolher: (arquivos: File[]) => void;
}) {
  return (
    <label
      className={`botao escolher${props.ocupado ? " ocupado" : ""}${props.noCabecalho ? " discreto" : ""}`}
      title={props.noCabecalho ? `Adicionar ${oQueCabe(props.semPdf)}` : undefined}
    >
      {!props.noCabecalho ? <Upload aria-hidden="true" /> : !props.ocupado && <Plus aria-hidden="true" />}
      {props.rotulo}
      <input
        type="file"
        className="oculto"
        accept={props.soFotos ? FOTOS : props.semPdf ? MIDIAS : ACEITOS}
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
  /** Mostra fotos e vídeos em mosaico, com visualização em tela cheia. */
  galeria?: boolean;
  semPdf?: boolean;
  capa?: Capa;
};
/** Para escolher, entre as fotos e os vídeos, o que aparece nas listas. */
type Capa = { atual?: string; escolher: (a: Arquivo) => void };

export function Anexos(props: PropsAnexos & { arquivos: Arquivo[] }) {
  const { dono, papel } = props;
  const avisar = useAviso();
  const { enviar } = useEnviar();
  const [andamento, setAndamento] = useState("");
  const [visto, setVisto] = useState<number | null>(null);
  const arquivos = props.arquivos.filter((a) => a.papel === papel);
  const midias = midiasDe(arquivos);
  const lista = props.galeria ? arquivos.filter((a) => !ehMidia(a)) : arquivos;
  // O PDF aberto fica no histórico: o “voltar” do aparelho o fecha e deixa a tela como estava.
  const navegar = useNavigate();
  const local = useLocation();
  const pdf = arquivos.find((a) => a.id === local.state?.pdf);
  const abrir = (e: MouseEvent<HTMLAnchorElement>, a: Arquivo) => {
    if (!noCelular()) return;
    e.preventDefault();
    if (ehPdf(a)) navegar(local, { state: { ...local.state, pdf: a.id } });
    else if (ehAudio(a)) e.currentTarget.closest("li")!.querySelector("audio")!.play();
    else setVisto(midias.indexOf(a));
  };

  const envio = useMutation({
    mutationFn: async (novos: File[]) => {
      const erros = await enviarVarios(dono, papel, novos, setAndamento);
      if (erros.length) throw new Error(erros.join(" "));
      return novos.length;
    },
    onSuccess: (n) => avisar({ texto: n === 1 ? "Arquivo anexado." : `${n} arquivos anexados.` }),
    onError: (e) => avisar({ texto: e.message }),
    onSettled: () => {
      setAndamento("");
      atualizarDados();
    },
  });
  const excluir = (a: Arquivo) =>
    enviar({ rota: `arquivos/${a.id}`, metodo: "DELETE", aviso: "Arquivo excluído." });

  return (
    <Painel
      titulo={props.titulo}
      total={arquivos.length}
      acao={
        <EscolherArquivo
          varios
          noCabecalho
          semPdf={props.semPdf}
          ocupado={envio.isPending}
          rotulo={andamento || "Adicionar"}
          aoEscolher={envio.mutate}
        />
      }
    >
      {props.galeria && midias.length > 0 && (
        <ul className="galeria">
          {midias.map((a, i) => (
            <li key={a.id}>
              <button aria-label={`Ver ${a.nome}`} onClick={() => setVisto(i)}>
                <Miniatura arquivo={a} />
                {ehVideo(a) && <SinalDeVideo />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista.length > 0 && (
        <ul className="itens">
          {lista.map((a) => (
            <li key={a.id} className={ehAudio(a) ? "com-audio" : undefined}>
              {ehMidia(a) ? (
                <Miniatura arquivo={a} className="miniatura passa" />
              ) : (
                <span className="azulejo passa">
                  {ehAudio(a) ? <Music aria-hidden="true" /> : <FileText aria-hidden="true" />}
                </span>
              )}
              <a
                className="corpo"
                href={conteudo(a)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => abrir(e, a)}
              >
                {a.nome}
                <Partes itens={[nomeDoTipo(a), tamanhoLegivel(a.tamanho)]} />
              </a>
              {a.situacao === "ausente" && <Selo tom="alerta">apagado no Drive</Selo>}
              <BotaoExcluir aoConfirmar={() => excluir(a)} />
              {ehAudio(a) && (
                <audio controls preload="none" src={conteudo(a)} aria-label={a.nome} />
              )}
            </li>
          ))}
        </ul>
      )}
      {arquivos.length === 0 && <div className="recheio apoio">{props.vazio}</div>}
      {visto !== null && midias.length > 0 && (
        <Visor
          midias={midias}
          indice={Math.min(visto, midias.length - 1)}
          aoMudar={setVisto}
          aoFechar={() => setVisto(null)}
          aoExcluir={excluir}
          capa={props.capa}
        />
      )}
      {pdf && (
        <Suspense>
          <LeitorPdf nome={pdf.nome} endereco={conteudo(pdf)} aoFechar={() => navegar(-1)} />
        </Suspense>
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

/** Uma foto ou vídeo do visor. Só a atual busca o original; antes dele, aparece a miniatura. */
function Quadro({ arquivo, atual }: { arquivo: Arquivo; atual: boolean }) {
  const video = ehVideo(arquivo);
  const [carregou, setCarregou] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [semMiniatura, setSemMiniatura] = useState(false);
  // Ao voltar para ela, tenta de novo.
  useEffect(() => {
    if (!atual) setFalhou(false);
  }, [atual]);
  if (falhou)
    return (
      <p className="vazio">
        {video
          ? "Este vídeo não abriu aqui. O formato pode não ser aceito por este navegador, a conexão pode ter caído ou ele foi apagado no Google Drive. Tente baixar, no alto da tela."
          : "Não foi possível abrir esta foto. Ela pode ter sido apagada no Google Drive, ou a conexão caiu."}
      </p>
    );
  const miniatura = `/api/arquivos/${arquivo.id}/miniatura`;
  if (video && atual)
    return (
      <video
        src={conteudo(arquivo)}
        poster={miniatura}
        aria-label={arquivo.nome}
        controls
        autoPlay
        playsInline
        onError={() => setFalhou(true)}
      />
    );
  return (
    <>
      {!carregou && !semMiniatura && (
        <img src={miniatura} alt="" onError={() => setSemMiniatura(true)} />
      )}
      {video ? (
        <SinalDeVideo />
      ) : (
        (atual || carregou) && (
          <img
            src={conteudo(arquivo)}
            alt={arquivo.nome}
            onLoad={() => setCarregou(true)}
            onError={() => setFalhou(true)}
          />
        )
      )}
    </>
  );
}

/** Com a tela ampliada pelos dedos, arrastar serve para andar pela foto. */
function useTelaAmpliada() {
  const [ampliada, setAmpliada] = useState(false);
  useEffect(() => {
    const tela = window.visualViewport;
    if (!tela) return;
    const medir = () => setAmpliada(tela.scale > 1.01);
    medir();
    tela.addEventListener("resize", medir);
    return () => tela.removeEventListener("resize", medir);
  }, []);
  return ampliada;
}

// A barra de tempo do vídeo também se arrasta; ali o gesto é dela.
const ALTURA_DOS_CONTROLES = 90;

function Visor(props: {
  midias: Arquivo[];
  indice: number;
  aoMudar: (indice: number) => void;
  aoFechar: () => void;
  aoExcluir: (a: Arquivo) => void;
  capa?: Capa;
}) {
  const { midias, indice, capa } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const atual = midias[indice];
  const video = ehVideo(atual);
  // Quantos passos já deu, sem voltar ao zero: é o lugar de cada quadro na faixa.
  const [passos, setPassos] = useState(0);
  const [arrasto, setArrasto] = useState(0);
  const [deslizando, setDeslizando] = useState(false);
  const gesto = useRef<{ id: number; x: number; y: number; hora: number; valendo: boolean } | null>(null);
  const ampliada = useTelaAmpliada();
  const varias = midias.length > 1;
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);
  const em = (passo: number) => (indice + passo + midias.length) % midias.length;
  const ir = (passo: number, deslizar = false) => {
    if (!varias) return;
    setDeslizando(deslizar);
    setPassos(passos + passo);
    props.aoMudar(em(passo));
  };

  const aoTocar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "touch" || !varias || ampliada) return;
    // Um segundo dedo é para ampliar.
    if (!e.isPrimary) return soltar();
    const alvo = e.target as Element;
    if (
      alvo instanceof HTMLVideoElement &&
      e.clientY > alvo.getBoundingClientRect().bottom - ALTURA_DOS_CONTROLES
    )
      return;
    gesto.current = { id: e.pointerId, x: e.clientX, y: e.clientY, hora: e.timeStamp, valendo: false };
  };
  const aoArrastar = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (g?.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (!g.valendo) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return;
      g.valendo = true;
      // A miniatura tocada pode sair da tela no meio do gesto.
      e.currentTarget.setPointerCapture(e.pointerId);
      setDeslizando(false);
    }
    setArrasto(dx);
  };
  const soltar = () => {
    if (gesto.current?.valendo) setDeslizando(true);
    gesto.current = null;
    setArrasto(0);
  };
  const aoSoltar = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (g?.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const rapido = Math.abs(dx) > 30 && Math.abs(dx) / (e.timeStamp - g.hora) > 0.4;
    soltar();
    if (g.valendo && (rapido || Math.abs(dx) > e.currentTarget.clientWidth / 4))
      ir(dx < 0 ? 1 : -1, true);
  };
  // No computador fica no cabeçalho, junto das setas; no celular, onde ali não cabe, embaixo da foto.
  const marcarCapa = capa && varias && (
    <button
      type="button"
      aria-pressed={capa.atual === atual.id}
      onClick={() => capa.atual !== atual.id && capa.escolher(atual)}
    >
      <Check aria-hidden="true" />
      {capa.atual === atual.id ? "Capa na galeria" : "Usar como capa na galeria"}
    </button>
  );

  return (
    <dialog
      ref={ref}
      className="visor"
      aria-label={atual.nome}
      onClose={props.aoFechar}
      onKeyDown={(e) => {
        // Dentro do vídeo, as setas avançam e voltam a cena.
        if (e.target instanceof HTMLVideoElement) return;
        if (e.key === "ArrowLeft") ir(-1);
        if (e.key === "ArrowRight") ir(1);
      }}
    >
      <header>
        <span>
          {atual.nome}
          {midias.length > 1 && `, ${indice + 1} de ${midias.length}`}
        </span>
        {marcarCapa && <div className="marcar-capa">{marcarCapa}</div>}
        {midias.length > 1 && (
          <>
            <BotaoIcone icone={ChevronLeft} rotulo="Anterior" onClick={() => ir(-1)} />
            <BotaoIcone icone={ChevronRight} rotulo="Próxima" onClick={() => ir(1)} />
          </>
        )}
        {video || noCelular() ? (
          <a
            className="botao icone"
            href={`${conteudo(atual)}?baixar=1`}
            download={atual.nome}
            aria-label={video ? "Baixar vídeo" : "Baixar foto"}
            title={video ? "Baixar vídeo" : "Baixar foto"}
          >
            <Download aria-hidden="true" />
          </a>
        ) : (
          <a className="botao icone" href={conteudo(atual)} target="_blank" rel="noreferrer" aria-label="Abrir original" title="Abrir original">
            <ExternalLink aria-hidden="true" />
          </a>
        )}
        <BotaoExcluir key={atual.id} aoConfirmar={() => props.aoExcluir(atual)} />
        <BotaoIcone icone={X} rotulo="Fechar" onClick={() => ref.current?.close()} />
      </header>
      <div
        className="palco"
        style={{ touchAction: ampliada ? "auto" : "pan-y pinch-zoom" }}
        onPointerDown={aoTocar}
        onPointerMove={aoArrastar}
        onPointerUp={aoSoltar}
        onPointerCancel={soltar}
      >
        <div
          className={`faixa${deslizando ? " deslizando" : ""}`}
          style={{ transform: `translateX(calc(${-passos * 100}% + ${arrasto}px))` }}
        >
          {(varias ? [-1, 0, 1] : [0]).map((lado) => {
            const arquivo = midias[em(lado)];
            return (
              <div
                key={`${passos + lado} ${arquivo.id}`}
                className="quadro"
                style={{ left: `${(passos + lado) * 100}%` }}
              >
                <Quadro arquivo={arquivo} atual={lado === 0} />
              </div>
            );
          })}
        </div>
      </div>
      {marcarCapa && <footer className="marcar-capa">{marcarCapa}</footer>}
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
  semPdf?: boolean;
  /** Quantos o registro já tem; esses aparecem na página dele. */
  guardados?: number;
}) {
  const { arquivos } = props;
  return (
    <fieldset>
      <legend>{props.legenda ?? "Fotos, vídeos e documentos"}</legend>
      <div className="linha">
        <EscolherArquivo
          varios
          semPdf={props.semPdf}
          rotulo={arquivos.length ? "Adicionar mais" : `Anexar ${oQueCabe(props.semPdf)}`}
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
