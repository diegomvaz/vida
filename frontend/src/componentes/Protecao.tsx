import { Component, type ReactNode } from "react";

/** Se uma tela quebrar, mostra o erro e uma saída em vez de deixar tudo branco. */
export class Protecao extends Component<{ children: ReactNode }, { erro: Error | null }> {
  state = { erro: null as Error | null };

  static getDerivedStateFromError(erro: Error) {
    return { erro };
  }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="vazio" role="alert">
        <strong>Esta tela teve um problema</strong>
        <p>Seus dados estão salvos. Detalhe técnico: {this.state.erro.message}</p>
        <button onClick={() => window.location.reload()}>Recarregar</button>
      </div>
    );
  }
}
