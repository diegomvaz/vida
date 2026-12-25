import "@fontsource-variable/geist";
import "./estilo.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { consultas } from "./api";
import { App } from "./App";
import { Protecao } from "./componentes/Protecao";
import { aplicarTema, lerTema } from "./tema";

aplicarTema(lerTema());

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      <BrowserRouter>
        <Protecao>
          <App />
        </Protecao>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
