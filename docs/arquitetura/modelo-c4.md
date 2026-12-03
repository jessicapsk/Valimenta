# Projeto Arquitetural — Modelo C4

> **Sistema:** Valimenta — Controle Doméstico de Validade de Alimentos  
> **Escopo:** MVP da aplicação web de gestão de alimentos, validade e desperdício  
> **Arquitetura adotada:** Monólito modular com backend em camadas, frontend SPA e banco relacional PostgreSQL

---

## Visão geral

O modelo C4 organiza a arquitetura em quatro níveis de abstração, permitindo descrever o sistema desde o contexto geral até a estrutura interna das classes e regras de domínio. Para o Valimenta, a escolha arquitetural já definida no ADR é um monólito modular, com separação funcional em módulos e persistência relacional.

---

## Nível 1 — Contexto

Este nível mostra a fronteira do sistema com seus usuários, agentes externos e dependências de infraestrutura.

```mermaid
C4Context
    title Contexto do Sistema Valimenta
    Person(usuario, "Usuário", "Responsável por gerir sua despensa, registrar alimentos e acompanhar vencimentos.")
    System_Boundary(valimenta, "Valimenta") {
        System(app, "Aplicação Valimenta", "Sistema web para cadastro de alimentos, controle de validade e baixas. Análise de desperdício e recuperação de senha são planejadas para V2.")
    }
    System_Ext(email, "Serviço de e-mail [Planejado / Backlog V2]", "Plataforma para recuperação de credenciais e comunicação transacional. Não implementado no protótipo.")
    SystemDb(db, "PostgreSQL", "Banco relacional que armazena contas, alimentos, movimentações e histórico.")

    Rel(usuario, app, "Acessa painel, cadastra alimentos e registra baixas")
    Rel(app, db, "Lê e grava dados de conta, estoque e histórico (via Prisma 6)")
    Rel(app, email, "[Planejado / Backlog V2] Envia e-mail de recuperação de senha")
```

### Descrição

- O principal ator do sistema é o usuário residencial que administra a despensa pessoal.
- O sistema central é a aplicação Valimenta, responsável por gestão de contas, alimentos, validade e baixas.
- O banco de dados relacional garante consistência transacional e isolamento lógico entre contas.
- O **Serviço de e-mail** e a **análise de desperdício** estão marcados como **[Planejado / Backlog V2]**: não fazem parte do protótipo implementado. A recuperação de senha (US03) e o painel de desperdício (US16) não possuem endpoints ou páginas neste repositório.

---

## Nível 2 — Contêineres

Neste nível, a aplicação é vista como conjunto de contêineres de software e infraestrutura tecnológica.

```mermaid
flowchart LR
    subgraph Usuario[Cliente]
        Browser["Frontend Web<br/>React + TypeScript + Vite + Tailwind"]
    end

    subgraph Sistema[Aplicação Valimenta]
        API["Backend API REST<br/>Fastify 5 + Zod<br/>JWT em Cookie HttpOnly `valimenta_token`"]
        Auth[Auth Module]
        Estoque[Estoque e Validade Module]
        Baixas[Baixas Module]
        Prisma[Prisma ORM 6]
    end

    subgraph Persistencia[Persistência]
        DB[(PostgreSQL)]
    end

    subgraph Planejado[Planejado / Backlog V2]
        Email[Serviço de e-mail]
        Waste[WasteAnalyticsService]
    end

    Browser -->|"HTTPS + Cookie HttpOnly"| API
    API --> Auth
    API --> Estoque
    API --> Baixas

    Auth --> Prisma
    Estoque --> Prisma
    Baixas --> Prisma
    Prisma --> DB

    API -.->|"[Planejado]"| Email
    Baixas -.->|"[Planejado]"| Waste
```

### Descrição

- O frontend é uma SPA em **React + TypeScript + Vite + Tailwind CSS**, responsável pela interface e pela interação com o usuário.
- O backend é um monólito modular em **Fastify 5**, com validação **Zod** e autenticação **JWT em cookie HttpOnly** (`valimenta_token`), dividido nos módulos `auth`, `estoque` e `baixas`.
- A persistência é feita via **Prisma 6** sobre **PostgreSQL**, preservando atomicidade e isolamento por conta.
- **`WasteAnalyticsService`** e **Serviço de e-mail** estão em **[Planejado / Backlog V2]**; não há implementação no protótipo.
- A arquitetura prioriza simplicidade operacional e entregabilidade do MVP, sem introduzir microsserviços.

---

## Nível 3 — Componentes

Este nível detalha os principais componentes internos do monólito modular e suas responsabilidades.

```mermaid
flowchart TB
    subgraph HTTP[HTTP / Borda]
        Controllers["Controllers / Routes<br/>Fastify 5"]
        Schemas["Schemas Zod<br/>RI01–RI04"]
    end

    subgraph Auth[Auth Module]
        AuthService[AuthService]
        AccountRepo[AccountRepository]
        Session["SessionManager<br/>JWT em Cookie HttpOnly"]
    end

    subgraph Estoque[Estoque e Validade Module]
        FoodService[FoodService]
        ValidityEngine["ValidadeCalculatorEngine<br/>domínio puro"]
        FoodRepo[FoodRepository]
    end

    subgraph Baixas[Baixas Module]
        MovementService[MovementService]
        MovementRepo[MovementRepository]
    end

    subgraph Persistencia[Persistência]
        Prisma[PrismaClient / Prisma 6]
        Tables[(PostgreSQL: conta, categoria, alimento, movimentacao)]
    end

    subgraph Planejado[Planejado / Backlog V2]
        WasteService[WasteAnalyticsService]
        Email[Serviço de e-mail]
    end

    Controllers --> Schemas
    Controllers --> AuthService
    Controllers --> FoodService
    Controllers --> MovementService

    AuthService --> AccountRepo
    AuthService --> Session

    FoodService --> ValidityEngine
    FoodService --> FoodRepo
    MovementService --> MovementRepo

    AccountRepo --> Prisma
    FoodRepo --> Prisma
    MovementRepo --> Prisma
    Prisma --> Tables

    WasteService -.->|"[Planejado]"| MovementRepo
    Email -.->|"[Planejado]"| AuthService
```

