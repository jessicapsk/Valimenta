# Valimenta

Valimenta é um **sistema de controle doméstico de validade de alimentos** (monorepo TypeScript). O objetivo é ajudar o usuário a reduzir desperdício, registrar aberturas e acompanhar prazos de validade com alertas e organização do estoque por categorias.

Documentação completa em [`docs/`](docs/index.md).

---

## Índice rápido da documentação (`/docs`)

- [SRS e índice da documentação (`docs/index.md`)](docs/index.md)
- [Histórias de usuário (`docs/user-stories.md`)](docs/user-stories.md)
- [Regras de negócio (`docs/regras-negocio.md`)](docs/regras-negocio.md)
- [Requisitos não funcionais (`docs/requisitos-não-funcionais.md`)](docs/requisitos-não-funcionais.md)
- [Modelo conceitual (`docs/modelo-conceitual.md`)](docs/modelo-conceitual.md)
- [Diagrama Entidade-Relacionamento (DER) — Mermaid (`docs/der.md`)](docs/der.md)
- [Contrato OpenAPI (`docs/openapi.json`)](docs/openapi.json)
- [Arquitetura (índice) (`docs/arquitetura/README.md`)](docs/arquitetura/README.md)
- [ADR / Escolhas arquiteturais (`docs/arquitetura/escolha-arquitetural.md`)](docs/arquitetura/escolha-arquitetural.md)
- [Modelo C4 (`docs/arquitetura/modelo-c4.md`)](docs/arquitetura/modelo-c4.md)
- [Governança e rastreabilidade (`docs/governanca-rastreabilidade.md`)](docs/governanca-rastreabilidade.md)
- [Cronograma de desenvolvimento com IA (`docs/cronograma_de_desenvolvimento_com_ia.md`)](docs/cronograma_de_desenvolvimento_com_ia.md)
- [Registro de Uso de IA (`docs/registro-uso-ia.md`)](docs/registro-uso-ia.md)
- [Retrospectiva sobre o Uso de IA (`docs/retrospectiva-ia.md`)](docs/retrospectiva-ia.md)

### Protótipo publicado

- Frontend (Vercel): https://valimenta.vercel.app
- API — health check (Render): https://valimenta-api.onrender.com/api/health

---

## Stack tecnológica real

### Backend (`backend/`)

