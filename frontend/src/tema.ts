export type Tema = "sistema" | "claro" | "escuro";
const CHAVE = "vida.tema";

export function lerTema(): Tema {
  try {
    const tema = localStorage.getItem(CHAVE);
    return tema === "claro" || tema === "escuro" ? tema : "sistema";
  } catch {
    return "sistema";
  }
}

export function aplicarTema(tema: Tema) {
  if (tema === "sistema") delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = tema;
  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    // Sem armazenamento, a escolha vale até recarregar.
  }
}
