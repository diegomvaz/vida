import { BuscaEndereco, completarLugar, dadosDoEndereco } from "../componentes/BuscaEndereco";
import { BuscaMusica } from "../componentes/BuscaMusica";
import { BuscaObra, type TipoObra } from "../componentes/BuscaObra";
import type { CampoDef, Dados, Referencia } from "../componentes/FormRegistro";
import { Campo } from "../componentes/base";
import { DetalhesRecordacao } from "../componentes/DetalhesRecordacao";
import { CampoLinks } from "../componentes/Links";
import { EscolherEmojis } from "../componentes/Reacoes";
import { Selecao } from "../componentes/Selecao";
import { dataAproximada, isoEm, MESES } from "../formato";
import type { Precisao, Recordacao } from "../tipos";
import { completarLink } from "./embeds";
import {
  anexosDo,
  buscaLugar,
  CLASSIFICACOES,
  detalhesDoTipo,
  iconeDoTipo,
  nomeTipo,
  semLugar,
  soMidia,
  ehDiario,
  ehSimples,
  temBusca,
  TIPOS,
} from "./recordacoes-tipos";

export const novaRecordacao = (parte_de: string | null = null) => ({
  titulo: "",
  tipo: "passeio",
  inicio: isoEm(0),
  inicio_precisao: "dia",
  fim: null,
  fim_precisao: "dia",
  locais: [],
  pessoas: [],
  relato: "",
  classificacao: "",
  resumo: "",
  fonte: "",
  capa_url: "",
  detalhes: {},
  links: [],
  emojis: [],
  parte_de,
  ocultar_no_painel: false,
});

/** “2019”, “3 de maio de 2025 até 17 de maio” ou, para onde se mora, “2019 até hoje”. */
export function periodoDe(r: Recordacao) {
  const inicio = dataAproximada(r.inicio, r.inicio_precisao);
  if (r.fim) return `${inicio} até ${dataAproximada(r.fim, r.fim_precisao)}`;
  return r.tipo === "moradia" ? `${inicio} até hoje` : inicio;
}

/** Mantém só os detalhes preenchidos que pertencem ao tipo escolhido. */
export function prepararRecordacao(dados: Dados): Dados {
  const permitidos = detalhesDoTipo(dados.tipo);
  return {
    ...dados,
    ...(ehSimples(dados.tipo) && {
      titulo:
        dados.titulo.trim() || `${nomeTipo(dados.tipo)} de ${dataAproximada(dados.inicio, dados.inicio_precisao)}`,
      classificacao: "",
      fim: null,
    }),
    // O resumo é da obra; ao trocar para outro tipo, ele não faz mais sentido.
    ...(!temBusca(dados.tipo) && { resumo: "", fonte: "", capa_url: "" }),
    links: [...new Set(((dados.links ?? []) as string[]).map(completarLink))].filter(Boolean),
    detalhes: Object.fromEntries(
      Object.entries(dados.detalhes ?? {})
        .filter(([k, v]) => k in permitidos && (v as string | string[]).length > 0)
        .map(([k, v]) => [k, k === "valor" ? Number(v).toFixed(2) : v]),
    ),
  };
}

const ARQUIVOS = {
  nome: "novos_arquivos",
  rotulo: "Arquivos",
  tipo: "arquivos",
  dono: "recordacao",
  papel: "arquivo",
  legenda: (d: Dados) => anexosDo(d.tipo),
} satisfies CampoDef;

