import { api, ErroApi } from "./api";

/** O registro a que o arquivo pertence; o tipo é o nome usado pela API. */
export type Dono = {
  tipo:
    | "exame"
    | "consulta"
    | "recordacao"
    | "tarefa"
    | "pessoa"
    | "disciplina"
    | "avaliacao"
    | "topico"
    | "material"
    | "certificado";
  id: string;
};

// Acima disto o arquivo vai em partes: uma queda de conexão repete só a última.
const PARTE = 8 * 1024 * 1024;
const ESPERAS = [1, 2, 4, 8, 15, 30, 30, 30];

function formulario(campos: Record<string, string | Blob | null>) {
  const dados = new FormData();
  for (const [nome, valor] of Object.entries(campos)) if (valor !== null) dados.set(nome, valor);
  return dados;
}

/** Repete enquanto a falha parecer passageira: sem conexão ou servidor reiniciando. */
async function insistir<T>(pedir: () => Promise<T>): Promise<T> {
  for (const espera of ESPERAS) {
    try {
      return await pedir();
    } catch (erro) {
      if (!(erro instanceof ErroApi) || (erro.status > 0 && erro.status < 500)) throw erro;
      await new Promise((pronto) => setTimeout(pronto, espera * 1000));
    }
  }
  return pedir();
}

async function enviarEmPartes(
  dono: Dono,
  papel: string,
  arquivo: File,
  capa: Blob | null,
  aoAndar?: (parte: number) => void,
) {
  const { id } = await insistir(() =>
    api<{ id: string }>("envios", "POST", {
      dono_tipo: dono.tipo,
      dono_id: dono.id,
      papel,
      nome: arquivo.name,
      tamanho: arquivo.size,
    }),
  );
  try {
    let enviado = 0;
    while (enviado < arquivo.size) {
      const inicio = enviado;
      const parte = arquivo.slice(inicio, inicio + PARTE);
      const { recebido } = await insistir(() =>
        api<{ recebido: number }>(
          `envios/${id}`,
          "PUT",
          formulario({ inicio: String(inicio), parte }),
        ),
      );
      enviado = recebido;
      aoAndar?.(enviado / arquivo.size);
    }
    await insistir(() => api(`envios/${id}/concluir`, "POST", formulario({ capa })));
  } catch (erro) {
    // Libera o espaço no servidor; se nem isso der, a limpeza diária resolve.
    api(`envios/${id}`, "DELETE").catch(() => undefined);
    throw erro;
  }
}

/** Um quadro do começo do vídeo, para a miniatura. Sem ele, o vídeo vai do mesmo jeito. */
async function capaDoVideo(arquivo: File): Promise<Blob | null> {
  const endereco = URL.createObjectURL(arquivo);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  try {
    return await new Promise<Blob | null>((pronto) => {
      const desistir = () => pronto(null);
      setTimeout(desistir, 8000);
      video.onerror = desistir;
      video.onloadeddata = () => {
        video.onseeked = () => {
          const escala = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
          const quadro = document.createElement("canvas");
          quadro.width = Math.round(video.videoWidth * escala);
          quadro.height = Math.round(video.videoHeight * escala);
          const contexto = quadro.getContext("2d");
          if (!contexto || !quadro.width || !quadro.height) return desistir();
          contexto.drawImage(video, 0, 0, quadro.width, quadro.height);
          quadro.toBlob(pronto, "image/jpeg", 0.85);
        };
        // O primeiro quadro costuma sair preto.
        video.currentTime = Math.min(1, (video.duration || 0) / 2);
      };
      video.src = endereco;
      // O iPhone só carrega a imagem do vídeo depois de um pedido para tocar.
      video.play().then(() => video.pause(), () => undefined);
    });
  } finally {
    video.onerror = video.onloadeddata = video.onseeked = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(endereco);
  }
}

export async function enviarArquivo(
  dono: Dono,
  papel: string,
  arquivo: File,
  aoAndar?: (parte: number) => void,
) {
  const capa = arquivo.type.startsWith("video/") ? await capaDoVideo(arquivo) : null;
  if (arquivo.size > PARTE) return enviarEmPartes(dono, papel, arquivo, capa, aoAndar);
  await api(
    "arquivos",
    "POST",
    formulario({ dono_tipo: dono.tipo, dono_id: dono.id, papel, arquivo, capa }),
  );
}

/** Enquanto envia, avisa antes de fechar a página e não deixa a tela do celular apagar. */
async function semInterromper<T>(tarefa: () => Promise<T>): Promise<T> {
  let trava: WakeLockSentinel | undefined;
  const travar = async () => {
    if (document.visibilityState === "visible")
      trava = await navigator.wakeLock?.request("screen").catch(() => undefined);
  };
  const segurar = (e: Event) => e.preventDefault();
  addEventListener("beforeunload", segurar);
  // O navegador solta a trava quando se troca de app; ao voltar, pede de novo.
  document.addEventListener("visibilitychange", travar);
  try {
    await travar();
    return await tarefa();
  } finally {
    removeEventListener("beforeunload", segurar);
    document.removeEventListener("visibilitychange", travar);
    trava?.release().catch(() => undefined);
  }
}

/**
 * Envia um por um: um arquivo recusado não impede os outros. Devolve os erros.
 * O andamento vem pronto para mostrar: “Enviando 2 de 3, 45%…”.
 */
export async function enviarVarios(
  dono: Dono,
  papel: string,
  arquivos: File[],
  aoAndar?: (andamento: string) => void,
) {
  const erros: string[] = [];
  if (!arquivos.length) return erros;
  return semInterromper(async () => {
    for (const [i, arquivo] of arquivos.entries()) {
      const vez = arquivos.length > 1 ? `Enviando ${i + 1} de ${arquivos.length}` : "Enviando";
      aoAndar?.(`${vez}…`);
      try {
        await enviarArquivo(dono, papel, arquivo, (parte) =>
          aoAndar?.(`${vez}, ${Math.floor(parte * 100)}%…`),
        );
      } catch (erro) {
        erros.push(`${arquivo.name}: ${(erro as Error).message}`);
      }
    }
    return erros;
  });
}
