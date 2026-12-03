# Adoção do Monólito Modular com Banco Relacional para o MVP

> **Architecture Decision Record (ADR)**  
> **Status:** Aprovado  
> **Data:** Outubro de 2026  
> **Decisores:** Jéssica Pereira da Silva e equipe do projeto Valimenta  
> **Sistema:** Valimenta — Controle Doméstico de Validade de Alimentos  

---

## 1. Contexto e Declaração do Problema

O projeto Valimenta encontra-se em sua fase de desenvolvimento de Produto Mínimo Viável (MVP), sob um cronograma acadêmico estrito de 8 semanas e conduzido por uma equipe de engenharia enxuta.

O domínio da aplicação apresenta drivers de qualidade e requisitos funcionais que pressionam a escolha da arquitetura:
1. **Consistência Transacional Estrita (RNF05):** Operações como abertura parcial de lote com divisão de saldo (RN08) e baixa de estoque associada a registro de log histórico com congelamento de atributos (RN20, RN21) não toleram inconsistências. A baixa do estoque e a gravação da movimentação devem ser atômicas (*tudo ou nada*).
2. **Segurança e Isolamento Multi-tenant (RN17, RNF06):** Os dados de cada conta devem ser estritamente isolados em todas as operações de leitura e escrita.
3. **Volumetria Doméstica:** A carga estimada por usuário é de até 200 alimentos ativos, com transações simultâneas de baixa e consulta pontuais, tornando a alta escalabilidade distribuída um requisito secundário neste estágio.
4. **Viabilidade Operacional e de Entrega:** A equipe necessita de um ciclo ágil de feedback, facilidade de depuração em ambiente local e configuração direta de pipelines de integração contínua (CI/CD).

A equipe explorou duas alternativas arquiteturais geradas com auxílio de IA (conforme registrado em `elicitacao-ia.md`):
* **Proposta 1:** Monólito Modular em Camadas (*Layered Modular Monolith*) com PostgreSQL.
* **Proposta 2:** Microsserviços Orientados a Eventos (*Event-Driven Microservices*) com mensageria assíncrona.

O desafio consiste em escolher a arquitetura que melhor atenda aos requisitos não funcionais críticos sem introduzir complexidade operacional desproporcional.

---

## 2. Decisão

O grupo deliberou e decidiu **adotar a Proposta 1: Monólito Modular em Camadas backed por Banco de Dados Relacional (PostgreSQL)** para a implementação do MVP do Valimenta.

### Diretrizes de Implementação da Decisão:
* **Frontend SPA:** Interface desacoplada desenvolvida em React com TypeScript, consumindo os endpoints via API REST/HTTPS.
* **Backend Monolítico Estruturado:** Uma única base de código organizada em módulos com fronteiras de contexto bem definidas:
  * `Módulo de Autenticação` (US01 a US04);
  * `Módulo de Estoque e Validade` (US05 a US09, US10 a US13);
  * `Módulo de Baixas e Análise` (US14 a US16).
* **Persistência Relacional com Transações ACID:** Uso do PostgreSQL gerenciado em nuvem, alavancando transações de banco nativas para garantir a atomicidade das mutações.
* **Isolamento de Domínio no Código:** Comunicação entre módulos realizada estritamente por interfaces de serviço públicas, impedindo acoplamento indevido ou chamadas circulares entre repositórios de dados distintos.

---

## 3. Decisões de Stack e Camadas

Esta seção registra as decisões tecnológicas que materializam a Proposta 1 no código implementado, bem como as fronteiras de responsabilidade entre as camadas.

### 3.1 Stack do Backend

