import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router";

import { AvisoProvedor, Carregando } from "./componentes/base";
import { Registrar } from "./componentes/Registrar";
import { Agenda } from "./telas/Agenda";
import { Busca } from "./telas/Busca";
import { DetalheTarefa } from "./telas/DetalheTarefa";
import { Entrar } from "./telas/Entrar";
import { Estudos, PaginaCurso } from "./telas/Estudos";
import { Hoje } from "./telas/Hoje";
import { ListaLocais, PaginaLocal } from "./telas/Locais";
import { Medico, PaginaConsulta, PaginaExame } from "./telas/Medico";
import { ListaPessoas, PaginaPessoa } from "./telas/Pessoas";
import { PaginaMapa, PaginaRecordacao, Recordacoes } from "./telas/Recordacoes";
import { Saude } from "./telas/Saude";
import { Tarefas } from "./telas/Tarefas";

/** No celular, ficam no menu inferior só as duas primeiras de cada lado do botão +. */
const SECUNDARIAS = [
  ["/saude", "Saúde"],
  ["/recordacoes", "Recordações"],
  ["/estudos", "Estudos"],
  ["/pessoas", "Pessoas"],
  ["/locais", "Locais"],
  ["/mapa", "Mapa"],
  ["/busca", "Busca"],
];

export function App() {
  const sessao = useQuery<{ autenticado: boolean }>({ queryKey: ["sessao"], staleTime: Infinity });
  const { pathname } = useLocation();

  if (!sessao.data)
    return (
      <main className="entrada">
        <Carregando consulta={sessao} />
      </main>
    );
  if (!sessao.data.autenticado)
    return pathname === "/entrar" ? (
      <Entrar />
    ) : (
      <Navigate to="/entrar" replace state={{ de: pathname }} />
    );
  return (
    <AvisoProvedor>
      <Interno />
    </AvisoProvedor>
  );
}

function Interno() {
  const [registrando, setRegistrando] = useState(false);
  const { state, pathname } = useLocation();
  const emMais = pathname === "/mais" || SECUNDARIAS.some(([rota]) => pathname.startsWith(rota));
  return (
    <>
      <nav className="menu" aria-label="Principal">
        <Link to="/" className="marca">
          Vida
        </Link>
        <NavLink to="/" end>
          Hoje
        </NavLink>
        <NavLink to="/tarefas">Tarefas</NavLink>
        <button className="registrar" onClick={() => setRegistrando(true)}>
          <span aria-hidden="true">+</span>
          <span className="rotulo">Registrar</span>
        </button>
        <NavLink to="/agenda">Agenda</NavLink>
        <Link to="/mais" className={emMais ? "so-estreita active" : "so-estreita"}>
          Mais
        </Link>
        {SECUNDARIAS.map(([rota, nome]) => (
          <NavLink key={rota} to={rota} className="so-larga">
            {nome}
          </NavLink>
        ))}
      </nav>
      <main className="pagina">
        <Routes>
          <Route path="/" element={<Hoje />} />
          <Route path="/tarefas" element={<Tarefas />} />
          <Route path="/tarefas/:id" element={<DetalheTarefa />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/mais" element={<Mais />} />
          <Route path="/saude" element={<Saude />} />
          <Route path="/saude/medico" element={<Medico />} />
          <Route path="/saude/consultas/:id" element={<PaginaConsulta />} />
          <Route path="/saude/exames/:id" element={<PaginaExame />} />
          <Route path="/recordacoes" element={<Recordacoes />} />
          <Route path="/recordacoes/:id" element={<PaginaRecordacao />} />
          <Route path="/mapa" element={<PaginaMapa />} />
          <Route path="/estudos" element={<Estudos />} />
          <Route path="/estudos/:id" element={<PaginaCurso />} />
          <Route path="/busca" element={<Busca />} />
          <Route path="/pessoas" element={<ListaPessoas />} />
          <Route path="/pessoas/:id" element={<PaginaPessoa />} />
          <Route path="/locais" element={<ListaLocais />} />
          <Route path="/locais/:id" element={<PaginaLocal />} />
          <Route path="/entrar" element={<Navigate to={state?.de ?? "/"} replace />} />
          <Route path="*" element={<p className="vazio">Esta página não existe.</p>} />
        </Routes>
      </main>
      {registrando && <Registrar aoFechar={() => setRegistrando(false)} />}
    </>
  );
}

const Mais = () => (
  <>
    <h1>Mais</h1>
    <ul className="simples">
      {SECUNDARIAS.map(([rota, nome]) => (
        <li key={rota}>
          <Link to={rota}>{nome}</Link>
        </li>
      ))}
    </ul>
  </>
);
