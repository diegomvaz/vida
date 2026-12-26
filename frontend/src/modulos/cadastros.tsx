import { lazy, Suspense } from "react";

import { BuscaEndereco, completarLugar, dadosDoEndereco } from "../componentes/BuscaEndereco";
import type { CampoDef, Dados } from "../componentes/FormRegistro";
import { MESES, semAcento, VINCULOS } from "../formato";
import type { Local } from "../tipos";

const Mapa = lazy(() => import("../componentes/Mapa"));

export const novaPessoa = () => ({ nome: "", apelido: "", vinculo: "amizade" });
const numero = (texto: string) => (texto === "" ? null : Number(texto));

export const camposPessoa: CampoDef[] = [
  { nome: "foto", rotulo: "Foto", tipo: "foto", dono: "pessoa", papel: "perfil" },
  { nome: "nome", rotulo: "Nome", obrigatorio: true, foco: true },
  { nome: "apelido", rotulo: "Apelido", maximo: 100, meia: true },
  { nome: "vinculo", rotulo: "Vínculo", tipo: "opcoes", opcoes: VINCULOS, meia: true },
  {
    nome: "aniversario",
    rotulo: "Aniversário",
    tipo: "livre",
    chaves: ["aniversario_dia", "aniversario_mes", "aniversario_ano"],
    render: (d, mudar) => (
      <fieldset>
        <legend>Aniversário (o ano é opcional)</legend>
        <div className="linha">
          <input
            type="number"
            inputMode="numeric"
            className="curto"
            aria-label="Dia"
            placeholder="Dia"
            min={1}
            max={31}
            value={d.aniversario_dia ?? ""}
            onChange={(e) => mudar({ aniversario_dia: numero(e.target.value) })}
          />
          <select
            aria-label="Mês"
            value={d.aniversario_mes ?? ""}
            onChange={(e) => mudar({ aniversario_mes: numero(e.target.value) })}
          >
            <option value="">Mês</option>
            {MESES.map((mes, i) => (
              <option key={mes} value={i + 1}>
                {mes}
              </option>
            ))}
          </select>
          <input
            type="number"
            inputMode="numeric"
            className="curto"
            aria-label="Ano"
            placeholder="Ano"
            min={1900}
            max={2200}
            value={d.aniversario_ano ?? ""}
            onChange={(e) => mudar({ aniversario_ano: numero(e.target.value) })}
          />
        </div>
      </fieldset>
    ),
  },
  { nome: "telefone", rotulo: "Telefone", maximo: 40, meia: true },
  { nome: "email", rotulo: "E-mail", meia: true },
  { nome: "como_conheci", rotulo: "Como conheci" },
  { nome: "observacoes", rotulo: "Observações (aceita Markdown)", tipo: "longo", linhas: 4 },
  { nome: "ocultar_no_painel", rotulo: "Não mostrar na tela Hoje", tipo: "caixa" },
];

export const novoLocal = () => ({ nome: "", categoria: "", bairro: "", cidade: "" });

const TIPOS_LOCAL = [
  "Bar", "Café", "Casa de show", "Cidade", "Clínica", "Hotel", "Laboratório", "Loja", "Mercado",
  "Museu", "Parque", "Praia", "Restaurante", "Teatro",
];
const serveComida = (d: Dados) =>
  !!(d.cozinha || d.cardapio) ||
  /restaurante|bar|cafe|padaria|pizzaria|lanchonete/.test(semAcento(d.categoria ?? ""));

/** Sugere o que já foi usado, para o mesmo lugar não virar dois grupos. */
const usados = (locais: Local[], campo: "categoria" | "bairro" | "cidade" | "pais") =>
  [...new Set(locais.map((l) => l[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));

export const camposLocal = (locais: Local[]): CampoDef[] => [
  {
    nome: "busca",
    rotulo: "Buscar",
    tipo: "livre",
    chaves: [],
    render: (d, mudar) => (
      <BuscaEndereco
        // Endereço já escrito, mas ainda fora do mapa: basta um toque para procurar.
        sugestao={!d.latitude && d.endereco ? [d.endereco, d.cidade].filter(Boolean).join(", ") : ""}
        aoEscolher={(e) => {
          mudar((atual) => ({
            // Nome e tipo que você já escreveu são seus; o endereço passa a ser o encontrado.
            ...dadosDoEndereco(e),
            nome: atual.nome || e.nome,
            categoria: atual.categoria || e.categoria,
          }));
          completarLugar(e).then((publicos) => publicos && mudar(publicos));
        }}
      />
    ),
  },
  { nome: "nome", rotulo: "Nome", obrigatorio: true },
  {
    nome: "categoria",
    rotulo: "Tipo (ex.: restaurante)",
    maximo: 100,
    sugestoes: [...usados(locais, "categoria"), ...TIPOS_LOCAL],
  },
  { nome: "bairro", rotulo: "Bairro", maximo: 120, meia: true, sugestoes: usados(locais, "bairro") },
  { nome: "cidade", rotulo: "Cidade", maximo: 120, meia: true, sugestoes: usados(locais, "cidade") },
  { nome: "pais", rotulo: "País", maximo: 120, sugestoes: usados(locais, "pais") },
  { nome: "endereco", rotulo: "Endereço", maximo: 300 },
  {
    nome: "ponto",
    rotulo: "No mapa",
    tipo: "livre",
    chaves: ["latitude", "longitude"],
    render: (d, mudar) => (
      <fieldset>
        <legend>No mapa: toque para marcar ou ajustar o ponto</legend>
        <Suspense fallback={<div className="mapa" />}>
          <Mapa
            pontos={
              d.latitude && d.longitude
                ? [{ id: "ponto", nome: d.nome, lat: +d.latitude, lon: +d.longitude }]
                : []
            }
            aoEscolher={(lat, lon) =>
              mudar({ latitude: lat.toFixed(6), longitude: lon.toFixed(6) })
            }
          />
        </Suspense>
        {d.latitude && (
          <div className="linha">
            <small className="num">
              {Number(d.latitude).toFixed(5)}, {Number(d.longitude).toFixed(5)}
            </small>
            <button
              type="button"
              className="discreto"
              onClick={() => mudar({ latitude: null, longitude: null })}
            >
              Tirar do mapa
            </button>
          </div>
        )}
      </fieldset>
    ),
  },
  { nome: "telefone", rotulo: "Telefone", maximo: 60 },
  { nome: "site", rotulo: "Site", tipo: "url" },
  { nome: "horario", rotulo: "Horário", maximo: 300 },
  { nome: "cozinha", rotulo: "Cozinha", mostrar: serveComida },
  { nome: "cardapio", rotulo: "Cardápio", tipo: "url", mostrar: serveComida },
  { nome: "instagram", rotulo: "Instagram", tipo: "url" },
  { nome: "observacoes", rotulo: "Observações (aceita Markdown)", tipo: "longo" },
];
