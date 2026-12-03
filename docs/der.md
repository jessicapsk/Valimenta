# Diagrama Entidade-Relacionamento (DER)

> **Valimenta — Sistema de Controle Doméstico de Validade de Alimentos**  
> Este DER é derivado diretamente de [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) e representa o modelo físico relacional implementado no PostgreSQL via Prisma ORM.

---

## 1. Visão Geral

O modelo é composto por quatro entidades persistidas:

| Entidade lógica | Tabela física (`@@map`) | Responsabilidade |
| :--- | :--- | :--- |
| `Conta` | `conta` | Usuário autenticado e raiz do isolamento multi-tenant lógico. |
| `Categoria` | `categoria` | Catálogo fixo de categorias e prazo padrão pós-abertura. |
| `Alimento` | `alimento` | Lote de alimento com quantidade, estado, validades e vínculo com conta/categoria. |
| `Movimentacao` | `movimentacao` | Histórico imutável de baixas por consumo ou descarte, com snapshots. |

Enums persistidos: `EstadoAlimento`, `TipoMovimentacao` e `MotivoDescarte`.

---

## 2. Diagrama Mermaid (`erDiagram`)

```mermaid
erDiagram
    CONTA ||--o{ ALIMENTO : "possui (conta_id)"
    CONTA ||--o{ MOVIMENTACAO : "registra (conta_id)"
    CATEGORIA ||--o{ ALIMENTO : "classifica (categoria_id)"
    ALIMENTO |o--o{ MOVIMENTACAO : "referencia (alimento_id nullable)"

    CONTA {
        uuid id PK "default uuid()"
        string email UK "único (RN18)"
        string senha_hash "hash bcrypt (RNF06)"
        datetime criado_em "default now()"
    }

    CATEGORIA {
        uuid id PK "default uuid()"
        string nome UK "único no catálogo"
        int prazo_padrao_dias "prazo pós-abertura"
    }

    ALIMENTO {
        uuid id PK "default uuid()"
        uuid conta_id FK "conta proprietária (RN17)"
        uuid categoria_id FK "categoria do alimento"
        string nome "nome do alimento (RN06)"
        int quantidade "unidades inteiras >= 1"
        EstadoAlimento estado "FECHADO | ABERTO (RN05)"
        date validade_original "validade impressa"
        date data_abertura "nullable; preenchida na abertura"
        int prazo_abertura_dias "nullable; snapshot do prazo"
        date data_limite_efetiva "menor data limite (RN02/RN03)"
        datetime criado_em "default now()"
        datetime atualizado_em "updatedAt"
    }

    MOVIMENTACAO {
        uuid id PK "default uuid()"
        uuid conta_id FK "conta proprietária (RN17)"
        uuid alimento_id FK "nullable; permite histórico sem alimento"
        TipoMovimentacao tipo "CONSUMO | DESCARTE"
        int quantidade "unidades baixadas >= 1"
        datetime data_hora "default now()"
        MotivoDescarte motivo_descarte "nullable; exigido para DESCARTE"
        string descricao_outro "nullable; detalhe de OUTRO"
        string nome_snapshot "nome congelado no evento (RN21)"
        string categoria_snapshot "categoria congelada no evento (RN21)"
    }
```

> **Leitura das cardinalidades:**  
> - Um `CONTA` possui zero ou muitos `ALIMENTO` e zero ou muitas `MOVIMENTACAO`.  
> - Um `ALIMENTO` pertence a exatamente uma `CONTA` e a exatamente uma `CATEGORIA`.  
> - Uma `MOVIMENTACAO` pertence a exatamente uma `CONTA` e pode referenciar **zero ou um** `ALIMENTO` (FK `alimento_id` opcional).  
> - Um `ALIMENTO` pode ter zero ou muitas `MOVIMENTACAO`.

---

## 3. Enums

### 3.1 `EstadoAlimento`

| Valor | Significado |
| :--- | :--- |
| `FECHADO` | Embalagem lacrada; validade original prevalece. |
| `ABERTO` | Embalagem aberta; aplica-se o prazo pós-abertura. |

### 3.2 `TipoMovimentacao`

| Valor | Significado |
| :--- | :--- |
| `CONSUMO` | Baixa por consumo. |
| `DESCARTE` | Baixa por descarte, com motivo associado. |

### 3.3 `MotivoDescarte`

