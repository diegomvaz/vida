import { useMutation, useQuery } from "@tanstack/react-query";
import { CloudUpload, HardDrive, KeyRound, Link2, Unlink } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";

import { api, atualizarDados } from "../api";
import { contarArquivos, tamanhoLegivel } from "../componentes/Anexos";
import { Carregando, Erro, Folha, useAviso } from "../componentes/base";
import { useDemonstracao } from "../componentes/Demonstracao";
import { useEnviar } from "../componentes/enviar";
import { Cabecalho, Fatos, Painel, Selo } from "../componentes/ui";
import { dataHora } from "../formato";
import type { Sistema } from "../tipos";

const RETORNOS: Record<string, string> = {
  conectado: "Google Drive conectado.",
  cancelado: "A conexão com o Google foi cancelada.",
  permissao: "Faltou aceitar a permissão do Drive. Conecte de novo e deixe a caixa marcada.",
  credencial:
    "O Google recusou a credencial. Confira GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no servidor.",
  api: "A Google Drive API está desativada. Ative no Google Cloud, espere uns minutos e conecte de novo.",
  conexao: "O servidor não conseguiu falar com o Google. Tente de novo em instantes.",
  erro: "O Google devolveu um erro inesperado. O motivo está no log do app no servidor.",
  "outra-conta": "Já há arquivos em outra conta do Google. Conecte a mesma conta de antes.",
};

export function Configuracoes() {
  const avisar = useAviso();
  const [params, setParams] = useSearchParams();
  const consulta = useQuery<Sistema>({
    queryKey: ["sistema"],
    // Acompanha de perto enquanto há algo na fila.
    refetchInterval: (q) =>
      q.state.data?.backup.historico.some((b) => b.situacao === "pedido") ||
      (q.state.data?.google.situacao === "conectado" && q.state.data.arquivos.no_app > 0)
        ? 5000
        : false,
  });
  const demonstracao = useDemonstracao();
  const retorno = params.get("google");
  const [problema, setProblema] = useState<string | null>(null);
  useEffect(() => {
    if (!retorno) return;
    const texto = RETORNOS[retorno] ?? RETORNOS.erro;
    // Um erro fica na tela até a próxima tentativa; o aviso some em segundos.
    if (retorno === "conectado") avisar({ texto });
    else setProblema(texto);
    setParams({}, { replace: true });
  }, [retorno, avisar, setParams]);

  if (demonstracao)
    return (
      <>
        <Cabecalho titulo="Configurações" />
        <Painel titulo="Google Drive e backup">
          <div className="recheio">
            <p>
              No app de verdade, é aqui que você conecta o seu Google Drive. Fotos e documentos vão para
              uma pasta sua, e uma cópia criptografada dos dados é feita toda madrugada.
            </p>
            <p className="apoio">Na demonstração, isso e o envio de arquivos ficam desligados.</p>
          </div>
        </Painel>
      </>
    );
  if (!consulta.data) return <Carregando consulta={consulta} />;
  return (
    <>
      <Cabecalho titulo="Configurações" />
      <div className="colunas">
        <div className="pilha">
          <GoogleDrive sistema={consulta.data} problema={problema} />
          <PainelBackup sistema={consulta.data} />
        </div>
        <Painel titulo="Onde ficam seus arquivos">
          <div className="recheio">
            <Fatos
              itens={[
                ["No Drive", contarArquivos(consulta.data.arquivos.no_drive)],
                ["Só no app", contarArquivos(consulta.data.arquivos.no_app)],
                [
                  "Apagados",
                  consulta.data.arquivos.ausentes > 0 && contarArquivos(consulta.data.arquivos.ausentes),
                ],
              ]}
            />
            <small>
              Fotos e documentos novos entram no app na hora e seguem para o Drive em segundo plano.
            </small>
          </div>
        </Painel>
      </div>
    </>
  );
}

