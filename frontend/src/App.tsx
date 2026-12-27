import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Ellipsis, ListChecks, LogOut, Monitor, Moon, Plus, Search, Settings, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router";

import { api, consultas } from "./api";
import { AvisoProvedor, Carregando } from "./componentes/base";
import { PaginaBusca, Paleta } from "./componentes/Busca";
import { EntrarNaDemonstracao, FaixaDemonstracao } from "./componentes/Demonstracao";
import { Protecao } from "./componentes/Protecao";
import { Registrar } from "./componentes/Registrar";
import { Azulejo, BotaoIcone, Cabecalho, Marca, moduloDaRota, Painel, Vazio } from "./componentes/ui";
import { NAVEGACAO } from "./navegacao";
import { Agenda } from "./telas/Agenda";
import { Alimentacao } from "./telas/Alimentacao";
import { Atividades } from "./telas/Atividades";
import { Configuracoes } from "./telas/Configuracoes";
import { DetalheTarefa } from "./telas/DetalheTarefa";
import { PaginaDia } from "./telas/Dia";
import { Entrar } from "./telas/Entrar";
import { Estudos, PaginaCurso } from "./telas/Estudos";
import { Hoje } from "./telas/Hoje";
import { ListaLocais, PaginaLocal } from "./telas/Locais";
import {
  Exames,
  Medico,
  PaginaConsulta,
  PaginaEspecialidade,
  PaginaExame,
  Profissionais,
  Resultados,
} from "./telas/Medico";
import { ListaPessoas, PaginaPessoa } from "./telas/Pessoas";
import { PaginaMapa, PaginaRecordacao, Recordacoes } from "./telas/Recordacoes";
import { Tarefas } from "./telas/Tarefas";
import { aplicarTema, lerTema, type Tema } from "./tema";
import type { DadosSessao } from "./tipos";

export function App() {
  const sessao = useQuery<DadosSessao>({ queryKey: ["sessao"], staleTime: Infinity });
  const { pathname } = useLocation();

  if (!sessao.data)
    return (
      <main className="entrada">
        <Carregando consulta={sessao} />
      </main>
    );
  if (!sessao.data.autenticado)
    return pathname === "/entrar" ? (
      sessao.data.demonstracao ? <EntrarNaDemonstracao /> : <Entrar />
    ) : (
      <Navigate to="/entrar" replace state={{ de: pathname }} />
    );
  return (
    <AvisoProvedor>
      <Interno usuario={sessao.data.usuario ?? ""} demonstracao={sessao.data.demonstracao} />
    </AvisoProvedor>
  );
}

async function sair() {
  await api("sair", "POST");
  consultas.clear();
  window.location.assign("/entrar");
}

const PROXIMO: Record<Tema, Tema> = { sistema: "claro", claro: "escuro", escuro: "sistema" };
const ICONE_TEMA = { sistema: Monitor, claro: Sun, escuro: Moon };

function BotaoTema({ comTexto }: { comTexto?: boolean }) {
  const [tema, setTema] = useState(lerTema);
  const Icone = ICONE_TEMA[tema];
  const mudar = () => {
    aplicarTema(PROXIMO[tema]);
    setTema(PROXIMO[tema]);
  };
  return comTexto ? (
    <button onClick={mudar}>
      <Icone aria-hidden="true" />
      Tema: {tema}
    </button>
  ) : (
    <BotaoIcone icone={Icone} rotulo={`Tema: ${tema}. Trocar para ${PROXIMO[tema]}`} onClick={mudar} />
  );
}

