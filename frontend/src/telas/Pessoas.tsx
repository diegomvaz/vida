import { Campo } from "../componentes/base";
import { ListaCadastro, PaginaCadastro } from "../componentes/Cadastro";
import { VividoCom } from "../componentes/VividoCom";
import { MESES, VINCULOS } from "../formato";
import type { Pessoa } from "../tipos";

const numero = (texto: string) => (texto === "" ? null : Number(texto));

export const ListaPessoas = () => (
  <ListaCadastro<Pessoa>
    rota="pessoas"
    titulo="Pessoas"
    novo="Nova pessoa"
    vazio="Cadastre família, amigos e quem presta serviços para você. Só o nome é obrigatório."
    resumo={(p) => [p.apelido, VINCULOS[p.vinculo]].filter(Boolean).join(", ")}
  />
);

export const PaginaPessoa = () => (
  <PaginaCadastro<Pessoa>
    rota="pessoas"
    antes={(p) => <VividoCom filtro={`pessoa=${p.id}`} titulo="Vivido juntos" />}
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
          <Campo rotulo="Apelido">
            <input
              maxLength={100}
              value={dados.apelido}
              onChange={(e) => mudar({ apelido: e.target.value })}
            />
          </Campo>
          <Campo rotulo="Vínculo">
            <select value={dados.vinculo} onChange={(e) => mudar({ vinculo: e.target.value })}>
              {Object.entries(VINCULOS).map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
            </select>
          </Campo>
        </div>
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
              value={dados.aniversario_dia ?? ""}
              onChange={(e) => mudar({ aniversario_dia: numero(e.target.value) })}
            />
            <select
              aria-label="Mês"
              value={dados.aniversario_mes ?? ""}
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
              value={dados.aniversario_ano ?? ""}
              onChange={(e) => mudar({ aniversario_ano: numero(e.target.value) })}
            />
          </div>
        </fieldset>
        <div className="dupla">
          <Campo rotulo="Telefone">
            <input
              type="tel"
              maxLength={40}
              value={dados.telefone}
              onChange={(e) => mudar({ telefone: e.target.value })}
            />
          </Campo>
          <Campo rotulo="E-mail">
            <input
              type="email"
              value={dados.email}
              onChange={(e) => mudar({ email: e.target.value })}
            />
          </Campo>
        </div>
        <Campo rotulo="Como conheci">
          <textarea
            rows={2}
            value={dados.como_conheci}
            onChange={(e) => mudar({ como_conheci: e.target.value })}
          />
        </Campo>
        <Campo rotulo="Observações">
          <textarea
            rows={5}
            value={dados.observacoes}
            onChange={(e) => mudar({ observacoes: e.target.value })}
          />
        </Campo>
        <label className="caixa">
          <input
            type="checkbox"
            checked={dados.ocultar_no_painel}
            onChange={(e) => mudar({ ocultar_no_painel: e.target.checked })}
          />
          Não mostrar na tela Hoje
        </label>
      </>
    )}
  </PaginaCadastro>
);