### Componentes principais

- **Controllers / Schemas:** borda HTTP em Fastify 5; os schemas Zod validam RI01–RI04 e alimentam o contrato OpenAPI.
- **AuthModule:** autenticação, autorização, `SessionManager` (JWT em cookie HttpOnly `valimenta_token`) e isolamento de dados por conta.
- **EstoqueModule:** cadastro de alimentos, cálculo de validade, estado, filtros e consulta.
- **BaixasModule:** baixa de itens, registro de movimentações e bloqueio de alteração do histórico.
- **ValidadeCalculatorEngine:** componente de domínio puro, responsável por calcular `dataLimiteEfetiva` e a situação de vencimento.
- **Prisma 6:** camada de persistência usada pelos repositórios; transações atômicas via `$transaction`.
- **`WasteAnalyticsService` [Planejado / Backlog V2]:** consolidaria dados de consumo e descarte para o painel de desperdício (US16). Não implementado.
- **Serviço de e-mail [Planejado / Backlog V2]:** suportaria recuperação de senha (US03). Não implementado.

---

## Nível 4 — Código (Diagrama de Classes)

Este nível representa as entidades e relações centrais do domínio do sistema, com foco em regras de negócio e persistência.

```mermaid
classDiagram
    class Conta {
        +UUID id
        +string email
        +string senhaHash
        +DateTime criadoEm
        +criarConta()
        +autenticar()
    }

    class Categoria {
        +UUID id
        +string nome
        +int prazoPadraoDias
    }

    class Alimento {
        +UUID id
        +UUID contaId
        +UUID categoriaId
        +string nome
        +int quantidade
        +string estado
        +Date validadeOriginal
        +Date dataAbertura
        +int prazoAberturaDias
        +Date dataLimiteEfetiva
        +DateTime criadoEm
        +DateTime atualizadoEm
        +obterSituacaoValidade()
        +registrarBaixa()
    }

    class Movimentacao {
        +UUID id
        +UUID contaId
        +UUID? alimentoId
        +string tipo
        +int quantidade
        +DateTime dataHora
        +string? motivoDescarte
        +string? descricaoOutro
        +string nomeSnapshot
        +string categoriaSnapshot
        +gerarSnapshot()
    }

    class ValidadeCalculatorEngine {
        +calcularDataLimiteEfetiva(alimento: Alimento) Date
        +avaliarSituacaoValidade(alimento: Alimento, dataReferencia: Date) string
    }

    class SessionManager {
        +emitirToken(conta)
        +definirCookieHttpOnly(reply, token)
        +encerrarSessao(reply)
    }

    class PrismaClient {
        +$transaction(operacoes)
    }

    class AccountRepository {
        +findByEmail(email) Conta
        +create(conta) Conta
    }

    class FoodRepository {
        +list(contaId) Alimento[]
        +create(contaId, dados) Alimento
    }

    class MovementRepository {
        +create(contaId, dados) Movimentacao
    }

    Conta "1" --> "*" Alimento
    Categoria "1" --> "*" Alimento
    Alimento "0..1" --> "*" Movimentacao : alimentoId nullable
    ValidadeCalculatorEngine ..> Alimento
    SessionManager ..> Conta
    PrismaClient <.. AccountRepository
    PrismaClient <.. FoodRepository
    PrismaClient <.. MovementRepository
```

> **Leitura da FK:** `Movimentacao.alimentoId` é **opcional** (`UUID?` / `String?` no Prisma). Uma movimentação pode existir sem vínculo direto ao lote; `nomeSnapshot` e `categoriaSnapshot` preservam os dados do evento. As classes `AccountRepository`, `FoodRepository` e `MovementRepository` usam Prisma 6; `SessionManager` encapsula a emissão do JWT e a gravação do cookie HttpOnly `valimenta_token`; Zod valida os schemas na borda HTTP do Fastify.

### Regras refletidas no modelo

- Cada conta possui um conjunto próprio de alimentos e movimentações, preservando isolamento multiusuário.
- Uma categoria descreve o prazo padrão sugerido para alimentos do mesmo tipo.
- Alimento representa o item do estoque, com quantidade, estado, validade original, data limite efetiva e campos de auditoria (`criadoEm`, `atualizadoEm`).
- Movimentacao registra eventos imutáveis de consumo ou descarte, preservando o histórico da despensa; `alimentoId` é **nullable** e os snapshots garantem a integridade histórica.
- ValidadeCalculatorEngine encapsula a lógica de cálculo da data limite e da situação de vencimento, mantendo o domínio desacoplado de frameworks.
- `WasteAnalyticsService` e o Serviço de e-mail permanecem como **[Planejado / Backlog V2]** e não são componentes do protótipo entregue.

---

## Conclusão

O Modelo C4 do Valimenta demonstra que a solução segue a arquitetura escolhida no ADR: monólito modular, organizado por módulos de domínio e persistência relacional. A representação em níveis de contexto, contêineres, componentes e classes reflete a stack implementada (Fastify 5, Zod, Prisma 6, cookie HttpOnly, `ValidadeCalculatorEngine`) e separa explicitamente os itens de **[Planejado / Backlog V2]** (`WasteAnalyticsService` e Serviço de e-mail).
