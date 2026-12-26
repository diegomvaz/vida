# Vida

Aplicativo privado, de um único usuário, para tarefas, saúde, recordações e estudos.
Esta versão cobre as cinco etapas da especificação, exceto o Google Drive. Por enquanto,
só os exames aceitam anexos.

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

Pedidos e laudos de exames (foto ou PDF, até 15 MB) ficam no próprio banco. Por isso entram no
backup criptografado e não dependem do disco do contêiner. Eles só abrem com login.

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
`python manage.py popular --limpar` remove só eles. O comando se recusa a rodar sem `DEBUG`.

Sem `DATABASE_URL`, os dados ficam em `backend/dev.sqlite3`. Para usar Postgres, rode
`docker compose up -d` e descomente a linha em `.env`.

Testes: `.venv\Scripts\python manage.py test`, dentro de `backend`.

## Publicação no Coolify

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

## Backup

O comando `python manage.py backup` copia o banco, criptografa com
[age](https://age-encryption.org), envia com [rclone](https://rclone.org) e mantém 7 cópias
diárias, 4 semanais e 12 mensais.

1. **No seu computador**, rode `age-keygen -o vida-chave.txt`. Guarde o arquivo em lugar
   seguro, fora do VPS. Sem ele, nenhum backup abre.
2. No Coolify, defina `BACKUP_CHAVE_PUBLICA` (a linha `age1...`) e `BACKUP_DESTINO`
   (ex.: `remoto:vida-backup`).
3. Configure o destino do rclone por variáveis. Exemplo para um serviço compatível com S3:
   `RCLONE_CONFIG_REMOTO_TYPE=s3`, `RCLONE_CONFIG_REMOTO_PROVIDER=Other`,
   `RCLONE_CONFIG_REMOTO_ENDPOINT`, `RCLONE_CONFIG_REMOTO_ACCESS_KEY_ID` e
   `RCLONE_CONFIG_REMOTO_SECRET_ACCESS_KEY`.
4. Crie uma tarefa agendada diária com `python manage.py backup`.

Para restaurar em um banco vazio, no seu computador:

```sh
age -d -i vida-chave.txt -o vida.dump vida-AAAA-MM-DD-HHMMSS.dump.age
pg_restore --no-owner --exit-on-error -d postgres://USUARIO:SENHA@SERVIDOR/BANCO vida.dump
```

Teste a restauração em outro banco de tempos em tempos, e apague o `vida.dump` depois.
