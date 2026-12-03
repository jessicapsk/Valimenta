import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type {
  AccountRecord,
  CreateAccountData,
  IAccountRepository,
} from '../modules/auth/account.repository.js';
import { SESSION_COOKIE_NAME } from '../modules/auth/session.manager.js';
import type {
  CategoryRecord,
  CreateFoodLotParams,
  FindMatchingFoodLotParams,
  FoodRecord,
  IFoodRepository,
  IncrementFoodLotQuantityParams,
  OpenEntireFoodLotParams,
  SplitAndOpenFoodLotParams,
  SplitAndOpenFoodLotResult,
  UpdateFoodParams,
  UpdateOpeningDateParams,
} from '../modules/estoque/food.repository.js';
import { CATEGORIAS_FIXAS_CATALOGO } from '../shared/database/categories-catalog.js';
import { ConflictError } from '../shared/domain/errors.js';

class InMemoryAccountRepository implements IAccountRepository {
  private readonly accounts = new Map<string, AccountRecord>();

  public async findByEmail(email: string): Promise<AccountRecord | null> {
    const normalized = email.trim().toLowerCase();
    for (const acc of this.accounts.values()) {
      if (acc.email.toLowerCase() === normalized) {
        return acc;
      }
    }
    return null;
  }

  public async findById(id: string): Promise<AccountRecord | null> {
    return this.accounts.get(id) ?? null;
  }

  public async create(data: CreateAccountData): Promise<AccountRecord> {
    const record: AccountRecord = {
      id: randomUUID(),
      email: data.email.trim().toLowerCase(),
      senhaHash: data.senhaHash,
      criadoEm: new Date('2026-10-08T12:00:00.000Z'),
    };
    this.accounts.set(record.id, record);
    return record;
  }
}

