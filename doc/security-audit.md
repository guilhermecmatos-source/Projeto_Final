# Relatório de Segurança – FleetAI

## Resumo Executivo

Foi realizada uma revisão de segurança da aplicação frontend, com foco em autenticação, persistência de dados no navegador, exposição de segredos, hardening de resposta HTTP e dependências. A interface foi mantida sem alterações visuais.

## Status Geral

- Estado: parcialmente corrigido
- Prioridade: alta
- Escopo: frontend Next.js/TypeScript

## Achados principais

### 1) Persistência de token em localStorage (alto)

- Evidência: o fluxo de login e o hook de autenticação dependiam de localStorage para armazenar token e usuário.
- Impacto: aumenta a superfície de roubo por XSS e scripts maliciosos no navegador.
- Ação aplicada: criado um armazenamento centralizado em sessionStorage via [frontend/src/lib/auth-storage.ts](../frontend/src/lib/auth-storage.ts) e integrado em [frontend/src/services/api.ts](../frontend/src/services/api.ts), [frontend/src/hooks/useAuth.ts](../frontend/src/hooks/useAuth.ts), [frontend/src/app/login/page.tsx](../frontend/src/app/login/page.tsx) e [frontend/src/app/register/page.tsx](../frontend/src/app/register/page.tsx).

### 2) Exposição de credenciais/segredos em tela (médio)

- Evidência: a página de configurações continha exemplos de tokens e client secrets em texto explícito.
- Impacto: risco de vazamento em demonstrações, captura de tela e inspeção de código.
- Ação aplicada: os valores sensíveis foram substituídos por placeholders redacted em [frontend/src/app/settings/page.tsx](../frontend/src/app/settings/page.tsx).

### 3) Ausência de headers de segurança básicos (médio)

- Evidência: o Next.js não configurava headers como X-Frame-Options, X-Content-Type-Options e Referrer-Policy.
- Impacto: reduz a proteção contra clickjacking, MIME sniffing e vazamento de referrer.
- Ação aplicada: adicionados headers de segurança em [frontend/next.config.js](../frontend/next.config.js).

### 4) Ausência de Content-Security-Policy (médio)

- Evidência: o frontend não enviava CSP.
- Ação aplicada: CSP com nonce por requisição em [frontend/src/middleware.ts](../frontend/src/middleware.ts), publicada como `Content-Security-Policy-Report-Only`.
- Diretivas: `default-src 'self'`, `script-src 'self' 'nonce-…' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`.
- Origens liberadas: Google Fonts, unpkg e jsDelivr (CSS do Leaflet), tiles `*.tile.openstreetmap.org` e `server.arcgisonline.com`, Unsplash, `quickchart.io`, `api.qrserver.com` e a API/Socket.IO definidos por `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_SOCKET_URL`.
- O Next injeta os scripts e o nonce é aplicado automaticamente porque o middleware envia o CSP também na requisição.
- `report-uri` é opcional: defina `CSP_REPORT_URI` para receber relatórios. Sem essa variável, as violações aparecem apenas no console do navegador.

#### Efeito no modo de renderização

- O nonce exige HTML gerado por requisição. Por isso [frontend/src/app/layout.tsx](../frontend/src/app/layout.tsx) declara `export const dynamic = "force-dynamic"`.
- Todas as rotas passaram de estáticas (`○`) para dinâmicas (`ƒ`). O build mostra esse resultado. Sem isso, o HTML estático não recebe nonce e a CSP em modo de bloqueio derrubaria todos os scripts.

#### Antes de trocar para bloqueio

1. Trocar `Content-Security-Policy-Report-Only` por `Content-Security-Policy` no middleware.
2. Tratar os scripts inline fora do Next: as janelas de impressão (`window.open` + `document.write`) de `/bi`, `/documents` e `/partners` herdam o CSP da página e usam `<script>` inline. Elas precisam de nonce ou de `'unsafe-inline'` só para esses casos.
3. Observar os relatórios com `CSP_REPORT_URI` antes de bloquear, porque `style-src` mantém `'unsafe-inline'` e atributos `style` de React não são cobertos por nonce.
4. Validar os mapas (Leaflet, tiles OSM/ArcGIS), os gráficos (Recharts) e o Socket.IO em ambiente real.

### 5) Dependências vulneráveis (alto)

- Evidência: `npm audit` reportava 10 vulnerabilidades de runtime no frontend, incluindo axios e o próprio Next.
- Ação aplicada: Next 14.2.35 → 15.5.29, que fecha os CVEs críticos (DoS em Server Components, smuggling em rewrites e XSS em CSP com nonce). React segue em 18 para preservar Leaflet e Recharts. axios foi de 1.16.1 para 1.22.0 via `npm audit fix`.
- Pendente (exige breaking change): `vitest`, `eslint`, `@vitest/coverage-v8` no frontend e `swagger-jsdoc` no backend. Nenhum deles afeta o runtime de produção.

## Itens ainda recomendados

1. Migrar a CSP para modo de bloqueio depois de validar os relatórios.
2. Remover qualquer uso de dados sensíveis em localStorage e garantir limpeza completa em logout.
3. Introduzir rotatividade de tokens e refresh token com HttpOnly cookies, se a API/backend permitir.
4. Revisar o backend para validar permissões e impedir uso de tokens de outras sessões.
5. Atualizar `vitest`, `eslint` e `swagger-jsdoc` em uma janela dedicada.

## Evidências de validação

- `npm run typecheck`: sem erros.
- `npm run lint`: sem erros (apenas avisos já existentes).
- `npm run test:unit`: 9 arquivos, 33 testes, todos passando.
- `npm run build`: concluído sem erros, com middleware e todas as rotas dinâmicas.
- `next start` em porta local: as 50 rotas de página responderam 200; `Content-Security-Policy-Report-Only` presente e `nonce="…"` aplicado nos scripts do HTML.
- Teste de regressão de armazenamento em [frontend/src/lib/auth-storage.test.ts](../frontend/src/lib/auth-storage.test.ts).
- Não foi feita verificação em navegador: nenhuma rota foi aberta com interação, e as violações de CSP não foram observadas no console.

## Prioridade de execução

- P0: mover autenticação para cookies HttpOnly no backend (concluído no backend para uploads; fluxo principal em cookie pendente).
- P1: CSP com nonce em Report-Only e revisão de dependências (concluído).
- P2: revisar rotas administrativas e permissões no backend (RBAC aplicado em contratos, RUV e parceiros).
