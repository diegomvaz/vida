import { Download, X } from "lucide-react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import trabalhador from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { useEffect, useRef, useState } from "react";

import { plural } from "../formato";
import { BotaoIcone } from "./ui";

GlobalWorkerOptions.workerSrc = trabalhador;
// O iPhone não desenha telas maiores que isto, em pixels.
const MAIOR_TELA = 16_000_000;

/** Uma página, desenhada só quando chega perto da tela e liberada quando fica longe. */
function Pagina({ pdf, numero, proporcao }: { pdf: PDFDocumentProxy; numero: number; proporcao: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [perto, setPerto] = useState(false);
  const [formato, setFormato] = useState(proporcao);
  useEffect(() => {
    const vigia = new IntersectionObserver(([e]) => setPerto(e.isIntersecting), {
      root: ref.current!.closest(".paginas"),
      rootMargin: "100% 0px",
    });
    vigia.observe(ref.current!);
    return () => vigia.disconnect();
  }, []);
  useEffect(() => {
    if (!perto) return;
    const tela = ref.current!;
    let parar = () => {};
    let desistiu = false;
    (async () => {
      const pagina = await pdf.getPage(numero);
      if (desistiu) return;
      const base = pagina.getViewport({ scale: 1 });
      setFormato(base.width / base.height);
      // O dobro do que cabe na tela, para continuar nítida ao ampliar com os dedos.
      const cheia = (tela.clientWidth / base.width) * Math.max(2, window.devicePixelRatio) * 1.5;
      const limite = Math.sqrt(MAIOR_TELA / (base.width * base.height));
      const viewport = pagina.getViewport({ scale: Math.min(cheia, limite) });
      tela.width = viewport.width;
      tela.height = viewport.height;
      const desenho = pagina.render({ canvas: tela, viewport });
      parar = () => desenho.cancel();
      await desenho.promise;
    })().catch(() => undefined); // Cancelada ao sair da tela, ou danificada: fica em branco.
    return () => {
      desistiu = true;
      parar();
      tela.width = tela.height = 0;
    };
  }, [pdf, numero, perto]);
  return <canvas ref={ref} role="img" aria-label={`Página ${numero}`} style={{ aspectRatio: formato }} />;
}

/** O PDF dentro do app: no celular, abrir fora dele não deixa caminho de volta. */
export default function LeitorPdf(props: { nome: string; endereco: string; aoFechar: () => void }) {
  const { nome, endereco } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState<{ pdf: PDFDocumentProxy; proporcao: number } | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);
  useEffect(() => {
    let valendo = true;
    const leitura = getDocument({
      url: endereco,
      rangeChunkSize: 1024 * 1024,
      cMapUrl: "/pdf/cmaps/",
      standardFontDataUrl: "/pdf/standard_fonts/",
      // A política de segurança do app não permite WebAssembly.
      wasmUrl: "/pdf/wasm/",
      useWasm: false,
    });
    leitura.promise
      .then(async (pdf) => {
        const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (valendo) setAberto({ pdf, proporcao: width / height });
      })
      .catch(() => valendo && setFalhou(true));
    return () => {
      valendo = false;
      setAberto(null);
      setFalhou(false);
      leitura.destroy();
    };
  }, [endereco]);
  const paginas = aberto?.pdf.numPages ?? 0;
  return (
    <dialog ref={ref} className="visor leitor" aria-label={nome} onClose={props.aoFechar}>
      <header>
        <span>
          {nome}
          {paginas > 0 && <small>{plural(paginas, "página", "páginas")}</small>}
        </span>
        <a className="botao icone" href={`${endereco}?baixar=1`} download={nome} aria-label="Baixar PDF" title="Baixar PDF">
          <Download aria-hidden="true" />
        </a>
        <BotaoIcone icone={X} rotulo="Fechar" onClick={() => ref.current?.close()} />
      </header>
      <div className="paginas">
        {falhou ? (
          <p role="alert">Não foi possível mostrar este PDF aqui. Use o botão de baixar para abrir em outro app.</p>
        ) : !aberto ? (
          <p role="status">Abrindo…</p>
        ) : (
          Array.from({ length: paginas }, (_, i) => (
            <Pagina key={i} pdf={aberto.pdf} numero={i + 1} proporcao={aberto.proporcao} />
          ))
        )}
      </div>
    </dialog>
  );
}
