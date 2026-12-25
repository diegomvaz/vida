import { lazy, Suspense } from "react";

import { Campo } from "../componentes/base";
import { ListaCadastro, PaginaCadastro } from "../componentes/Cadastro";
import { VividoCom } from "../componentes/VividoCom";
import type { Local } from "../tipos";

const Mapa = lazy(() => import("../componentes/Mapa"));

export const ListaLocais = () => (
  <ListaCadastro<Local>
    rota="locais"
    titulo="Locais"
    novo="Novo local"
    vazio="Cadastre museus, restaurantes, clínicas e cidades. Só o nome é obrigatório."
    resumo={(l) => [l.categoria, l.cidade].filter(Boolean).join(", ")}
  />
);

const TEXTOS = [
  ["categoria", "Categoria", 100],
  ["endereco", "Endereço", 300],
  ["cidade", "Cidade", 120],
  ["pais", "País", 120],
] as const;

export const PaginaLocal = () => (
  <PaginaCadastro<Local>
    rota="locais"
    antes={(l) => <VividoCom filtro={`local=${l.id}`} titulo="Visitas" ultima />}
  >
    {({ dados, mudar }) => (
      <>
        <Campo rotulo="Nome">
          <input
            required
            maxLength={200}
            value={dados.nome}
            onChange={(e) => mudar({ nome: e.target.value })}
          />
        </Campo>
        <div className="dupla">
          {TEXTOS.map(([campo, rotulo, maximo]) => (
            <Campo key={campo} rotulo={rotulo}>
              <input
                maxLength={maximo}
                value={dados[campo]}
                onChange={(e) => mudar({ [campo]: e.target.value })}
              />
            </Campo>
          ))}
          {(["latitude", "longitude"] as const).map((campo) => (
            <Campo key={campo} rotulo={campo === "latitude" ? "Latitude" : "Longitude"}>
              <input
                type="number"
                step="0.000001"
                value={dados[campo] ?? ""}
                onChange={(e) => mudar({ [campo]: e.target.value || null })}
              />
            </Campo>
          ))}
        </div>
        <Suspense fallback={<p className="vazio">Carregando o mapa…</p>}>
          <small>Toque no mapa para marcar o ponto.</small>
          <Mapa
            pontos={
              dados.latitude && dados.longitude
                ? [{ id: dados.id, nome: dados.nome, lat: +dados.latitude, lon: +dados.longitude }]
                : []
            }
            aoEscolher={(lat, lon) =>
              mudar({ latitude: lat.toFixed(6), longitude: lon.toFixed(6) })
            }
          />
        </Suspense>
        <Campo rotulo="Observações">
          <textarea
            rows={5}
            value={dados.observacoes}
            onChange={(e) => mudar({ observacoes: e.target.value })}
          />
        </Campo>
      </>
    )}
  </PaginaCadastro>
);
