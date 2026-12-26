import { Camera, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { atualizarDados } from "../api";
import type { Pessoa } from "../tipos";
import { enviarArquivo, EscolherArquivo, FOTOS } from "./Anexos";
import { Folha, useAviso } from "./base";
import { Avatar } from "./ui";

/** Lado da foto guardada, em pixels: sobra para o maior tamanho em que ela aparece. */
const LADO = 480;
/** A foto é reduzida antes do ajuste, para o arraste ser leve também no celular. */
const MAXIMO = 2400;
const ZOOM_MAXIMO = 6;

const lerArquivo = (arquivo: File) =>
  new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result as string);
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(arquivo);
  });

/** O navegador já entrega a foto na posição certa, mesmo as tiradas com o celular de lado. */
async function abrirFoto(arquivo: File) {
  const imagem = new Image();
  imagem.src = await lerArquivo(arquivo);
  await imagem.decode();
  const escala = Math.min(1, MAXIMO / Math.max(imagem.naturalWidth, imagem.naturalHeight));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
  tela.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
  tela.getContext("2d")!.drawImage(imagem, 0, 0, tela.width, tela.height);
  return tela;
}

/** Centro do corte, em pixels da foto. */
type Corte = { x: number; y: number; zoom: number };
const ladoDo = (foto: HTMLCanvasElement, zoom: number) => Math.min(foto.width, foto.height) / zoom;

/** Mantém o corte dentro da foto, sem sobrar borda vazia. */
function ajustar(foto: HTMLCanvasElement, c: Corte): Corte {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(1, c.zoom));
  const meio = ladoDo(foto, zoom) / 2;
  const limitar = (v: number, total: number) => Math.min(total - meio, Math.max(meio, v));
  return { x: limitar(c.x, foto.width), y: limitar(c.y, foto.height), zoom };
}

function desenhar(tela: HTMLCanvasElement, foto: HTMLCanvasElement, c: Corte) {
  const lado = ladoDo(foto, c.zoom);
  const pincel = tela.getContext("2d")!;
  // Fotos PNG transparentes ficariam com fundo preto no JPG.
  pincel.fillStyle = "#fff";
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.imageSmoothingQuality = "high";
  pincel.drawImage(foto, c.x - lado / 2, c.y - lado / 2, lado, lado, 0, 0, tela.width, tela.height);
}

/** Escolha da área da foto. Só o que está no quadro é enviado; o resto não sai do aparelho. */
function RecortarFoto(props: {
  arquivo: File;
  aoCortar: (recorte: File) => void;
  aoFechar: () => void;
}) {
  const { arquivo } = props;
  const quadro = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const [foto, setFoto] = useState<HTMLCanvasElement | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [corte, setCorte] = useState<Corte>({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    let atual = true;
    abrirFoto(arquivo).then(
      (aberta) => {
        if (!atual) return;
        setFoto(aberta);
        setCorte(ajustar(aberta, { x: aberta.width / 2, y: aberta.height / 2, zoom: 1 }));
      },
      () => atual && setFalhou(true),
    );
    return () => {
      atual = false;
    };
  }, [arquivo]);

  useEffect(() => {
    if (foto && tela.current) desenhar(tela.current, foto, corte);
  }, [foto, corte]);

  const mudar = (nova: (c: Corte) => Corte) => foto && setCorte((c) => ajustar(foto, nova(c)));
  /** Move a foto pela fração do quadro percorrida. */
  const mover = (dx: number, dy: number) =>
    mudar((c) => {
      const lado = ladoDo(foto!, c.zoom);
      return { ...c, x: c.x - dx * lado, y: c.y - dy * lado };
    });
  const aproximar = (fator: number) => mudar((c) => ({ ...c, zoom: c.zoom * fator }));

  // O React registra a roda do mouse como passiva, e aí a janela rolaria junto.
  useEffect(() => {
    const alvo = quadro.current;
    if (!alvo || !foto) return;
    const rodar = (e: WheelEvent) => {
      e.preventDefault();
      setCorte((c) => ajustar(foto, { ...c, zoom: c.zoom * Math.exp(-e.deltaY * 0.0015) }));
    };
    alvo.addEventListener("wheel", rodar, { passive: false });
    return () => alvo.removeEventListener("wheel", rodar);
  }, [foto]);

  function arrastar(e: PointerEvent) {
    const antes = dedos.current.get(e.pointerId);
    if (!antes) return;
    const agora = { x: e.clientX, y: e.clientY };
    const largura = quadro.current!.clientWidth;
    const outro = [...dedos.current].find(([id]) => id !== e.pointerId)?.[1];
    dedos.current.set(e.pointerId, agora);
    // Com dois dedos, cada um responde por metade do movimento.
    const parte = outro ? 2 : 1;
    mover((agora.x - antes.x) / largura / parte, (agora.y - antes.y) / largura / parte);
    if (outro) {
      const distancia = (p: { x: number; y: number }) => Math.hypot(p.x - outro.x, p.y - outro.y);
      aproximar(Math.max(1, distancia(agora)) / Math.max(1, distancia(antes)));
    }
  }
  const soltar = (e: PointerEvent) => dedos.current.delete(e.pointerId);

  function teclar(e: KeyboardEvent) {
    const passo = 0.04;
    const acoes: Record<string, () => void> = {
      ArrowLeft: () => mover(passo, 0),
      ArrowRight: () => mover(-passo, 0),
      ArrowUp: () => mover(0, passo),
      ArrowDown: () => mover(0, -passo),
      "+": () => aproximar(1.1),
      "=": () => aproximar(1.1),
      "-": () => aproximar(1 / 1.1),
    };
    if (!acoes[e.key]) return;
    e.preventDefault();
    acoes[e.key]();
  }

  function concluir() {
    const saida = document.createElement("canvas");
    saida.width = saida.height = LADO;
    desenhar(saida, foto!, corte);
    saida.toBlob(
      (dados) =>
        dados ? props.aoCortar(new File([dados], "perfil.jpg", { type: "image/jpeg" })) : setFalhou(true),
      "image/jpeg",
      0.9,
    );
  }

  // Fora do formulário que o abriu, para o Enter daqui não salvar o de lá.
  return createPortal(
    <Folha titulo="Ajustar foto" aoFechar={props.aoFechar}>
      {falhou ? (
        <p className="erro" role="alert">
          Não foi possível abrir esta foto. Tente uma em JPG, PNG ou WebP.
        </p>
      ) : (
        <>
          <div
            ref={quadro}
            className="recorte"
            tabIndex={0}
            role="group"
            aria-label="Área da foto. Use as setas para mover e os sinais de mais e menos para aproximar."
            data-foco
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}
            onPointerMove={arrastar}
            onPointerUp={soltar}
            onPointerCancel={soltar}
            onKeyDown={teclar}
          >
            <canvas ref={tela} width={LADO * 1.5} height={LADO * 1.5} />
          </div>
          <label className="campo">
            <span>Aproximar</span>
            <input
              type="range"
              min={1}
              max={ZOOM_MAXIMO}
              step={0.01}
              disabled={!foto}
              value={corte.zoom}
              onChange={(e) => {
                const zoom = e.target.valueAsNumber;
                mudar((c) => ({ ...c, zoom }));
              }}
            />
          </label>
          <small>Arraste a foto até o rosto ficar dentro do círculo.</small>
        </>
      )}
      <div className="form-acoes">
        <button type="button" className="principal" disabled={!foto || falhou} onClick={concluir}>
          Usar foto
        </button>
        <button type="button" className="discreto" onClick={props.aoFechar}>
          Cancelar
        </button>
      </div>
    </Folha>,
    document.body,
  );
}