| Tecnologia | Decisão | Justificativa |
| :--- | :--- | :--- |
| **Node.js 20+ (ESM) + TypeScript (`strict`)** | Runtime e linguagem do backend. | Unifica a linguagem com o frontend, favorece tipagem ponta a ponta e permite evolução incremental com segurança. |
| **Fastify 5** | Framework HTTP. | Alta performance, baixo overhead, ciclo de vida de plugins bem definido e integração nativa com `@fastify/cookie`, `@fastify/jwt`, `@fastify/cors` e `@fastify/swagger`. |
| **`fastify-type-provider-zod` + Zod** | Validação e serialização de contratos. | Schemas Zod viram contratos OpenAPI, garantem validação sintática (RI01–RI04) e inferem tipos TypeScript sem duplicação. |
| **Prisma 6 + PostgreSQL** | ORM e banco relacional. | Modelo tipado, migrations versionadas, suporte a transações ACID (`$transaction`) e mapeamento explícito de índices/constraints. O PostgreSQL atende RNF01/RNF05 e a volumetria doméstica. |
| **bcrypt** | Hash de senha. | Algoritmo consolidado, com custo configurável; atende RN19/RNF06 e evita armazenamento de senha em texto puro. |
| **`@fastify/jwt` + `@fastify/cookie`** | Autenticação stateless. | Emissão de JWT assinado e transporte em cookie `HttpOnly` `valimenta_token` (escopo `/`, `SameSite=Lax`). O token não fica exposto a JavaScript no cliente; `contaId` é lido exclusivamente de `request.user` (RN17). |
| **Vitest** | Testes unitários e de integração. | Execução rápida, compatível com TypeScript/ESM e com a suíte dos dois workspaces. |

### 3.2 Stack do Frontend

| Tecnologia | Decisão | Justificativa |
| :--- | :--- | :--- |
| **React + TypeScript** | Biblioteca de UI e tipagem. | Componentização, ecossistema maduro e tipagem estrita dos contratos consumidos. |
| **Vite** | Build e dev server. | Inicialização/HMR rápidos, configuração enxuta e integração simples com React e Tailwind. |
| **Tailwind CSS** | Estilização. | Utilitários consistentes, responsividade a partir de 360 px (RNF04) e suporte a estados acessíveis (RNF03) sem CSS disperso. |
| **React Router** | Roteamento SPA. | Rotas protegidas (`/alimentos`, `/historico`, `/desperdicio`) e redirecionamento para login quando não autenticado. |

### 3.3 Separação em Camadas

O backend adota cinco camadas com dependências unidirecionais:

```text
HTTP → Controller → Schema (Zod) → Service → Domain / Repository → Prisma → PostgreSQL
```

| Camada | Responsabilidade | Proibições explícitas |
| :--- | :--- | :--- |
| **Controller** (`*.controller.ts`) | Receber a requisição já validada, ler `request.user.contaId`, chamar o Service e devolver o status HTTP. | Regra de negócio, acesso direto ao Prisma, `try/catch` de domínio e leitura de `contaId` de body/query/params. |
| **Schema** (`*.schema.ts`) | Contratos de entrada/saída com Zod e derivação de tipos. | Persistência ou cálculo de domínio. |
| **Domain** (`domain/*.engine.ts`, `domain/errors.ts`) | Cálculo puro de validade, classificação e erros semânticos. | I/O, Fastify, Prisma, variáveis de ambiente e operações assíncronas. |
| **Service** (`*.service.ts`) | Orquestrar casos de uso, aplicar RN01–RN21, acionar o engine e coordenar repositórios/transações. | Conhecer HTTP (status, headers, cookies) ou executar queries Prisma diretamente. |
| **Repository** (`*.repository.ts`) | Encapsular Prisma, transações atômicas e filtros multi-tenant. | Decisões de negócio e cálculo de validade. |

**Regra de isolamento multi-tenant:** todo método de repositório recebe `contaId: string` e o inclui no `where` (RN17). A camada de serviço não monta queries; ela apenas repassa o `contaId` obtido do token.

### 3.4 Consequências Específicas da Stack

