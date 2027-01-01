# Vida

Aplicativo privado, de um único usuário, para tarefas, saúde, recordações e estudos.
Esta versão cobre as cinco etapas da especificação, com arquivos e backup no Google Drive.

## Arquitetura

Substitui a tabela da seção 8 da especificação. O restante dela continua valendo.

| Parte | Escolha |
| --- | --- |
| Back | Python, Django e Django REST Framework (`backend/`) |
| Front | React, TypeScript e Vite (`frontend/`) |
| Banco | PostgreSQL 17 |
| Publicação | Um contêiner só: o Django serve a API em `/api` e o React compilado |

Como front e API ficam no mesmo domínio, o login usa cookie de sessão `HttpOnly` com
proteção CSRF. Não há token guardado no navegador nem CORS.

| App Django | Responsabilidade |
| --- | --- |
| `nucleo` | Login, pessoas, locais, busca e backup |
| `tarefas` | Tarefas, execuções e cálculo de prazos (`repeticao.py`) |
| `saude` | Dias de exercício, calorias, peso e, por especialidade, consultas, exames e resultados |
| `recordacoes` | Recordações, datas aproximadas e ligações entre elas |
| `estudos` | Cursos, disciplinas, avaliações, tópicos, sessões e certificados |
| `painel` | Telas Hoje e Agenda |

Cada módulo registra na busca o que pode ser encontrado (`apps.py`), sem que o núcleo o importe.

Exames, consultas, recordações e tarefas aceitam fotos, vídeos, áudios e PDFs, que só abrem com login. Não há
limite de tamanho: arquivos grandes vão em partes de 8 MB e continuam de onde pararam se a conexão cair.
Cada pessoa pode ter uma foto de perfil; o corte é feito no navegador e só ele é enviado.

Recordações também guardam links. YouTube, Vimeo, Spotify, SoundCloud e Apple tocam dentro do app; os
outros abrem em nova aba. A miniatura e o título do YouTube são buscados pelo servidor, e o player só carrega quando você toca nele. Aí o site recebe o domínio do app e
o seu IP, como em qualquer visita, mas não o endereço da página nem o conteúdo da recordação.