export const camposRecordacao = (id?: string): CampoDef[] => [
  {
    nome: "tipo",
    rotulo: "Grupo",
    tipo: "livre",
    render: (d, mudar) => {
      const Icone = iconeDoTipo(d.tipo);
      // Tipos criados à mão em versões antigas também entram na lista.
      const tipos = [...(d.tipo in TIPOS ? [] : [d.tipo]), ...Object.keys(TIPOS)].sort((a, b) =>
        nomeTipo(a).localeCompare(nomeTipo(b), "pt-BR"),
      );
      return (
        <Selecao
          rotulo="Grupo"
          opcoes={tipos.map((tipo) => {
            const Figura = iconeDoTipo(tipo);
            return { id: tipo, nome: nomeTipo(tipo), figura: <Figura aria-hidden="true" /> };
          })}
          escolhidas={[d.tipo]}
          resumo={
            <>
              <Icone aria-hidden="true" />
              <span>{nomeTipo(d.tipo)}</span>
            </>
          }
          aoEscolher={(tipo) => mudar({ tipo })}
        />
      );
    },
  },
  { ...ARQUIVOS, semPdf: true, mostrar: (d) => soMidia(d.tipo) },
  {
    nome: "obra",
    rotulo: "Buscar",
    tipo: "livre",
    chaves: ["fonte", "capa_url"],
    mostrar: (d) => temBusca(d.tipo),
    render: (d, mudar) => (
      <>
        {d.tipo === "musica" ? (
          <BuscaMusica mudar={mudar} />
        ) : (
          <BuscaObra tipo={d.tipo as TipoObra} mudar={mudar} />
        )}
        {d.capa_url && (
          <div className="linha capa-achada">
            <img src={`/api/obras/imagem?url=${encodeURIComponent(d.capa_url)}`} alt="Capa encontrada" />
            <span>Esta capa entra ao salvar.</span>
            <button type="button" onClick={() => mudar({ capa_url: "" })}>
              Não usar
            </button>
          </div>
        )}
      </>
    ),
  },
  {
    nome: "titulo",
    rotulo: "Título",
    tipo: "livre",
    render: (d, mudar) => (
      <Campo rotulo={TIPOS[d.tipo]?.pergunta ?? "O que você viveu?"}>
        <input
          required={!ehSimples(d.tipo)}
          maxLength={200}
          value={d.titulo}
          onChange={(e) => mudar({ titulo: e.target.value })}
        />
      </Campo>
    ),
  },
  {
    nome: "inicio",
    rotulo: "Quando",
    tipo: "livre",
    chaves: ["inicio", "inicio_precisao"],
    render: (d, mudar) => <DataAproximada rotulo="Quando" nome="inicio" dados={d} mudar={mudar} />,
  },
  {
    nome: "fim",
    rotulo: "Até quando",
    tipo: "livre",
    chaves: ["fim", "fim_precisao"],
    mostrar: (d) => !ehSimples(d.tipo),
    render: (d, mudar) => (
      <DataAproximada
        rotulo={d.tipo === "moradia" ? "Até quando (em branco, ainda moro)" : "Até quando (opcional)"}
        nome="fim"
        dados={d}
        mudar={mudar}
        opcional
      />
    ),
  },
  // No diário, o que se escreve e o que se sente vêm antes de tudo.
  { nome: "relato", rotulo: "O que aconteceu? (aceita Markdown)", tipo: "longo", linhas: 8, mostrar: (d) => ehDiario(d.tipo) },
  {
    nome: "detalhes",
    rotulo: "Detalhes",
    tipo: "livre",
    mostrar: (d) => ehDiario(d.tipo),
    render: (d, mudar) => <DetalhesRecordacao dados={d} mudar={mudar} />,
  },
  { nome: "pessoas", rotulo: "Com quem", tipo: "refs", rota: "pessoas", criar: true },
  {
    nome: "lugar",
    rotulo: "Buscar lugar",
    tipo: "livre",
    chaves: [],
    mostrar: (d) => buscaLugar(d.tipo),
    render: (_, mudar) => (
      <BuscaEndereco
        rotulo="Buscar o lugar no mapa (opcional)"
        confirmacao={(e) => `“${e.nome || e.endereco || e.cidade}” entrou em Onde.`}
        aoEscolher={(e) => {
          const novo = e.nome || e.endereco || e.cidade;
          const juntar = (extras: Dados | null) =>
            mudar((d) => ({
              // O lugar encontrado vira um Local completo quando a recordação for salva.
              locais: [
                ...d.locais.filter((l: Referencia) => typeof l !== "object" || l.novo !== novo),
                { novo, dados: { ...dadosDoEndereco(e), categoria: e.categoria, ...extras } },
              ],
            }));
          juntar(null);
          mudar((d) => (d.tipo === "restaurante" && !d.titulo ? { titulo: novo } : {}));
          completarLugar(e).then((extras) => extras && juntar(extras));
        }}
      />
    ),
  },
  { nome: "locais", rotulo: "Onde", tipo: "refs", rota: "locais", criar: true, mostrar: (d) => !semLugar(d.tipo) || d.locais?.length > 0 },
  {
    nome: "emojis",
    rotulo: "Reação",
    tipo: "livre",
    render: (d, mudar) => (
      <fieldset>
        <legend>Reação (opcional)</legend>
        <EscolherEmojis valor={d.emojis ?? []} aoMudar={(emojis) => mudar({ emojis })} />
      </fieldset>
    ),
  },
  {
    nome: "classificacao",
    rotulo: "Classificação",
    tipo: "livre",
    mostrar: (d) => !ehSimples(d.tipo),
    render: (d, mudar) => (
      <fieldset>
        <legend>Classificação (opcional)</legend>
        <div className="linha">
          {["ruim", "medio", "bom"].map((valor) => (
            <button
              key={valor}
              type="button"
              className="opcao"
              aria-pressed={d.classificacao === valor}
              // Tocar de novo na escolhida deixa sem classificação.
              onClick={() => mudar({ classificacao: d.classificacao === valor ? "" : valor })}
            >
              {CLASSIFICACOES[valor].nome}
            </button>
          ))}
        </div>
      </fieldset>
    ),
  },
  { nome: "relato", rotulo: "Como foi (aceita Markdown)", tipo: "longo", linhas: 4, mostrar: (d) => !ehSimples(d.tipo) },
  { nome: "relato", rotulo: "Descrição (opcional)", tipo: "longo", linhas: 2, mostrar: (d) => soMidia(d.tipo) },
  { ...ARQUIVOS, mostrar: (d) => !soMidia(d.tipo) },
  {
    nome: "links",
    rotulo: "Links",
    tipo: "livre",
    render: (d, mudar) => <CampoLinks links={d.links ?? []} aoMudar={(links) => mudar({ links })} />,
  },
  {
    nome: "detalhes",
    rotulo: "Detalhes",
    tipo: "livre",
    mostrar: (d) => !ehDiario(d.tipo) && Object.keys(detalhesDoTipo(d.tipo)).length > 0,
    render: (d, mudar) => <DetalhesRecordacao dados={d} mudar={mudar} />,
  },
  {
    nome: "resumo",
    rotulo: "Sobre a obra (da Wikipédia)",
    tipo: "longo",
    mostrar: (d) => temBusca(d.tipo) && !!d.resumo,
  },
  { nome: "parte_de", rotulo: "Faz parte de", tipo: "ref", rota: "recordacoes", busca: true, exceto: id },
  { nome: "ocultar_no_painel", rotulo: "Não mostrar na tela Hoje", tipo: "caixa" },
];