function Interno({ usuario, demonstracao }: { usuario: string; demonstracao: boolean }) {
  const [registrando, setRegistrando] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const { state, pathname } = useLocation();

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Um painel aberto pode ter dados não salvos; a busca espera ele fechar.
        if (!document.querySelector("dialog[open]")) setBuscando(true);
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);
  useEffect(() => {
    // Com chaves: scrollTo devolve uma Promise no Chrome, e um efeito não pode devolver nada.
    window.scrollTo(0, 0);
  }, [pathname]);

  const noMenuInferior = ["/", "/agenda"].includes(pathname) || /^\/(tarefas|dia)/.test(pathname);
  return (
    <>
      <aside className="lateral">
        <Link to="/" className="marca">
          <Marca />
          Vida
        </Link>
        <button className="principal" onClick={() => setRegistrando(true)}>
          <Plus aria-hidden="true" />
          Registrar
        </button>
        <button className="busca-atalho" onClick={() => setBuscando(true)}>
          <Search aria-hidden="true" />
          Buscar
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="navegacao" aria-label="Principal">
          {NAVEGACAO.map((grupo, i) => (
            <div key={i}>
              {grupo.titulo && <h3>{grupo.titulo}</h3>}
              {grupo.itens
                .filter((item) => !item.soCelular)
                .map(({ rota, nome, icone: Icone }) => (
                  <NavLink
                    key={rota}
                    to={rota}
                    end={rota === "/"}
                    className={({ isActive }) =>
                      `mod-${moduloDaRota(rota)}${isActive || (rota === "/agenda" && pathname.startsWith("/dia/")) ? " active" : ""}`
                    }
                  >
                    <Icone aria-hidden="true" />
                    {nome}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="conta">
          <span>{usuario}</span>
          <Link className="botao icone" to="/configuracoes" aria-label="Configurações" title="Configurações">
            <Settings aria-hidden="true" />
          </Link>
          <BotaoTema />
          <BotaoIcone icone={LogOut} rotulo="Sair" onClick={sair} />
        </div>
      </aside>

      <div className="conteudo">
        {demonstracao && <FaixaDemonstracao />}
        <main className="pagina">
          <Protecao key={pathname}>
          <Routes>
            <Route path="/" element={<Hoje />} />
            <Route path="/tarefas" element={<Tarefas />} />
            <Route path="/tarefas/:id" element={<DetalheTarefa />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/dia/:data" element={<PaginaDia />} />
            <Route path="/mais" element={<Mais />} />
            <Route path="/saude" element={<Navigate to="/saude/atividades" replace />} />
            <Route path="/saude/atividades" element={<Atividades />} />
            <Route path="/saude/alimentacao" element={<Alimentacao />} />
            <Route path="/saude/medico" element={<Medico />} />
            <Route path="/saude/especialidades/:chave" element={<PaginaEspecialidade />} />
            <Route path="/saude/profissionais" element={<Profissionais />} />
            <Route path="/saude/consultas/:id" element={<PaginaConsulta />} />
            <Route path="/saude/exames" element={<Exames />} />
            <Route path="/saude/resultados" element={<Resultados />} />
            <Route path="/saude/exames/:id" element={<PaginaExame />} />
            <Route path="/recordacoes" element={<Recordacoes />} />
            <Route path="/recordacoes/:id" element={<PaginaRecordacao />} />
            <Route path="/mapa" element={<PaginaMapa />} />
            <Route path="/estudos" element={<Estudos />} />
            <Route path="/estudos/:id" element={<PaginaCurso />} />
            <Route path="/configuracoes" element={<Configuracoes />} />
            <Route path="/busca" element={<PaginaBusca />} />
            <Route path="/pessoas" element={<ListaPessoas />} />
            <Route path="/pessoas/:id" element={<PaginaPessoa />} />
            <Route path="/locais" element={<ListaLocais />} />
            <Route path="/locais/:id" element={<PaginaLocal />} />
            <Route path="/entrar" element={<Navigate to={state?.de ?? "/"} replace />} />
            <Route
              path="*"
              element={
                <Vazio icone={Search} titulo="Esta página não existe">
                  <Link to="/">Voltar para Hoje</Link>
                </Vazio>
              }
            />
          </Routes>
          </Protecao>
        </main>
      </div>

      <nav className="inferior" aria-label="Atalhos">
        <NavLink to="/" end>
          <Sun aria-hidden="true" />
          Hoje
        </NavLink>
        <NavLink to="/tarefas">
          <ListChecks aria-hidden="true" />
          Tarefas
        </NavLink>
        <button className="principal" aria-label="Registrar" onClick={() => setRegistrando(true)}>
          <Plus aria-hidden="true" />
        </button>
        <NavLink to="/agenda" className={pathname.startsWith("/dia/") ? "active" : undefined}>
          <CalendarDays aria-hidden="true" />
          Agenda
        </NavLink>
        <Link to="/mais" className={noMenuInferior ? undefined : "active"}>
          <Ellipsis aria-hidden="true" />
          Mais
        </Link>
      </nav>
      {registrando && <Registrar aoFechar={() => setRegistrando(false)} />}
      {buscando && <Paleta aoFechar={() => setBuscando(false)} />}
    </>
  );
}

/** No celular, reúne o que não cabe no menu inferior. */
const Mais = () => (
  <>
    <Cabecalho titulo="Mais" />
    <Painel>
      <ul className="itens">
        {NAVEGACAO.flatMap((g) => g.itens)
          .filter((i) => !["/", "/tarefas", "/agenda"].includes(i.rota))
          .map((i) => (
            <li key={i.rota}>
              <Azulejo modulo={moduloDaRota(i.rota)} icone={i.icone} />
              <Link to={i.rota} className="corpo">
                {i.nome}
              </Link>
            </li>
          ))}
      </ul>
    </Painel>
    <div className="linha">
      <Link className="botao" to="/configuracoes">
        <Settings aria-hidden="true" />
        Configurações
      </Link>
      <BotaoTema comTexto />
      <button onClick={sair}>
        <LogOut aria-hidden="true" />
        Sair
      </button>
    </div>
  </>
);
