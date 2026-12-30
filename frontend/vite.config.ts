import { createReadStream, existsSync } from "node:fs";
import { cp } from "node:fs/promises";
import { join, normalize } from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const PDFJS = "node_modules/pdfjs-dist";
const PASTAS = ["cmaps", "standard_fonts", "wasm"];

/** Fontes e decodificadores que o leitor de PDF busca só quando o documento precisa. */
const arquivosDoLeitor = (): Plugin => ({
  name: "arquivos-do-leitor-de-pdf",
  configureServer(servidor) {
    servidor.middlewares.use("/pdf", (pedido, resposta, seguir) => {
      const caminho = normalize(pedido.url!.split("?")[0]).replace(/^[\\/]+/, "");
      const arquivo = join(PDFJS, caminho);
      if (!PASTAS.some((p) => caminho.startsWith(p)) || !existsSync(arquivo)) return seguir();
      if (arquivo.endsWith(".js")) resposta.setHeader("Content-Type", "text/javascript");
      createReadStream(arquivo).pipe(resposta);
    });
  },
  async writeBundle({ dir }) {
    for (const pasta of PASTAS)
      await cp(join(PDFJS, pasta), join(dir!, "pdf", pasta), {
        recursive: true,
        // O app não usa WebAssembly, só as versões em JavaScript.
        filter: (origem) => !origem.endsWith(".wasm") && !origem.includes("quickjs"),
      });
  },
});

export default defineConfig({
  plugins: [react(), arquivosDoLeitor()],
  server: { port: 5173, strictPort: true, proxy: { "/api": "http://127.0.0.1:8000" } },
});
