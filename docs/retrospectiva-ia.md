# Retrospectiva sobre o Uso de IA — Valimenta

> As proporções da pergunta 5 são **estimativas**, não medições.

## 1. Ferramentas, planos e limites

**Ferramentas e planos:** Antigravity (com os modelos Gemini e Claude) e OpenCode, todos no **plano gratuito**. A hospedagem também usou só planos gratuitos: Neon (PostgreSQL), Render (Web Service) e Vercel (frontend).

**Limites que atrapalharam:**
- **Cota e contexto das ferramentas:** não foram um problema relevante. Mesmo assim, como cada sessão começa sem memória, o `AGENTS.md` serviu como referência fixa das regras (camadas, RN15/RN20, DoD) em cada tarefa.
- **Hospedagem gratuita:** o Render Free hiberna e a primeira requisição leva cerca de 1 minuto (aviso no `README.md`). Isso dificulta diagnosticar falhas de deploy.

## 2. Critérios de qualidade: sozinha × sob pedido explícito

| Seguiu sozinha | Só seguiu quando pedido ou auditado |
| --- | --- |
| TypeScript estrito e estrutura inicial em camadas (controller → service → repository). | Manter regra de negócio fora do controller e erros de domínio sem status HTTP acoplado (revisão de 2026-12-02). |
| Validação de entrada com Zod e testes Vitest por endpoint. | Não usar URL fixa como fallback: `API_BASE_URL` e `VITE_API_URL` explícitas (PR #88). |
| Hash `bcrypt` e cookie `HttpOnly`. | `SELECT 1` real no `/api/health` (PR #87). |
| | `SameSite=None; Secure` em produção e `vercel.json` (PR #91). |
| | Rodar format, lint, typecheck e testes antes de cada commit (regra do `AGENTS.md`, 2026-11-23). |

Os critérios implícitos (estilo, tipagem) vieram de graça. Os que dependem de contexto de **produção** só apareceram com regra explícita ou com falha real.

## 3. Três erros ou alucinações detectados

1. **Componentes inexistentes na documentação C4.** A documentação listava componentes que o código não tem (`WasteAnalyticsService` e serviço de e-mail). Foi detectado no alinhamento de docs com o código (PR #89). Esses itens passaram a constar como `[Planejado / Backlog V2]` em `docs/arquitetura/modelo-c4.md`.
2. **Health check que não consultava o banco.** O `/api/health` respondia `ok` sem tocar no PostgreSQL, o que daria falso positivo no Render. Foi detectado na revisão do endpoint e corrigido com `SELECT 1` e testes de falha (PR #87).
3. **`SameSite=Lax` bloqueando a sessão entre Vercel e Render.** O código passava nos testes locais (mesmo site), mas o cookie não seria enviado entre `*.vercel.app` e `*.onrender.com`. Foi percebido na verificação do código antes do deploy (cookie cross-site entre domínios diferentes) e corrigido em produção com `SameSite=None; Secure` e um teste dedicado (PR #91).

Houve ainda divergências de nomes e nulabilidade entre o modelo conceitual e o `schema.prisma`, corrigidas junto com o DER (PR #89).

## 4. Divergências entre código e arquitetura

- **Camadas:** a revisão de 2026-12-02 corrigiu pontos de atomicidade nas baixas e aberturas, e passou a injetar os repositórios (`repositories-di.spec.ts`).
- **Erros de domínio:** `domain/errors.ts` ficou sem conhecimento de HTTP. O mapeamento para status ficou centralizado em `error-handler.ts` (`error-handler.spec.ts`).
- **Frontend:** a comunicação HTTP foi concentrada no `http-client.ts` e em `features/*/api`, com `credentials: 'include'`.
- **Documentação:** C4, ADR, DER, modelo conceitual e `docs/openapi.json` foram sincronizados com o código implementado. O `openapi.json` é gerado por `npm run docs:generate`.
- **Lacuna que permanece:** o `AGENTS.md` prevê E2E com Playwright, mas ele não foi implementado. A integração é coberta por testes HTTP com `inject()` e testes de componentes.

## 5. Proporção aceita / ajustada / reescrita (estimativa)

| Categoria | Estimativa |
| --- | --- |
| Aceito como veio | ~55% (testes, schemas, boilerplate de endpoints e componentes) |
| Ajustado | ~35% (cookies, health, URLs, atomicidade, textos e UX) |
| Reescrito à mão | ~10% (regras e decisões de domínio, configuração de deploy nas plataformas) |

Essas proporções são coerentes com o histórico: 28 commits de feature (`#22`–`#49`) quase sem retrabalho imediato, seguidos de 5 PRs de refatoração e correção em 2026-12-02 (#87–#91).

## 6. O que faríamos diferente

- **Contratos antes do código:** definir `AGENTS.md`, OpenAPI e DER antes de gerar a primeira linha, e não depois.
- **Documentação viva:** rodar `docs:generate` a cada mudança de rota e conferir C4/DER no mesmo PR que altera o código.
- **Registro contínuo:** anotar prompts, ferramenta e plano ao longo do projeto, e não reconstruir a partir do `git log`.
