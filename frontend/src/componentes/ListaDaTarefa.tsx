import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import type { ItemDaLista } from "../tipos";
import type { CampoVivo } from "./campoVivo";
import { NaoSalvou } from "./DetalhesVivos";
import { BotaoIcone, Painel } from "./ui";

/** O mesmo limite da API. */
const MAXIMO = 200;

/** Coisas para marcar dentro da tarefa. */
export function ListaDaTarefa({ campo, repete }: { campo: CampoVivo<"itens">; repete: boolean }) {
  const { valor: itens, erro } = campo;
  const [novo, setNovo] = useState("");
  const [editando, setEditando] = useState<number | null>(null);
  const trocar = (i: number, parte: Partial<ItemDaLista>) =>
    campo.mudar(itens.map((item, j) => (j === i ? { ...item, ...parte } : item)));
  const tirar = (i: number) => {
    setEditando(null);
    campo.mudar(itens.filter((_, j) => j !== i));
  };
  const feitos = itens.filter((i) => i.feito).length;

  return (
    <Painel titulo="Lista" acao={itens.length > 0 && <small className="estado">{feitos} de {itens.length}</small>}>
      {itens.length > 0 && (
        <ul className="lista-tarefa">
          {itens.map((item, i) => (
            <li key={i}>
              {editando === i ? (
                <>
                  <input
                    autoFocus
                    aria-label="Texto do item"
                    maxLength={MAXIMO}
                    defaultValue={item.texto}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") {
                        e.currentTarget.value = item.texto;
                        e.currentTarget.blur();
                      }
                    }}
                    onBlur={(e) => {
                      const texto = e.target.value.trim();
                      setEditando(null);
                      if (texto && texto !== item.texto) trocar(i, { texto });
                    }}
                  />
                  <BotaoIcone
                    icone={Trash2}
                    rotulo="Tirar da lista"
                    // Sem isto, o campo perderia o foco e o botão sumiria antes do clique.
                    onPointerDown={(e) => e.preventDefault()}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => tirar(i)}
                  />
                </>
              ) : (
                <>
                  <label className={item.feito ? "feito" : undefined}>
                    <input type="checkbox" checked={item.feito} onChange={(e) => trocar(i, { feito: e.target.checked })} />
                    <span>{item.texto}</span>
                  </label>
                  <BotaoIcone icone={Pencil} rotulo={`Mudar ${item.texto}`} onClick={() => setEditando(i)} />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {itens.length < MAXIMO && (
        <form
          className="rapida"
          onSubmit={(e) => {
            e.preventDefault();
            if (!novo.trim()) return;
            campo.mudar([...itens, { texto: novo.trim(), feito: false }]);
            setNovo("");
          }}
        >
          <Plus aria-hidden="true" />
          <input
            aria-label="Adicionar item"
            placeholder="Adicionar item"
            maxLength={MAXIMO}
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
          />
          {novo.trim() && <button className="principal">Adicionar</button>}
        </form>
      )}
      {(erro || (repete && itens.length > 0)) && (
        <div className="recheio nota-lista">
          {erro && <NaoSalvou erro={erro} tentar={campo.salvar} />}
          {repete && itens.length > 0 && <small>Ao concluir ou pular, a lista volta desmarcada para a próxima vez.</small>}
        </div>
      )}
    </Painel>
  );
}
