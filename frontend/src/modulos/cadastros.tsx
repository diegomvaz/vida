import { lazy, Suspense } from "react";

import type { CampoDef } from "../componentes/FormRegistro";
import { MESES, VINCULOS } from "../formato";

const Mapa = lazy(() => import("../componentes/Mapa"));

export const novaPessoa = () => ({ nome: "", apelido: "", vinculo: "amizade" });
const numero = (texto: string) => (texto === "" ? null : Number(texto));

export const camposPessoa: CampoDef[] = [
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

export const novoLocal = () => ({ nome: "", categoria: "", cidade: "" });
export const camposLocal: CampoDef[] = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, foco: true },
  {
    nome: "categoria",
    rotulo: "Categoria",
    maximo: 100,
    sugestoes: ["Museu", "Casa de show", "Restaurante", "Clínica", "Parque", "Cidade"],
  },
  { nome: "cidade", rotulo: "Cidade", maximo: 120, meia: true },
  { nome: "pais", rotulo: "País", maximo: 120, meia: true },
  { nome: "endereco", rotulo: "Endereço", maximo: 300 },
  {
    nome: "ponto",
    rotulo: "No mapa",
    tipo: "livre",
    chaves: ["latitude", "longitude"],
    render: (d, mudar) => (
      <fieldset>
        <legend>No mapa: toque para marcar o ponto</legend>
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
  { nome: "observacoes", rotulo: "Observações (aceita Markdown)", tipo: "longo" },
];
