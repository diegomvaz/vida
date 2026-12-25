import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useRef } from "react";

export type PontoMapa = { id: string; nome: string; lat: number; lon: number };

/** As imagens vêm do OpenStreetMap, que recebe só a região vista, nunca nomes. */
export default function Mapa(props: {
  pontos: PontoMapa[];
  aoEscolher?: (lat: number, lon: number) => void;
  aoAbrir?: (id: string) => void;
  alto?: boolean;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map>(undefined);
  const camada = useRef<L.LayerGroup>(undefined);
  const acoes = useRef(props);
  acoes.current = props;
  const chave = JSON.stringify(props.pontos);

  useEffect(() => {
    const m = L.map(caixa.current!).setView([-14.2, -51.9], 3);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
      // O OpenStreetMap recusa pedidos sem a origem.
      referrerPolicy: "strict-origin-when-cross-origin",
    }).addTo(m);
    m.on("click", (e) => {
      const { lat, lng } = e.latlng.wrap();
      acoes.current.aoEscolher?.(lat, lng);
    });
    mapa.current = m;
    camada.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
    };
  }, []);

  useEffect(() => {
    const pontos: PontoMapa[] = JSON.parse(chave);
    camada.current!.clearLayers();
    for (const p of pontos) {
      const rotulo = document.createElement("span");
      rotulo.textContent = p.nome;
      L.circleMarker([p.lat, p.lon], {
        radius: 9,
        color: "#ffffff",
        weight: 2,
        fillColor: "#a61e4d",
        fillOpacity: 1,
      })
        .bindTooltip(rotulo)
        .on("click", () => acoes.current.aoAbrir?.(p.id))
        .addTo(camada.current!);
    }
    if (pontos.length)
      mapa.current!.fitBounds(L.latLngBounds(pontos.map((p) => [p.lat, p.lon])), {
        padding: [40, 40],
        maxZoom: Math.max(14, props.aoEscolher ? mapa.current!.getZoom() : 0),
        animate: false,
      });
  }, [chave]);

  return <div ref={caixa} className={props.alto ? "mapa alto" : "mapa"} />;
}