As buscas públicas partem do servidor e levam só o texto digitado nelas: endereços vêm do
[Photon](https://photon.komoot.io) e do [ViaCEP](https://viacep.com.br); telefone, site e horário dos lugares,
do OpenStreetMap; filmes, séries e livros, da Wikipédia e do Wikidata, com o link da fonte.

O mapa usa imagens do OpenStreetMap. Ele recebe a região vista e o domínio do app, mas não os
nomes dos locais nem outros dados.

## Desenvolvimento

Requer Python 3.10 ou mais novo e Node 20 ou mais novo. No PowerShell:

```powershell
cd backend
py -3 -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.exemplo .env
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py createsuperuser
.venv\Scripts\python manage.py runserver
```

Em outro terminal:

```powershell
cd frontend
npm install
npm run dev
```

Abra <http://localhost:5173>. No primeiro acesso, o app pede para cadastrar um
autenticador (Google Authenticator, Aegis, 1Password etc.).

Com `DEBUG=true`, o usuário `admin` com senha `admin` entra com o código fixo `123456`, para
testes. No servidor, `DEBUG` fica desligado e esse atalho não existe.

Para ver o app cheio, `python manage.py popular` cria dados fictícios em todos os módulos, e
`python manage.py popular --limpar` remove só eles. O comando se recusa a rodar sem `DEBUG` ou `DEMO`.

Sem `DATABASE_URL`, os dados ficam em `backend/dev.sqlite3`. Para usar Postgres, rode
`docker compose up -d` e descomente a linha em `.env`.

Testes: `.venv\Scripts\python manage.py test`, dentro de `backend`.

## Uso privado com o Tailscale (recomendado)

O app só responde a aparelhos conectados à sua conta do Tailscale. Nenhuma porta é aberta, nem
na internet nem na rede de casa, e o login com segundo fator continua valendo. Funciona no
computador, enquanto ele estiver ligado, ou em um VPS com Docker.

1. Crie uma conta em <https://tailscale.com> e instale o Tailscale nos aparelhos que vão usar o app.
2. Em [DNS](https://login.tailscale.com/admin/dns), deixe **MagicDNS** ligado, clique em
   **Enable HTTPS** e copie o nome da rede, como `yak-bebop.ts.net`. O endereço do app
   (`vida.yak-bebop.ts.net`) entra em um registro público de certificados; o conteúdo, não.
3. Em [Keys](https://login.tailscale.com/admin/settings/keys), gere uma chave (*auth key*).
4. Copie `.env.exemplo` para `.env` e preencha tudo. Não troque `SENHA_BANCO` depois do primeiro uso.
5. Suba o app e crie o usuário:

   ```sh
   docker compose -f compose.privado.yaml up -d --build
   docker compose -f compose.privado.yaml exec app python manage.py createsuperuser
   ```

6. Em [Machines](https://login.tailscale.com/admin/machines), abra o menu da máquina `vida` e
   escolha **Disable key expiry**. Sem isso, ela sai da rede depois de alguns meses.
7. Abra `https://vida.SUA-REDE.ts.net`. A primeira visita pode demorar, enquanto o certificado é emitido.

Para atualizar, rode `git pull` e o `up -d --build` de novo. Configure também o Google Drive e o
backup, descritos abaixo. `down` preserva os dados, mas **`down -v` apaga o banco**.

### No Coolify, também só pelo Tailscale

1. Crie um recurso a partir do repositório, com build **Docker Compose** e o arquivo
   `/compose.privado.yaml`. **Não configure domínio** para nenhum serviço.
2. Em *Environment Variables*, defina `NOME`, `TAILNET`, `TS_AUTHKEY`, `SECRET_KEY` e `SENHA_BANCO`.
3. Se o app já rodou em outra máquina, remova a `vida` antiga em Machines antes de publicar.
   Com nome repetido, a nova vira `vida-1` e o endereço não abre.
4. Publique, rode `python manage.py createsuperuser` no terminal do serviço `app` e desative a
   expiração da máquina no painel do Tailscale.
5. Configure o Google Drive e a chave de backup, como descrito abaixo. O backup diário é automático.

## Publicação no Coolify, com domínio público

1. Crie um PostgreSQL 17 sem porta pública.
2. Crie a aplicação a partir do repositório, com build por `Dockerfile` e porta `8000`.
3. Configure o domínio com HTTPS e as variáveis:

   | Variável | Valor |
   | --- | --- |
   | `SECRET_KEY` | Texto aleatório longo |
   | `DOMINIO` | Ex.: `vida.exemplo.com`, sem `https://` |
   | `DATABASE_URL` | URL interna do Postgres |

4. Publique. As migrações rodam sozinhas a cada início.
5. No terminal do contêiner, rode `python manage.py createsuperuser`. Entre no app logo em
   seguida: o segundo fator é cadastrado no primeiro acesso.

Se perder o autenticador e os códigos de reserva: `python manage.py redefinir_2fa USUARIO`.

## Demonstração pública

Com `DEMO=true`, o app vira uma demonstração: a pessoa clica em **Entrar na demonstração**, sem senha,
e recebe uma cópia só dela de um banco com dados fictícios. O que ela mudar ninguém mais vê, e some
em cerca de 24 horas. Não há Postgres nem volume.

**Publique separado do seu app**, em outro domínio. Com `DEMO` ligado, o
app se recusa a subir se houver `DATABASE_URL`, para nunca tocar nos seus dados.

No Coolify, crie uma aplicação com build por `Dockerfile`, porta `8000`, domínio com HTTPS e as
variáveis `DEMO=true` e `DOMINIO`. Não crie banco nem `rotinas`. A `SECRET_KEY` é gerada sozinha.

Em um VPS com Docker, sem Coolify:

```sh
export DOMINIO=demo.exemplo.com
docker compose -f compose.demo.yaml up -d --build
```

O app responde em `127.0.0.1:8010`. O proxy precisa ter HTTPS e enviar `X-Forwarded-Proto` e
`X-Forwarded-For`; o Caddy já faz isso com `demo.exemplo.com { reverse_proxy 127.0.0.1:8010 }`.

Envio de arquivos, Google Drive e backup ficam desligados. As buscas de endereços e de obras
funcionam, com limite por visitante. Cabem 50 visitantes por vez: depois disso, sai a cópia parada há mais tempo.
Há limite de pedidos por visitante e por IP. No Coolify, limite também a CPU e a memória da aplicação
(1 CPU e 768 MB, por exemplo). Os dados estão em `popular.py`, com datas relativas a hoje, e as
ilustrações, em `backend/painel/cenas.py`.

Para testar no computador, no PowerShell, dentro de `backend` (o front, com `npm run dev`, é o mesmo):

```powershell
$env:DEMO = "true"
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py runserver
```

## Google Drive

Fotos, exames e documentos vão para a pasta `Vida` do seu Drive, organizados por área e ano. O
app usa a permissão `drive.file`: só enxerga o que ele mesmo criou. Cada arquivo fica no servidor
até o Google confirmar o recebimento; sem conexão, ele espera e tenta de novo. Os de mais de 8 MB
esperam no volume `envios`, fora do banco, e precisam caber no disco do servidor.

1. Em <https://console.cloud.google.com>, crie um projeto e ative a
   [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com).
2. Em [Google Auth Platform](https://console.cloud.google.com/auth/overview), configure o app:
   nome `Vida`, público **Externo**, seu e-mail nos contatos.
3. Em **Público-alvo**, clique em **Publicar app**. No modo de teste, a autorização vence em 7 dias.
4. Em **Clientes**, crie um cliente do tipo **Aplicativo da Web**, com este URI de
   redirecionamento: `https://NOME.SUA-REDE.ts.net/api/google/retorno`.
5. Defina `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no servidor e publique de novo.
6. No app, em **Configurações**, clique em **Conectar Google Drive**. O aviso de app não
   verificado é esperado: o app é seu.

Excluir um arquivo, ou o registro a que ele pertence, manda a cópia do Drive para a lixeira, onde dá
para recuperá-la por 30 dias.

Para um módulo novo aceitar arquivos, registre o modelo com `arquivos.registrar` no `apps.py` dele
e use o componente `AnexosDe` na tela.

## Preenchimento por IA

Em **Registrar**, o botão **Preencher com IA** lê um texto, prints, fotos, PDFs e links do YouTube
e do Spotify e sugere o registro pronto, para conferir, mudar e salvar. Ele só aparece com uma chave da API do Claude:

1. Crie a chave em <https://platform.claude.com>, em **API keys**, e defina um limite de gasto.
2. Defina `ANTHROPIC_API_KEY` no servidor e publique de novo.

Filmes, séries, livros e músicas são completados com a Wikipédia, o catálogo da Apple e a capa do
Spotify, como nas buscas do formulário.

O que for enviado vai para a Anthropic, que o guarda por até 30 dias. Os cadastros de pessoas e
locais não são enviados; os nomes das áreas de tarefa, dos cursos e dos sentimentos já
usados no diário, sim. O modelo pode ser trocado
com `MODELO_IA`. Na demonstração, a IA fica sempre desligada.

## Backup

O serviço `rotinas` faz uma cópia do banco por dia, depois das 3h, criptografa no formato
[age](https://age-encryption.org) e envia para `Vida/Backups`. Ficam 7 cópias diárias, 4 semanais e
12 mensais. Os arquivos que já estão no Drive não entram na cópia do banco,
nem os grandes que ainda esperam no volume `envios`.

Em **Configurações**, crie a chave de backup e guarde-a fora do servidor e do Drive. **Sem ela,
nenhuma cópia abre.**

Para restaurar, baixe a cópia do Drive, salve a chave em `chave.txt` e, em `backend`, rode:

```sh
.venv/Scripts/python manage.py abrir_backup vida-DATA.dump.age chave.txt vida.dump
```

Depois, com um banco vazio (o serviço `banco` recém-criado, por exemplo):

```sh
docker compose -f compose.privado.yaml exec -T banco pg_restore -U vida -d vida --no-owner --exit-on-error < vida.dump
```

No PowerShell, que altera arquivos binários no `<`, copie antes com `docker compose cp vida.dump
banco:/tmp/` e use `pg_restore ... /tmp/vida.dump`. Teste a restauração de tempos em tempos e apague
o `vida.dump` depois.
