# Deploy: Netlify (frontend) + Render (backend) + TiDB Cloud (banco)

Guia do que já está ajustado no código e o que preencher em cada painel.

## Ajustes feitos no código

- `backend/src/database/connection.ts`: `DB_SSL=true` liga TLS com `minVersion: "TLSv1.2"` e `rejectUnauthorized: true` (troque com `DB_SSL_REJECT_UNAUTHORIZED=false`). A mesma configuração é usada pelo pool, por `db:migrate`, por `db:seed` e pela espera do banco no boot.
- `DB_CREATE_DATABASE=false` evita `CREATE DATABASE` (útil se o usuário do TiDB não tiver esse privilégio). O banco deve existir antes.
- `backend/src/app.ts`: `trust proxy` = 1 em produção (ou o valor de `TRUST_PROXY`), para IP e protocolo corretos atrás do proxy do Render.
- `backend/src/middlewares/auth.middleware.ts`: cookie `fleet_token` usa `SameSite=None` + `Secure` em produção (cross-site Netlify → Render). Em desenvolvimento continua `Lax`. `COOKIE_SAMESITE=lax|strict|none` permite trocar.
- `frontend/src/services/api.ts`: `withCredentials: true` para o navegador aceitar o cookie vindo do Render.
- `frontend/src/middleware.ts`: a CSP libera as origens https/wss do backend em `connect-src` e `img-src` (uploads).
- `frontend/src/lib/asset-url.ts`: transforma `/uploads/...` em URL absoluta do backend. Sem isso a imagem apontaria para o domínio do Netlify.

## TiDB Cloud

O SQL atual é compatível: sem triggers, eventos ou procedures. `DEFAULT (UUID())` em `CHAR(36)` é suportado pelo TiDB. `CHECK` e `FOREIGN KEY` são aceitos na sintaxe.

Conexão: host do cluster, porta `4000`, usuário e senha do cluster, banco `fleet_db`, TLS ligado.

## Variáveis no Render (serviço do backend)

| Variável | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | deixe vazio (o Render injeta) — o servidor já lê `process.env.PORT` |
| `DB_HOST` | host do TiDB Cloud |
| `DB_PORT` | `4000` |
| `DB_USER` | usuário do TiDB Cloud |
| `DB_PASSWORD` | senha do TiDB Cloud |
| `DB_NAME` | `fleet_db` |
| `DB_SSL` | `true` |
| `DB_SSL_REJECT_UNAUTHORIZED` | `true` |
| `DB_CREATE_DATABASE` | `false` se o banco já existir |
| `JWT_SECRET` | string aleatória com 32+ caracteres |
| `CORS_ORIGIN` | `https://SEU-SITE.netlify.app` (separe por vírgula se houver mais de um) |
| `TRUST_PROXY` | opcional; o padrão em produção é `1` |
| `COOKIE_SAMESITE` | opcional; o padrão em produção é `none` |

Alternativa: use só `DATABASE_URL=mysql://USUARIO:SENHA@HOST:4000/fleet_db` com `DB_SSL=true`.

Render (serviço Web, Node):

- Root Directory: `backend`
- Build Command: `npm install --include=dev && npm run build`
- Start Command: `npm start`
- Health Check Path: `/health`

Não use o `backend/Dockerfile` no Render: ele roda `npm run dev` (modo desenvolvimento, migrations a cada boot).

Depois do primeiro deploy, rode as migrations no Shell do Render:

```bash
npm run db:migrate
```

## Variáveis no Netlify (site do frontend)

| Variável | Valor |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://SEU-BACKEND.onrender.com/api` |
| `NEXT_PUBLIC_SOCKET_URL` | `https://SEU-BACKEND.onrender.com` |
| `BACKEND_URL` | `https://SEU-BACKEND.onrender.com` (só para rewrites de `/api` e `/uploads`) |
| `NODE_VERSION` | `20` |

Netlify (site Next.js):

- Base directory: `frontend`
- Build command: `npm run build`
- Publish directory: `frontend/.next` (o plugin oficial do Next cuida disso)
- Instale o plugin `@netlify/plugin-nextjs` (o Netlify costuma adicionar sozinho).

As variáveis `NEXT_PUBLIC_*` entram no build: mude e refaça o deploy.

## Limitações

- Uploads no Render ficam no disco local, que é apagado a cada deploy/restart. Para persistir, use disco persistente no Render ou armazenamento externo (S3).
- Deploy Previews do Netlify usam outro domínio. Se você usar previews, adicione cada origem em `CORS_ORIGIN` ou teste no domínio principal.
- A CSP está em Report-Only. Antes de ativar o enforce, veja os avisos no DevTools.
