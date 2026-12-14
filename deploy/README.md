# Deploy pelo Gitea

O CI continua no GitHub (`.github/workflows/ci.yml`). Este diretório guarda o workflow que roda no **espelho Gitea** e faz o deploy em produção.

## Como o deploy funciona

1. Um PR é mergeado na `main` do GitHub.
2. O espelho Gitea sincroniza a `main`.
3. O workflow espera o job `validate` do GitHub Actions ficar verde para o mesmo commit.
4. O código é atualizado em `/opt/mimelie`, com `pnpm install --frozen-lockfile` e `pnpm build`.
5. Os serviços `mimelie-api` e `mimelie-web` são reiniciados.
6. O health check confere API, site de promoções, painel e loja.
7. Se o deploy falhar depois de começar, o workflow volta ao commit anterior quando havia um deploy ativo e refaz build e health check.

Enquanto a `main` estiver no stack antigo (sem `"start": "bun"` em `apps/api/package.json`), o workflow termina sem deployar. Isso permite mergear este arquivo antes da migração.

O deploy roda no próprio servidor, por um runner self-hosted do Gitea. Não há SSH nem chave de servidor no workflow.

Quem pode mergear na `main` do GitHub pode deployar em produção. Proteja a `main` com revisão obrigatória e não dê escrita a quem não deve deployar.

## Instalação única no servidor

### 1. Espelho e runner

- Crie no Gitea um espelho (pull mirror) de `Vira-TI/Mimelie`.
- Ative Actions no repositório do espelho.
- Registre um `act_runner` com a label `mimelie`, com acesso a esse repositório.
- Use Gitea 1.26 ou mais novo. Em versões antigas o `concurrency` é ignorado e um novo push cancela o deploy em andamento.
- Rode o runner como o mesmo usuário dos serviços (`mimelie`) ou garanta que ele possa escrever em `/opt/mimelie`. O arquivo de ambiente é lido apenas pelo systemd.

O servidor precisa de: `git`, Node 22, pnpm 10, Bun 1.4, `curl`, `sudo`, MongoDB 7 e o proxy/túnel já configurado.

### 2. Diretório e usuário

```bash
sudo useradd --system --create-home --home-dir /opt/mimelie --shell /usr/sbin/nologin mimelie
sudo install -d -m 0755 -o mimelie -g mimelie /opt/mimelie
```

O primeiro deploy clona o espelho em `/opt/mimelie`. O clone é anônimo, então o espelho precisa ser público; se ele for privado, configure uma credencial de leitura no runner ou um remote autenticado em `/opt/mimelie`.

### 3. Ambiente de produção

Crie `/etc/mimelie/mimelie.env` com as variáveis da API, do painel e da loja. Use os exemplos de `apps/api/.env.example` e `apps/web/.env.example` como base e troque todos os valores de exemplo.

```bash
sudo install -d -m 0750 -o root -g mimelie /etc/mimelie
sudo install -m 0640 -o root -g mimelie /dev/null /etc/mimelie/mimelie.env
```

Edite o arquivo com o editor de sua preferência.

Variáveis que precisam estar no arquivo:

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=8788
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=mimelie
API_TOKEN=troque-por-um-token-longo
ADMIN_PASSWORD=troque-por-uma-senha-forte
SESSION_SECRET=troque-por-32-caracteres-ou-mais
PUBLIC_BASE_URL=https://mimelie.vira.ia.br
STORE_ORIGIN=https://mimelie.vira.ia.br
PANEL_ORIGIN=https://painel-mimelie.vira.ia.br
PANEL_DIST=/opt/mimelie/apps/admin/dist
PIX_KEY=troque-pela-chave-pix
PIX_MERCHANT_NAME=MIMELIE
PIX_MERCHANT_CITY=SAO PAULO
FREE_SHIPPING_ABOVE_CENTS=19900
STANDARD_SHIPPING_CENTS=1990
API_INTERNAL_URL=http://127.0.0.1:8788
```

As URLs públicas `NEXT_PUBLIC_SITE_URL` e `NEXT_PUBLIC_ADMIN_URL` são usadas no build e ficam no `env` do workflow. Se o domínio mudar, ajuste lá.

Nunca comite esse arquivo. O systemd lê o arquivo; o workflow não manipula segredos.

### 4. Serviços systemd

`/etc/systemd/system/mimelie-api.service`:

```ini
[Unit]
Description=Mimelie API (Bun + Elysia)
After=network-online.target mongod.service
Wants=network-online.target

[Service]
Type=simple
User=mimelie
Group=mimelie
WorkingDirectory=/opt/mimelie
EnvironmentFile=/etc/mimelie/mimelie.env
ExecStart=/usr/local/bin/bun apps/api/src/index.ts
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

`/etc/systemd/system/mimelie-web.service`:

```ini
[Unit]
Description=Mimelie store (Next.js)
After=network-online.target mimelie-api.service
Wants=network-online.target

[Service]
Type=simple
User=mimelie
Group=mimelie
WorkingDirectory=/opt/mimelie/apps/web
EnvironmentFile=/etc/mimelie/mimelie.env
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Ajuste os caminhos de `bun` e `node` se a instalação for diferente (`command -v bun`, `command -v node`).

```bash
sudo systemctl daemon-reload
sudo systemctl enable mimelie-api mimelie-web
```

### 5. Sudo para reiniciar

O runner não deve rodar como root. Crie `/etc/sudoers.d/mimelie-deploy`:

```sudoers
mimelie ALL=(root) NOPASSWD: /usr/bin/systemctl restart mimelie-api.service mimelie-web.service
```

Valide com `sudo visudo -c`. Se o `systemctl` estiver em outro caminho, ajuste a linha.

### 6. Rotas do proxy

O túnel/proxy do servidor precisa encaminhar:

| Host | Caminho | Destino |
| --- | --- | --- |
| `mimelie.vira.ia.br` | `/promocoes`, `/go`, `/v1` | `127.0.0.1:8788` |
| `mimelie.vira.ia.br` | restante | `127.0.0.1:3000` |
| `painel-mimelie.vira.ia.br` | tudo | `127.0.0.1:8788` |

O proxy e o túnel ficam fora deste repositório; ajuste conforme a configuração existente.

## Segredo opcional

O gate do CI usa a API pública do GitHub. Se o repositório virar privado ou a cota anônima apertar, crie no Gitea o segredo `CI_GITHUB_TOKEN` com um token de leitura do GitHub. Sem ele, o workflow funciona para repositório público.

## Rodar manualmente

Em Actions, escolha o workflow **Deploy** e use **Run workflow**. O comportamento é o mesmo do push na `main`.

## O que o workflow não faz

- Não roda `pnpm typecheck`, `pnpm test` nem o build de validação: isso é o CI do GitHub, e o deploy espera o job `validate`.
- Não aplica migração de banco: o MongoDB não tem migration nesta versão.
- Não configura túnel, proxy, MongoDB, DNS nem certificado.
- Não mergeia PR e não altera a `main`.