| Valor | Significado |
| :--- | :--- |
| `VENCIMENTO` | Descarte por vencimento. |
| `ESTRAGADO` | Descarte por alimento estragado. |
| `EMBALAGEM_DANIFICADA` | Descarte por embalagem danificada. |
| `NAO_SERA_CONSUMIDO` | Descarte por decisão de não consumo. |
| `OUTRO` | Outro motivo, detalhado em `descricao_outro`. |

---

## 4. Chaves, Constraints e Índices

### 4.1 Chaves primárias

Todas as entidades usam `id` do tipo `uuid` com `@id @default(uuid())`:

- `conta.id`
- `categoria.id`
- `alimento.id`
- `movimentacao.id`

### 4.2 Chaves estrangeiras e ações de exclusão

| FK | Referência | Obrigatória? | `onDelete` | Efeito |
| :--- | :--- | :---: | :--- | :--- |
| `alimento.conta_id` | `conta.id` | Sim | `Cascade` | Exclusão da conta remove seus alimentos. |
| `alimento.categoria_id` | `categoria.id` | Sim | `Restrict` | Categoria com alimentos não pode ser removida. |
| `movimentacao.conta_id` | `conta.id` | Sim | `Cascade` | Exclusão da conta remove suas movimentações. |
| `movimentacao.alimento_id` | `alimento.id` | **Não** (nullable) | `Restrict` | Alimento com movimentações não pode ser removido; histórico permanece íntegro. |

> **Destaque:** `movimentacao.alimento_id` é **opcional** (`String?`), permitindo que a movimentação permaneça no histórico mesmo que o vínculo direto com o lote não exista. Os campos `nome_snapshot` e `categoria_snapshot` preservam os dados do evento.

### 4.3 Unicidades (`@unique`)

| Tabela | Coluna | Constraint |
| :--- | :--- | :--- |
| `conta` | `email` | `UNIQUE (email)` — garante RN18. |
| `categoria` | `nome` | `UNIQUE (nome)` — evita duplicidade no catálogo. |

### 4.4 Índices

| Tabela | Índice | Finalidade |
| :--- | :--- | :--- |
| `alimento` | `@@index([contaId, dataLimiteEfetiva, nome])` | Acelera listagem/ordenação por conta, validade e nome (painel US10). |
| `movimentacao` | `@@index([contaId, dataHora])` | Acelera consultas cronológicas por conta (histórico US15). |

---

## 5. Campos de Auditoria

| Tabela | Campo | Comportamento |
| :--- | :--- | :--- |
| `conta` | `criado_em` | `@default(now())` na criação. |
| `alimento` | `criado_em` | `@default(now())` na criação. |
| `alimento` | `atualizado_em` | `@updatedAt`, atualizado automaticamente pelo Prisma. |
| `movimentacao` | `data_hora` | `@default(now())`; representa o instante do evento. |

> `movimentacao` **não** possui `atualizado_em` por ser um registro imutável (RN20/RN21).

---

## 6. Rastreabilidade com o Schema Prisma

| Elemento do DER | Origem em `backend/prisma/schema.prisma` |
| :--- | :--- |
| Enums | Linhas 10–26 |
| `Conta` / `conta` | Linhas 28–37 |
| `Categoria` / `categoria` | Linhas 39–46 |
| `Alimento` / `alimento` | Linhas 48–68 |
| `Movimentacao` / `movimentacao` | Linhas 70–87 |
| FK nullable `alimento_id` | Linha 73 (`alimentoId String?`) |
| Índice de alimentos | Linha 66 (`@@index([contaId, dataLimiteEfetiva, nome])`) |
| Índice de movimentações | Linha 85 (`@@index([contaId, dataHora])`) |

---

## 7. Observações de Integridade

- A quantidade é inteira e $\ge 1$ (validada na camada de schema/serviço; o PostgreSQL armazena `integer`).
- `data_abertura` e `prazo_abertura_dias` são nulos enquanto o alimento está `FECHADO`.
- `motivo_descarte` é obrigatório apenas para movimentações do tipo `DESCARTE`; para `CONSUMO` permanece nulo.
- `descricao_outro` é usado apenas quando `motivo_descarte = OUTRO`.
- Os snapshots (`nome_snapshot`, `categoria_snapshot`) são gravados no momento da baixa e nunca atualizados depois.