- **Positivas:** contratos Zod alimentam o Swagger automaticamente; Prisma reduz erros de SQL manual; cookie `HttpOnly` elimina a necessidade de armazenar JWT em `localStorage`; o engine puro permite testes determinísticos de `dataLimiteEfetiva`.
- **Riscos aceitos:** acoplamento ao ecossistema Fastify/Prisma; necessidade de disciplina para não vazar queries para o Service; configuração cuidadosa de cookie (`Secure`, `SameSite`) em produção; versões de Prisma/Fastify devem ser mantidas compatíveis com Node 20+.

---

## 4. Alternativas Avaliadas e Motivos do Descarte

### Proposta 2 — Microsserviços Orientados a Eventos (Descartada)
A alternativa de decompor o sistema em microsserviços com comunicação via mensageria (RabbitMQ/Kafka) e persistência poliglota foi avaliada e expressamente descartada pelos seguintes motivos:
* **Sobrecarga de Transações Distribuídas:** A baixa de estoque (US14) gerando evento para gravação em um serviço de histórico independente exigiria o padrão Saga ou mecanismos de *two-phase commit* para garantir que uma falha no histórico não deixasse o estoque com saldo inconsistente. Para o escopo do projeto, isso configuraria sobre-engenharia (*overengineering*).
* **Custo e Complexidade de Infraestrutura:** Configurar múltiplos contêineres Docker, orquestração, service discovery, distributed tracing e múltiplos pipelines de CI/CD consumiria tempo excessivo da equipe, desviando o foco da codificação das regras de negócio (RN01 a RN21).
* **Latência Desnecessária de Rede:** A comunicação inter-serviços adicionaria overhead de rede para operações que rodam com baixíssima latência dentro da mesma instância de banco de dados.

---

## 5. Consequências da Decisão (Trade-offs)

### Consequências Positivas (Ganhos Obtidos):
* **Atomicidade Confiável (ACID):** A partição de grupos na abertura parcial (RN08) e a inserção simultânea da baixa e do snapshot histórico (RN20, RN21) são resolvidas dentro de uma transação SQL padrão (`BEGIN ... COMMIT`), satisfazendo o RNF05 de maneira determinística.
* **Alta Produtividade e Velocidade de Entrega:** Um único repositório (*monorepo/single codebase*) reduz o atrito com branches e releases, permitindo que a equipe entregue as histórias Must Have do protótipo dentro do cronograma de 8 semanas.
* **Facilidade de Testabilidade:** A suíte de testes unitários e testes de integração com instâncias efêmeras de banco de dados pode rodar de forma rápida e completa no GitHub Actions a cada pull request.
* **Simplicidade de Observabilidade:** Logs unificados e facilidade de depuração direta no ambiente de desenvolvimento local de cada membro da equipe.

### Consequências Negativas (Custos e Riscos Aceitos):
* **Disciplina Rigorosa de Arquitetura Modular:** Há o risco inerente de os desenvolvedores criarem acoplamentos acidentais (ex.: módulos importando entidades internas uns dos outros).  
  * *Mitigação:* Adoção de convenção de pastas rígida, separação de DTOs e inspeção de código (*code review*) obrigatória via pull request antes do merge.
* **Escala Compartilhada de Recursos:** Se o painel analítico de desperdício (US16) executar queries agregadas volumosas, elas competirão pelos mesmos recursos de CPU e conexões de banco com as operações de cadastro e baixa.  
  * *Mitigação:* Otimização de índices compostos no PostgreSQL cobrindo `(conta_id, data_hora)` e limites de paginação.
* **Deploy em Bloco Único:** Qualquer alteração no módulo analítico exige a reinicialização da aplicação inteira, impactando temporariamente as funções de cadastro caso haja indisponibilidade durante deploys.  
  * *Mitigação:* Estratégia de deploy com *zero-downtime* suportada nativamente pelas plataformas PaaS em nuvem (ex.: Render ou Railway).