- Node.js 20+ (ESM) + TypeScript (`strict`)
- [Fastify 5](https://fastify.dev/) com `@fastify/cors`, `@fastify/cookie`, `@fastify/jwt`, `@fastify/swagger` + `@fastify/swagger-ui`
- Validação com [Zod](https://zod.dev/) via `fastify-type-provider-zod`
- Persistência com [Prisma 6](https://www.prisma.io/) e PostgreSQL
- Autenticação stateless via **JWT em cookie `HttpOnly`** (nome do cookie: `valimenta_token`), conforme implementação em `backend/src/modules/auth/`
- Hash de senha com [bcrypt](https://www.npmjs.com/package/bcrypt)
- Testes com [Vitest](https://vitest.dev/)

### Frontend (`frontend/`)

- React + TypeScript + [Vite](https://vite.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- Roteamento com React Router
- Consumo da API com `credentials: 'include'` para envio do cookie de sessão

### Monorepo

- npm workspaces (`backend`, `frontend`) gerenciados pelo `package.json` da raiz

---

## Requisitos

- **Node.js** >= 20
- **npm** (workspace)
- **PostgreSQL** (local, Docker ou serviço gerenciado)
- Opcional: **Docker** para subir o banco com `docker compose up -d`

---

## Como rodar localmente

> **Importante (env):** o backend **não usa `dotenv`**; ele lê variáveis de `process.env` (ex.: `node --env-file` ou variáveis exportadas no shell). Use os arquivos `.env.example` como referência.

### 1) Clonar e instalar dependências

```bash
npm install
```

### 2) Subir o PostgreSQL

Exemplo com Docker Compose (se houver serviço definido no repositório):

```bash
docker compose up -d
```

Se preferir um PostgreSQL externo, ajuste a `DATABASE_URL` no `.env` do backend.

### 3) Configurar variáveis de ambiente

#### Backend

Copie o exemplo e ajuste:

```bash
cp backend/.env.example backend/.env
```

Variáveis relevantes (conforme `backend/.env.example`): `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET` (mínimo de 16 caracteres), `FRONTEND_ORIGIN`, `API_BASE_URL`.

#### Frontend

Copie o exemplo:

```bash
cp frontend/.env.example frontend/.env
```

Ajuste `VITE_API_URL` se a API não estiver em `http://localhost:3333` (sem `/api`: os clientes já concatenam o prefixo `/api/...` nas chamadas).

### 4) Prisma (gerar client, migrar, seed)

A partir da raiz:

```bash
npm run prisma:generate --workspace=backend
npm run prisma:migrate --workspace=backend
npm run prisma:seed --workspace=backend
```

> Observação: o script de migrate no workspace do backend usa `prisma migrate deploy` (veja `backend/package.json`). Para desenvolvimento interativo com criação de migrations, use também `npx prisma migrate dev` dentro de `backend/` se o fluxo exigir.

### 5) Subir a aplicação (dois terminais ou comandos separados)

Backend:

```bash
npm run dev:backend
```

Frontend:

```bash
npm run dev:frontend
```

- API (padrão): `http://localhost:3333`
- Documentação Swagger UI: `http://localhost:3333/docs`
- Frontend: conforme Vite (normalmente `http://localhost:5173`)

---

## Como testar e acessar a API

### Comandos de qualidade (raiz)

```bash
npm test
npm run lint
npm run typecheck
npm run validate
```

- `npm test`: roda testes dos workspaces (`backend` e `frontend`).
- `npm run docs:generate`: regenera `docs/openapi.json` a partir do backend (`backend/src/tools/generate-openapi.ts`).

### Swagger UI

Com o backend em execução: **http://localhost:3333/docs**

O contrato está versionado em [`docs/openapi.json`](docs/openapi.json).

### Exemplos rápidos com `curl` (cookie de sessão)

A autenticação usa cookie **`valimenta_token`** (HttpOnly). Salve cookies em arquivo e reutilize:

**Registrar conta:**

```bash
curl -i -c cookies.txt -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"teste@exemplo.com","senha":"senha1234"}'
```

**Login:**

```bash
curl -i -c cookies.txt -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"teste@exemplo.com","senha":"senha1234"}'
```

**Sessão atual (`/api/auth/me`) usando o cookie salvo:**

```bash
curl -i -b cookies.txt http://localhost:3333/api/auth/me
```

**Listar alimentos (autenticado):**

```bash
curl -i -b cookies.txt "http://localhost:3333/api/foods"
```

**Health check:**

```bash
curl -i http://localhost:3333/api/health
```

Para chamadas em produção (Render), substitua `http://localhost:3333` pela URL pública da API e ajuste o domínio do cookie conforme a configuração do ambiente.

---

## ⚠️ Aviso de cold start (Render — plano gratuito)

> **Atenção:** em planos gratuitos de hospedagem como o **Render**, o serviço web pode **hibernar após período de inatividade**. Na primeira requisição após a hibernação, o servidor pode demorar até **cerca de 1 minuto** para “acordar” e responder. Recarregue ou repita a requisição após esse tempo inicial se houver timeout no cliente.

---

## Escopo do protótipo (resumo)

As **6 histórias Must Have** (US01, US02, US05, US06, US10, US14) estão entregues no protótipo, conforme [docs/user-stories.md](docs/user-stories.md). Itens como recuperação de senha, remoção de alimento e histórico/desperdício completo podem constar como planejados/backlog conforme a documentação.

---

## Licença

Projeto acadêmico (TCC / disciplina). Ajuste esta seção conforme a política do repositório, se necessário.