class TransactionalInMemoryFoodRepository implements IFoodRepository {
  public readonly categories: CategoryRecord[] = CATEGORIAS_FIXAS_CATALOGO.map((item, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index + 1}`,
    nome: item.nome,
    prazoPadraoDias: item.prazoPadraoDias,
  }));

  public readonly foods = new Map<string, FoodRecord>();
  public simulateFailureOnSplitCreate = false;
  public beforeSplit?: () => void;

  public async listCategories(): Promise<CategoryRecord[]> {
    return [...this.categories].sort((a, b) => a.nome.localeCompare(b.nome));
  }

  public async findCategoryById(id: string): Promise<CategoryRecord | null> {
    return this.categories.find((c) => c.id === id) ?? null;
  }

  public async listActiveByConta(contaId: string): Promise<FoodRecord[]> {
    return [...this.foods.values()].filter((f) => f.contaId === contaId && f.quantidade >= 1);
  }

  public async findByIdAndConta(id: string, contaId: string): Promise<FoodRecord | null> {
    const found = this.foods.get(id);
    if (!found || found.contaId !== contaId) {
      return null;
    }
    return found;
  }

  public async findMatchingActiveLot(
    params: FindMatchingFoodLotParams,
  ): Promise<FoodRecord | null> {
    const normalizedName = params.nome.trim().toLowerCase();
    for (const food of this.foods.values()) {
      if (
        food.contaId === params.contaId &&
        food.categoriaId === params.categoriaId &&
        food.estado === params.estado &&
        food.quantidade > 0 &&
        food.nome.trim().toLowerCase() === normalizedName &&
        food.validadeOriginal === params.validadeOriginal &&
        food.dataAbertura === params.dataAbertura &&
        food.dataLimiteEfetiva === params.dataLimiteEfetiva
      ) {
        return food;
      }
    }
    return null;
  }

  public async createLot(params: CreateFoodLotParams): Promise<FoodRecord> {
    const category = await this.findCategoryById(params.categoriaId);
    if (!category) {
      throw new Error('Categoria inexistente.');
    }

    const now = new Date('2026-10-08T12:00:00.000Z');
    const record: FoodRecord = {
      id: randomUUID(),
      contaId: params.contaId,
      categoriaId: params.categoriaId,
      nome: params.nome,
      quantidade: params.quantidade,
      estado: params.estado,
      validadeOriginal: params.validadeOriginal,
      dataAbertura: params.dataAbertura,
      prazoAberturaDias: params.prazoAberturaDias,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
      criadoEm: now,
      atualizadoEm: now,
      categoria: category,
    };

    this.foods.set(record.id, record);
    return record;
  }

  public async incrementLotQuantity(params: IncrementFoodLotQuantityParams): Promise<FoodRecord> {
    const existing = this.foods.get(params.id);
    if (!existing || existing.contaId !== params.contaId) {
      throw new Error('Lote não encontrado.');
    }
    const updated: FoodRecord = {
      ...existing,
      quantidade: existing.quantidade + params.quantidadeIncremento,
      atualizadoEm: new Date('2026-10-08T12:05:00.000Z'),
    };
    this.foods.set(updated.id, updated);
    return updated;
  }

  public async openEntireLot(params: OpenEntireFoodLotParams): Promise<FoodRecord> {
    const existing = this.foods.get(params.id);
    if (!existing || existing.contaId !== params.contaId) {
      throw new Error('Lote não encontrado para abertura total.');
    }

    const updated: FoodRecord = {
      ...existing,
      estado: 'ABERTO',
      dataAbertura: params.dataAbertura,
      prazoAberturaDias: params.prazoAberturaDias,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
      atualizadoEm: new Date('2026-10-08T12:10:00.000Z'),
    };
    this.foods.set(updated.id, updated);
    return updated;
  }

  public async updateOpeningDate(params: UpdateOpeningDateParams): Promise<FoodRecord> {
    const existing = this.foods.get(params.id);
    if (!existing || existing.contaId !== params.contaId) {
      throw new Error('Lote não encontrado para correção de abertura.');
    }
    const updated: FoodRecord = {
      ...existing,
      dataAbertura: params.dataAbertura,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
      atualizadoEm: new Date('2026-10-08T12:20:00.000Z'),
    };
    this.foods.set(updated.id, updated);
    return updated;
  }

  public async updateFood(params: UpdateFoodParams): Promise<FoodRecord> {
    const existing = this.foods.get(params.id);
    if (!existing || existing.contaId !== params.contaId) {
      throw new Error('Alimento não encontrado para edição.');
    }
    const updated: FoodRecord = {
      ...existing,
      nome: params.nome,
      categoriaId: params.categoriaId,
      quantidade: params.quantidade,
      estado: params.estado,
      validadeOriginal: params.validadeOriginal,
      dataAbertura: params.dataAbertura,
      prazoAberturaDias: params.prazoAberturaDias,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
    };
    this.foods.set(updated.id, updated);
    return updated;
  }

  public async splitAndOpenLotAtomically(
    params: SplitAndOpenFoodLotParams,
  ): Promise<SplitAndOpenFoodLotResult> {
    // Snapshot pré-transação para garantir rollback integral em caso de falha (RNF05)
    const snapshot = new Map(this.foods);

    try {
      this.beforeSplit?.();

      const existing = this.foods.get(params.closedLotId);
      if (!existing || existing.contaId !== params.contaId) {
        throw new Error('Lote fechado não encontrado.');
      }

      if (existing.quantidade < params.quantidadeAberta) {
        throw new ConflictError(
          'Saldo insuficiente para registrar a abertura.',
          'INSUFFICIENT_STOCK',
        );
      }

      const remainingClosedLot: FoodRecord = {
        ...existing,
        quantidade: existing.quantidade - params.quantidadeAberta,
        atualizadoEm: new Date('2026-10-08T12:15:00.000Z'),
      };
      this.foods.set(remainingClosedLot.id, remainingClosedLot);

      if (this.simulateFailureOnSplitCreate) {
        throw new Error('Falha simulada na criação do novo lote aberto durante a transação.');
      }

      const openedLot: FoodRecord = {
        ...existing,
        id: randomUUID(),
        quantidade: params.quantidadeAberta,
        estado: 'ABERTO',
        dataAbertura: params.dataAbertura,
        prazoAberturaDias: params.prazoAberturaDias,
        dataLimiteEfetiva: params.dataLimiteEfetiva,
        criadoEm: new Date('2026-10-08T12:15:00.000Z'),
        atualizadoEm: new Date('2026-10-08T12:15:00.000Z'),
      };
      this.foods.set(openedLot.id, openedLot);

      return { openedLot, remainingClosedLot };
    } catch (error) {
      this.foods.clear();
      for (const [k, v] of snapshot.entries()) {
        this.foods.set(k, v);
      }
      throw error;
    }
  }
}

describe('POST /api/foods/:id/open — US06 Registrar Abertura (Issue #34)', () => {
  const FIXED_SERVER_DATE = '2026-10-08';
  let app: FastifyInstance;
  let accountRepository: InMemoryAccountRepository;
  let foodRepository: TransactionalInMemoryFoodRepository;
  let sessionCookie: string;

  function getCategoryIdByName(name: string): string {
    const category = foodRepository.categories.find((c) => c.nome === name);
    if (!category) {
      throw new Error(`Categoria "${name}" não encontrada.`);
    }
    return category.id;
  }

  async function createClosedFoodHelper(params: {
    nome: string;
    categoriaNome: string;
    validadeOriginal: string;
    quantidade: number;
    cookie?: string;
  }): Promise<{ id: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: params.cookie ?? sessionCookie,
      },
      payload: {
        nome: params.nome,
        categoriaId: getCategoryIdByName(params.categoriaNome),
        validadeOriginal: params.validadeOriginal,
        quantidade: params.quantidade,
        estado: 'FECHADO',
      },
    });
    expect(res.statusCode).toBe(201);
    return { id: res.json<{ food: { id: string } }>().food.id };
  }

  beforeEach(async () => {
    accountRepository = new InMemoryAccountRepository();
    foodRepository = new TransactionalInMemoryFoodRepository();

    app = await buildApp({
      env: {
        NODE_ENV: 'test',
        JWT_SECRET: 'test-secret-with-at-least-32-characters-123456',
      },
      accountRepository,
      foodRepository,
      serverDateProvider: () => FIXED_SERVER_DATE,
    });

    await app.ready();

    const regResponse = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'estoque@valimenta.com',
        senha: 'Password123',
      },
    });

    const cookieObj = regResponse.cookies.find((c) => c.name === SESSION_COOKIE_NAME);
    if (!cookieObj) {
      throw new Error('Cookie de sessão ausente.');
    }
    sessionCookie = `${cookieObj.name}=${cookieObj.value}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('Cenário 1 (US06): Abertura total de 2 unidades fechadas atualiza o próprio grupo para ABERTO com menor data limite efetiva (RN02, RN03, RN05)', async () => {
    // Enlatados e Conservas (prazo 3 dias): validade original 2026-11-20, aberto 2026-10-08 -> limite efetiva 2026-10-11
    const { id } = await createClosedFoodHelper({
      nome: 'Molho de Tomate',
      categoriaNome: 'Enlatados e Conservas',
      validadeOriginal: '2026-11-20',
      quantidade: 2,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 2,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 3,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      openedFood: {
        id: string;
        quantidade: number;
        estado: string;
        dataAbertura: string;
        prazoAberturaDias: number;
        dataLimiteEfetiva: string;
        situacao: string;
        diasRestantes: number;
        emAlerta: boolean;
      };
      remainingClosedFood: null;
      serverDate: string;
    }>();

    expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    expect(body.remainingClosedFood).toBeNull();
    expect(body.openedFood).toMatchObject({
      id,
      quantidade: 2,
      estado: 'ABERTO',
      dataAbertura: '2026-10-08',
      prazoAberturaDias: 3,
      dataLimiteEfetiva: '2026-10-11',
      situacao: 'PROXIMO_VENCIMENTO',
      diasRestantes: 3,
      emAlerta: true,
    });
    expect(foodRepository.foods.size).toBe(1);
  });

  it('Cenário 2 (US06 / RN08): Abertura parcial de 1 entre 3 unidades mantém 2 fechadas no lote original e cria novo lote com 1 unidade aberta', async () => {
    const { id: closedId } = await createClosedFoodHelper({
      nome: 'Leite Integral',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-12-10',
      quantidade: 3,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${closedId}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 1,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      openedFood: {
        id: string;
        quantidade: number;
        estado: string;
        dataAbertura: string;
        prazoAberturaDias: number;
        dataLimiteEfetiva: string;
      };
      remainingClosedFood: {
        id: string;
        quantidade: number;
        estado: string;
        dataAbertura: null;
        dataLimiteEfetiva: string;
      };
    }>();

    expect(body.remainingClosedFood).toMatchObject({
      id: closedId,
      quantidade: 2,
      estado: 'FECHADO',
      dataAbertura: null,
      dataLimiteEfetiva: '2026-12-10',
    });

    expect(body.openedFood.id).not.toBe(closedId);
    expect(body.openedFood).toMatchObject({
      quantidade: 1,
      estado: 'ABERTO',
      dataAbertura: '2026-10-08',
      prazoAberturaDias: 7,
      dataLimiteEfetiva: '2026-10-15',
    });
    expect(foodRepository.foods.size).toBe(2);
  });

  it('Cenário 3 (US06): deve bloquear tentativa de abrir quantidade superior à disponível (3 quando há 2) com HTTP 400', async () => {
    const { id } = await createClosedFoodHelper({
      nome: 'Creme de Leite',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-11-15',
      quantidade: 2,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 3,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 5,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      message: 'A quantidade informada não pode ser superior à quantidade disponível (2 unidades).',
    });
    expect(foodRepository.foods.get(id)?.quantidade).toBe(2);
    expect(foodRepository.foods.get(id)?.estado).toBe('FECHADO');
  });

  it('Cenário 4 (US06 / RN10 / RN16): deve bloquear tentativa de registrar data de abertura futura em relação ao servidor', async () => {
    const { id } = await createClosedFoodHelper({
      nome: 'Suco de Uva',
      categoriaNome: 'Bebidas',
      validadeOriginal: '2026-12-01',
      quantidade: 1,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 1,
        dataAbertura: '2026-10-09', // futura em relação a 2026-10-08
        prazoAberturaDias: 5,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: 'FUTURE_OPENING_DATE',
      message: 'A data de abertura não pode ser uma data futura.',
    });
    expect(foodRepository.foods.get(id)?.estado).toBe('FECHADO');
  });

  it('Cenário 5 (US06 / RN05): deve rejeitar com HTTP 422 tentativa de abrir alimento que já se encontra no estado ABERTO', async () => {
    const { id } = await createClosedFoodHelper({
      nome: 'Manteiga',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-11-30',
      quantidade: 1,
    });

    // Abre a primeira vez
    const firstOpen = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 1,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
    });
    expect(firstOpen.statusCode).toBe(200);

    // Tenta abrir novamente o mesmo item já aberto
    const secondOpen = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 1,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
    });

    expect(secondOpen.statusCode).toBe(422);
    expect(secondOpen.json()).toEqual({
      code: 'FOOD_ALREADY_OPEN',
      message: 'Este alimento já se encontra aberto.',
    });
  });

  it('Isolamento Multi-tenant (RN17) & Atomicidade Transacional (RNF05): deve retornar 404 para alimento de outra conta e reverter saldo se a partição falhar', async () => {
    const { id } = await createClosedFoodHelper({
      nome: 'Leite Condensado',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-12-20',
      quantidade: 4,
    });

    // Outra conta tenta abrir o item -> 404 (Anti-IDOR RN17)
    const otherReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'outra@valimenta.com',
        senha: 'Password123',
      },
    });
    const otherCookieObj = otherReg.cookies.find((c) => c.name === SESSION_COOKIE_NAME);
    const otherCookie = `${otherCookieObj?.name}=${otherCookieObj?.value}`;

    const crossTenantAttempt = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: otherCookie },
      payload: {
        quantidade: 1,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
    });
    expect(crossTenantAttempt.statusCode).toBe(404);

    // Rollback atômico quando a etapa 2 da divisão falha (RNF05)
    foodRepository.simulateFailureOnSplitCreate = true;
    const failedSplit = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 2,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
    });

    expect(failedSplit.statusCode).toBe(500);
    // Saldo original permanece intacto com 4 unidades fechadas
    expect(foodRepository.foods.size).toBe(1);
    expect(foodRepository.foods.get(id)).toMatchObject({
      quantidade: 4,
      estado: 'FECHADO',
    });
  });

  it('Atomicidade Transacional (RNF05): deve retornar 409, não criar lote aberto e reverter o saldo quando o estoque for esgotado concorrentemente', async () => {
    const { id } = await createClosedFoodHelper({
      nome: 'Iogurte Natural',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-12-15',
      quantidade: 4,
    });

    foodRepository.beforeSplit = () => {
      const current = foodRepository.foods.get(id);
      if (current) {
        foodRepository.foods.set(id, { ...current, quantidade: 0 });
      }
    };

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 2,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      code: 'INSUFFICIENT_STOCK',
      message: 'Saldo insuficiente para registrar a abertura.',
    });
    expect(foodRepository.foods.size).toBe(1);
    expect(foodRepository.foods.get(id)).toMatchObject({
      quantidade: 4,
      estado: 'FECHADO',
    });
  });
});
