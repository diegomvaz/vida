import { useMutation } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { type FormEvent, useState } from "react";

import { api, consultas } from "../api";
import { Campo, Erro } from "../componentes/base";
import { Marca } from "../componentes/ui";

type Resposta = {
  etapa: "codigo" | "configurar" | "pronto";
  uri?: string;
  codigos_reserva?: string[];
};

export function Entrar() {
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [passo, setPasso] = useState<Resposta | null>(null);

  const liberar = () => consultas.invalidateQueries({ queryKey: ["sessao"] });
  const entrar = useMutation({
    mutationFn: () => api<Resposta>("entrar", "POST", { usuario, senha, codigo }),
    onSuccess: (r) => {
      setPasso(r);
      // Com códigos de reserva, a pessoa precisa vê-los antes de seguir.
      if (r.etapa === "pronto" && !r.codigos_reserva) liberar();
    },
    onError: () => setCodigo(""),
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!entrar.isPending) entrar.mutate();
  }

  if (passo?.codigos_reserva)
    return (
      <main className="entrada">
        <div>
        <div className="topo-entrada">
          <h1>Guarde estes códigos</h1>
          <p className="apoio">
            Cada um substitui o autenticador uma única vez, caso você perca o celular. Eles não serão
            mostrados de novo.
          </p>
        </div>
        <ul className="codigos">
          {passo.codigos_reserva.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <button className="principal" onClick={liberar}>
          Já guardei
        </button>
        </div>
      </main>
    );

  const pedeCodigo = passo?.etapa === "codigo" || passo?.etapa === "configurar";
  return (
    <main className="entrada">
      <div>
      <div className="topo-entrada">
        <Marca />
        <h1>{pedeCodigo ? "Confirme que é você" : "Entre no Vida"}</h1>
        <p className="apoio">
          {passo?.etapa === "configurar"
            ? "Leia o código com um aplicativo autenticador e digite os seis números que ele mostrar."
            : pedeCodigo
              ? "Abra seu aplicativo autenticador."
              : "Tarefas, saúde, recordações e estudos em um lugar só seu."}
        </p>
      </div>
      <form onSubmit={enviar}>
        {passo?.etapa === "configurar" && passo.uri && (
          <>
            <div className="qr">
              <QRCodeSVG value={passo.uri} size={184} marginSize={2} />
            </div>
            <p>
              Está no celular? <a href={passo.uri}>Abrir no autenticador</a> ou copie a chave:
            </p>
            <code className="chave">{new URL(passo.uri).searchParams.get("secret")}</code>
          </>
        )}
        {pedeCodigo ? (
          <Campo rotulo={passo?.etapa === "codigo" ? "Código do autenticador ou de reserva" : "Código de seis números"}>
            <input
              key="codigo"
              autoFocus
              required
              autoComplete="one-time-code"
              inputMode={passo?.etapa === "configurar" ? "numeric" : "text"}
              autoCapitalize="none"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
            />
          </Campo>
        ) : (
          <>
            <Campo rotulo="Usuário">
              <input
                autoFocus
                required
                autoComplete="username"
                autoCapitalize="none"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
              />
            </Campo>
            <Campo rotulo="Senha">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </Campo>
          </>
        )}
        <Erro>{entrar.error?.message}</Erro>
        <button className="principal" disabled={entrar.isPending}>
          {pedeCodigo ? "Entrar" : "Continuar"}
        </button>
        {pedeCodigo && (
          <button
            type="button"
            className="discreto"
            onClick={() => {
              entrar.reset();
              setPasso(null);
              setCodigo("");
            }}
          >
            Voltar
          </button>
        )}
      </form>
      </div>
    </main>
  );
}
