# FleetAI — Gestão Inteligente de Frotas

Plataforma de gestão de frotas com interface operacional FleetAI. Este repositório contém a aplicação frontend; o backend/API descrito na arquitetura original não está incluído.

## Equipe

- **Guilherme Matos** — [GitHub](https://github.com/guilhermecmatos-source)
- **Jeovana** — [GitHub](https://github.com/Jeovanalopesvalente)
- **Wanderson** — [GitHub](https://github.com/rodrigues123321)
- **Marco Túlio** — [GitHub](https://github.com/MarcoTuliops22)

## Stack e estrutura

| Área | Localização | Tecnologia |
|---|---|---|
| Frontend | `frontend/` | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS |
| Testes unitários/componentes | `frontend/src/` | Vitest, Testing Library |
| Testes E2E | `frontend/e2e/` | Playwright |
| Documentação | `specs.md`, `doc/` | Especificações, componentes e testes |

O `docker-compose.yml` do projeto espera dependências e código de backend externos em `../Backend`; esse diretório não está neste repositório e o Compose não funciona como uma instalação isolada deste clone.

## Pré-requisitos

- Node.js 22 ou superior e npm.
- API compatível hospedada separadamente para login, dados operacionais, uploads e integrações.

## Desenvolvimento local

```bash
cd frontend
npm ci
npm run dev
```

O frontend abre em `http://localhost:3000`. Para encaminhar requisições a uma API local, crie `frontend/.env.local`:

```dotenv
NEXT_PUBLIC_API_URL=/api
BACKEND_URL=http://127.0.0.1:3001
```

O rewrite do Next.js encaminha `/api/*` e `/uploads/*` a `BACKEND_URL`. Sem uma API compatível e acessível, a interface carrega, mas login e operações que dependem de dados não funcionam.

Para notificações em tempo real, configure opcionalmente `NEXT_PUBLIC_SOCKET_URL` com a origem da API Socket.IO. No desenvolvimento local, o frontend usa a porta `3001` do mesmo host por padrão. O servidor precisa aceitar conexões da origem do frontend.

## Deploy na Netlify

O [`netlify.toml`](netlify.toml) configura `frontend/` como diretório-base, executa `npm run build`, publica `.next`, seleciona Node.js 20, ativa o plugin oficial Next.js da Netlify e aplica cabeçalhos de segurança. Conecte o repositório à Netlify para iniciar os deploys; as configurações de build estão declaradas no arquivo.

Configure as variáveis em **Site configuration → Environment variables**:

| Variável | Visibilidade | Uso |
|---|---|---|
| `BACKEND_URL` | Apenas servidor | Origem HTTPS da API externa; destino dos rewrites `/api/*` e `/uploads/*` |
| `NEXT_PUBLIC_API_URL` | Pública | Base de API usada pelo navegador; em geral `/api` |
| `NEXT_PUBLIC_SOCKET_URL` | Pública, opcional | Origem HTTPS da API Socket.IO, se usada |

`NEXT_PUBLIC_*` é incorporado ao JavaScript do navegador. Nunca coloque tokens, senhas, chaves privadas ou outros segredos nessas variáveis. Depois de alterar variáveis usadas no build, execute um novo deploy.

**O deploy do frontend não publica o backend.** Para login, persistência de dados, uploads e notificações funcionarem, publique uma API compatível separadamente, configure `BACKEND_URL` com HTTPS e permita na API as origens do site Netlify. Se Socket.IO for utilizado, configure também `NEXT_PUBLIC_SOCKET_URL` com HTTPS. Não há domínio de produção nem API incluídos neste repositório, portanto não foram presumidos.

Este é um portal operacional, não um site público de conteúdo: o frontend envia `noindex`, `robots.txt` desabilita indexação e `sitemap.xml` não lista rotas privadas. Se páginas públicas forem adicionadas futuramente, ajuste essas regras e inclua somente URLs públicas no sitemap. Confira os limites atuais da sua conta Netlify antes de publicar; disponibilidade e limites do plano gratuito podem mudar.

## Scripts do frontend

Execute em `frontend/`:

```bash
npm run dev          # servidor de desenvolvimento
npm run lint         # ESLint / regras Next.js
npm run typecheck    # TypeScript sem emissão
npm run test:unit    # testes unitários e de componentes
npm run build        # build de produção Next.js
npm run start        # servidor local de produção
npm run test:e2e     # Playwright; requer frontend e API disponíveis
npm audit            # auditoria das dependências npm
```

O workflow [CI](.github/workflows/ci.yml) valida lint, TypeScript, testes unitários e build do frontend. Os E2E dependem de um backend configurado e não são executados na CI.

## Funcionalidades documentadas

- Dashboard operacional com KPIs, mapa e alertas.
- Gestão de veículos, motoristas, usuários e permissões.
- Viagens, logística, manutenção, abastecimento e inspeção.
- Módulos de IA, inteligência e relatórios.
- Interface responsiva, temas de acessibilidade e estados de carregamento/erro/vazio.

As telas e fluxos que dependem de dados, autenticação ou serviços externos exigem o backend/API correspondente.

## Documentação

- [`specs.md`](specs.md): especificação frontend.
- [`doc/03-specs.md`](doc/03-specs.md): resumo de requisitos e critérios.
- [`doc/testing.md`](doc/testing.md): plano e cobertura de testes.
- [`doc/components.md`](doc/components.md): componentes reutilizáveis.
- [`doc/security-audit.md`](doc/security-audit.md): revisão de segurança previamente registrada.

## Licença

Distribuído sob a licença [MIT](LICENSE).