function DataAproximada(props: {
  rotulo: string;
  nome: "inicio" | "fim";
  dados: Dados;
  mudar: (parte: Dados) => void;
  opcional?: boolean;
}) {
  const { nome, dados, mudar } = props;
  const precisao: Precisao = dados[`${nome}_precisao`] ?? "dia";
  const [ano = "", mes = "01"] = (dados[nome] ?? "").split("-");
  const definir = (a: string, m: string) =>
    mudar({ [nome]: a ? `${a.padStart(4, "0")}-${m}-01` : null });
  return (
    <fieldset>
      <legend>
        {props.rotulo}
        {props.opcional && dados[nome] && (
          <button
            type="button"
            className="limpar"
            aria-label="Limpar data"
            onClick={() => mudar({ [nome]: null })}
          >
            Limpar
          </button>
        )}
      </legend>
      <div className="linha">
        <select
          aria-label={`${props.rotulo}: precisão`}
          value={precisao}
          onChange={(e) => mudar({ [`${nome}_precisao`]: e.target.value })}
        >
          <option value="dia">Dia exato</option>
          <option value="mes">Só o mês</option>
          <option value="ano">Só o ano</option>
        </select>
        {precisao === "dia" ? (
          <input
            type="date"
            aria-label={props.rotulo}
            required={!props.opcional}
            value={dados[nome] ?? ""}
            onChange={(e) => mudar({ [nome]: e.target.value || null })}
          />
        ) : (
          <>
            {precisao === "mes" && (
              <select
                aria-label={`${props.rotulo}: mês`}
                value={mes}
                onChange={(e) => definir(ano, e.target.value)}
              >
                {MESES.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, "0")}>
                    {m}
                  </option>
                ))}
              </select>
            )}
            <input
              type="number"
              className="curto"
              aria-label={`${props.rotulo}: ano`}
              placeholder="Ano"
              required={!props.opcional}
              min={1900}
              max={2200}
              value={ano ? Number(ano) : ""}
              onChange={(e) => definir(e.target.value.slice(0, 4), mes)}
            />
          </>
        )}
      </div>
    </fieldset>
  );
}