function GoogleDrive({ sistema, problema }: { sistema: Sistema; problema: string | null }) {
  const { google } = sistema;
  const { enviar, enviando } = useEnviar();
  const [saindo, setSaindo] = useState(false);
  const conectar = useMutation({
    mutationFn: () => api<{ url: string }>("google/conectar", "POST"),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const conectado = google.situacao === "conectado";
  return (
    <Painel
      titulo="Google Drive"
      acao={
        <span style={{ paddingRight: "0.5rem" }}>
          <Selo tom={conectado ? "bom" : google.situacao === "revogado" ? "alerta" : "neutro"}>
            {{ conectado: "conectado", revogado: "autorização vencida", desconectado: "desconectado" }[google.situacao]}
          </Selo>
        </span>
      }
    >
      <div className="recheio">
        {google.email && (
          <p>
            Conta: <strong>{google.email}</strong>
          </p>
        )}
        <p className="apoio">
          O app cria uma pasta chamada “Vida” e só enxerga o que ele mesmo coloca lá. O resto do seu
          Drive continua invisível para ele.
        </p>
        {!google.configurado ? (
          <>
            <p>
              Falta a credencial do Google. No servidor, defina <code>GOOGLE_CLIENT_ID</code> e{" "}
              <code>GOOGLE_CLIENT_SECRET</code>. No Google, cadastre este endereço de retorno:
            </p>
            <code className="chave-backup">{google.endereco_de_retorno}</code>
          </>
        ) : (
          <div className="linha">
            <button
              className={conectado ? undefined : "principal"}
              disabled={conectar.isPending}
              onClick={() => conectar.mutate()}
            >
              <Link2 aria-hidden="true" />
              {google.situacao === "desconectado" ? "Conectar Google Drive" : "Conectar de novo"}
            </button>
            {google.situacao !== "desconectado" &&
              (saindo ? (
                <>
                  <button
                    className="perigo"
                    disabled={enviando}
                    onClick={() => {
                      setSaindo(false);
                      enviar({ rota: "google/desconectar", aviso: "Google Drive desconectado." });
                    }}
                  >
                    Desconectar mesmo
                  </button>
                  <button className="discreto" onClick={() => setSaindo(false)}>
                    Manter
                  </button>
                </>
              ) : (
                <button className="discreto" onClick={() => setSaindo(true)}>
                  <Unlink aria-hidden="true" />
                  Desconectar
                </button>
              ))}
          </div>
        )}
        {saindo && (
          <p className="apoio">
            Seus arquivos continuam no Drive, mas o app não consegue abri-los nem fazer backup até você
            conectar de novo.
          </p>
        )}
        <Erro>{conectar.error?.message ?? problema}</Erro>
      </div>
    </Painel>
  );
}

function PainelBackup({ sistema }: { sistema: Sistema }) {
  const { backup, google } = sistema;
  const { enviar, enviando } = useEnviar();
  const [criando, setCriando] = useState(false);
  const naFila = backup.historico.some((b) => b.situacao === "pedido");
  const nomes = { pedido: "na fila", concluido: "concluído", falhou: "falhou" };
  return (
    <Painel titulo="Backup automático">
      <div className="recheio">
        <p className="apoio">
          Todo dia, de madrugada, uma cópia criptografada dos seus dados vai para a pasta “Vida/Backups”.
          Ficam guardadas 7 cópias diárias, 4 semanais e 12 mensais.
        </p>
        {!backup.suportado && <p>Nesta instalação de testes, o backup fica desligado.</p>}
        <Fatos
          itens={[
            [
              "Chave",
              backup.chave_criada_em ? `criada em ${dataHora(backup.chave_criada_em)}` : "ainda não criada",
            ],
          ]}
        />
        <div className="linha">
          <button className={backup.chave_criada_em ? undefined : "principal"} onClick={() => setCriando(true)}>
            <KeyRound aria-hidden="true" />
            {backup.chave_criada_em ? "Trocar a chave" : "Criar chave de backup"}
          </button>
          {backup.suportado && backup.chave_criada_em && google.situacao === "conectado" && (
            <button
              className="principal"
              disabled={enviando || naFila}
              onClick={() => enviar({ rota: "backup/agora", aviso: "Backup na fila. Começa em instantes." })}
            >
              <CloudUpload aria-hidden="true" />
              {naFila ? "Fazendo backup…" : "Fazer backup agora"}
            </button>
          )}
        </div>
      </div>
      {backup.historico.length > 0 && (
        <ul className="itens" style={{ borderTop: "1px solid var(--linha)" }}>
          {backup.historico.map((b) => (
            <li key={b.id}>
              <span className="azulejo">
                <HardDrive aria-hidden="true" />
              </span>
              <span className="corpo">
                {dataHora(b.criado_em)}
                {(b.erro || b.tamanho) && <small>{b.erro || tamanhoLegivel(b.tamanho!)}</small>}
              </span>
              <Selo tom={b.situacao === "concluido" ? "bom" : b.situacao === "falhou" ? "alerta" : "neutro"}>
                {nomes[b.situacao]}
              </Selo>
            </li>
          ))}
        </ul>
      )}
      {criando && <CriarChave substituir={!!backup.chave_criada_em} aoFechar={() => setCriando(false)} />}
    </Painel>
  );
}

function CriarChave({ substituir, aoFechar }: { substituir: boolean; aoFechar: () => void }) {
  const avisar = useAviso();
  const [guardei, setGuardei] = useState(false);
  const criar = useMutation({
    mutationFn: () => api<{ chave_privada: string }>("backup/chave", "POST", { substituir }),
    onSuccess: () => atualizarDados(),
  });
  const chave = criar.data?.chave_privada;
  return (
    <Folha titulo="Chave de backup" aoFechar={aoFechar} firme={!!chave}>
      {!chave ? (
        <>
          <p>
            Só quem tem a chave consegue abrir os backups. Ela será mostrada <strong>uma única vez</strong>,
            porque o app não guarda uma cópia dela.
          </p>
          {substituir && (
            <p className="erro">
              As cópias já feitas continuam abrindo só com a chave antiga. Não jogue a antiga fora.
            </p>
          )}
          <Erro>{criar.error?.message}</Erro>
          <button className="principal" disabled={criar.isPending} onClick={() => criar.mutate()}>
            <KeyRound aria-hidden="true" />
            Criar e mostrar a chave
          </button>
        </>
      ) : (
        <>
          <p>
            Guarde esta chave <strong>fora do servidor e fora do Google Drive</strong>: em um gerenciador de
            senhas ou impressa. Sem ela, nenhum backup abre.
          </p>
          <code className="chave-backup">{chave}</code>
          <button
            onClick={() =>
              navigator.clipboard.writeText(chave).then(
                () => avisar({ texto: "Chave copiada." }),
                () => avisar({ texto: "Não foi possível copiar. Selecione o texto da chave." }),
              )
            }
          >
            Copiar chave
          </button>
          <label className="caixa">
            <input type="checkbox" checked={guardei} onChange={(e) => setGuardei(e.target.checked)} />
            Já guardei a chave em lugar seguro
          </label>
          <button className="principal" disabled={!guardei} onClick={aoFechar}>
            Concluir
          </button>
        </>
      )}
    </Folha>
  );
}