/** Foto no formulário: um id é a que já está salva; um arquivo, a que vai ao salvar. */
export function CampoFoto(props: {
  nome: string;
  valor: string | File | null;
  aoMudar: (valor: File | null) => void;
}) {
  const { valor } = props;
  const [escolhida, setEscolhida] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  useEffect(() => {
    if (!(valor instanceof File)) return setPrevia(null);
    let atual = true;
    lerArquivo(valor).then((url) => atual && setPrevia(url));
    return () => {
      atual = false;
    };
  }, [valor]);
  const imagem = valor instanceof File ? previa : valor && `/api/arquivos/${valor}/miniatura`;
  return (
    <fieldset>
      <legend>Foto</legend>
      <div className="linha">
        <Avatar nome={props.nome} imagem={imagem} grande />
        <EscolherArquivo
          soFotos
          rotulo={valor ? "Trocar foto" : "Escolher foto"}
          aoEscolher={([arquivo]) => setEscolhida(arquivo)}
        />
        {valor && (
          <button type="button" className="discreto" onClick={() => props.aoMudar(null)}>
            <X aria-hidden="true" />
            Remover foto
          </button>
        )}
      </div>
      {escolhida && (
        <RecortarFoto
          arquivo={escolhida}
          aoFechar={() => setEscolhida(null)}
          aoCortar={(recorte) => {
            props.aoMudar(recorte);
            setEscolhida(null);
          }}
        />
      )}
    </fieldset>
  );
}

/** Foto grande do perfil; tocar nela troca a foto na hora. */
export function FotoDoPerfil({ pessoa }: { pessoa: Pessoa }) {
  const avisar = useAviso();
  const [escolhida, setEscolhida] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const rotulo = pessoa.foto ? "Trocar foto" : "Adicionar foto";

  async function enviar(recorte: File) {
    setEscolhida(null);
    setEnviando(true);
    try {
      await enviarArquivo({ tipo: "pessoa", id: pessoa.id }, "perfil", recorte);
      avisar({ texto: "Foto salva." });
    } catch (erro) {
      avisar({ texto: (erro as Error).message });
    } finally {
      setEnviando(false);
      atualizarDados();
    }
  }

  return (
    <>
      <label className={`foto-perfil${enviando ? " ocupado" : ""}`} title={rotulo}>
        <Avatar nome={pessoa.nome} pessoa={pessoa.id} grande />
        <span className="foto-perfil-marca">
          <Camera aria-hidden="true" />
        </span>
        <input
          type="file"
          className="oculto"
          aria-label={rotulo}
          accept={FOTOS}
          disabled={enviando}
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            e.target.value = "";
            if (arquivo) setEscolhida(arquivo);
          }}
        />
      </label>
      {escolhida && (
        <RecortarFoto arquivo={escolhida} aoFechar={() => setEscolhida(null)} aoCortar={enviar} />
      )}
    </>
  );
}
