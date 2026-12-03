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
  IMovementRepository,
  MovementRecord,
  RegisterMovementAtomicParams,
  RegisterMovementAtomicResult,
} from '../modules/baixas/movement.repository.js';
import type {
  CategoryRecord,
  CreateFoodLotParams,
  FindMatchingFoodLotParams,
  FoodRecord,
  IFoodRepository,
  IncrementFoodLotQuantityParams,
  ListActiveFoodsFilters,
  OpenEntireFoodLotParams,
  SplitAndOpenFoodLotParams,
  SplitAndOpenFoodLotResult,
  UpdateFoodParams,
  UpdateOpeningDateParams,
} from '../modules/estoque/food.repository.js';
import { CATEGORIAS_FIXAS_CATALOGO } from '../shared/database/categories-catalog.js';

const FIXED_SERVER_DATE = '2026-10-08';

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

class InMemoryFoodRepository implements IFoodRepository {
  public readonly categories: CategoryRecord[] = CATEGORIAS_FIXAS_CATALOGO.map((item, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index + 1}`,
    nome: item.nome,
    prazoPadraoDias: item.prazoPadraoDias,
  }));

  public readonly foods = new Map<string, FoodRecord>();

  public async listCategories(): Promise<CategoryRecord[]> {
    return [...this.categories];
  }

  public async findCategoryById(id: string): Promise<CategoryRecord | null> {
    return this.categories.find((category) => category.id === id) ?? null;
  }

  public async listActiveByConta(
    contaId: string,
    filters: ListActiveFoodsFilters = {},
  ): Promise<FoodRecord[]> {
    return [...this.foods.values()].filter(
      (food) =>
        food.contaId === contaId &&
        food.quantidade >= 1 &&
        (!filters.estado || food.estado === filters.estado) &&
        (!filters.categoriaId || food.categoriaId === filters.categoriaId) &&
        (!filters.search || food.nome.toLowerCase().includes(filters.search.toLowerCase())),
    );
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
    for (const food of this.foods.values()) {
      if (
        food.contaId === params.contaId &&
        food.categoriaId === params.categoriaId &&
        food.estado === params.estado &&
        food.quantidade > 0 &&
        food.nome.trim().toLowerCase() === params.nome.trim().toLowerCase() &&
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
      possuiMovimentacoes: false,
      criadoEm: new Date('2026-10-08T12:00:00.000Z'),
      atualizadoEm: new Date('2026-10-08T12:00:00.000Z'),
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
      atualizadoEm: new Date('2026-10-08T14:10:00.000Z'),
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
    const existing = this.foods.get(params.closedLotId);
    if (!existing || existing.contaId !== params.contaId) {
      throw new Error('Lote fechado não encontrado.');
    }
    const remainingClosedLot: FoodRecord = {
      ...existing,
      quantidade: existing.quantidade - params.quantidadeAberta,
    };
    const openedLot: FoodRecord = {
      ...existing,
      id: randomUUID(),
      quantidade: params.quantidadeAberta,
      estado: 'ABERTO',
      validadeOriginal: params.validadeOriginal,
      dataAbertura: params.dataAbertura,
      prazoAberturaDias: params.prazoAberturaDias,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
    };
    this.foods.set(remainingClosedLot.id, remainingClosedLot);
    this.foods.set(openedLot.id, openedLot);
    return { openedLot, remainingClosedLot };
  }
}

class InMemoryMovementRepository implements IMovementRepository {
  public readonly movements = new Map<string, MovementRecord>();

  constructor(private readonly foodRepository: InMemoryFoodRepository) {}

  public async registerMovementAtomically(
    params: RegisterMovementAtomicParams,
  ): Promise<RegisterMovementAtomicResult> {
    const existingFood = this.foodRepository.foods.get(params.alimentoId);
    if (!existingFood || existingFood.contaId !== params.contaId) {
      throw new Error('Alimento não encontrado na transação.');
    }

    const updatedFood: FoodRecord = {
      ...existingFood,
      quantidade: existingFood.quantidade - params.quantidadeBaixa,
      possuiMovimentacoes: true,
    };
    this.foodRepository.foods.set(updatedFood.id, updatedFood);

    const movement: MovementRecord = {
      id: randomUUID(),
      contaId: params.contaId,
      alimentoId: params.alimentoId,
      tipo: params.tipo,
      quantidade: params.quantidadeBaixa,
      dataHora: new Date('2026-10-08T14:00:00.000Z'),
      motivoDescarte: params.motivoDescarte,
      descricaoOutro: params.descricaoOutro,
      nomeSnapshot: params.nomeSnapshot,
      categoriaSnapshot: params.categoriaSnapshot,
    };
    this.movements.set(movement.id, movement);

    return { movement, updatedFood };
  }
}

describe('PATCH /api/foods/:id/opening-date — US07 Corrigir data de abertura (Issue #46)', () => {
  let app: FastifyInstance;
  let accountRepository: InMemoryAccountRepository;
  let foodRepository: InMemoryFoodRepository;
  let movementRepository: InMemoryMovementRepository;
  let sessionCookie: string;

  function getCategoryIdByName(name: string): string {
    const category = foodRepository.categories.find((item) => item.nome === name);
    if (!category) {
      throw new Error(`Categoria "${name}" não encontrada.`);
    }
    return category.id;
  }

  async function registerSession(email: string): Promise<string> {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email, senha: 'Password123' },
    });
    const cookie = response.cookies.find((item) => item.name === SESSION_COOKIE_NAME);
    if (!cookie) {
      throw new Error('Cookie de sessão ausente.');
    }
    return `${cookie.name}=${cookie.value}`;
  }

  async function createOpenFoodHelper(): Promise<{ id: string }> {
    const created = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
      payload: {
        nome: 'Iogurte Natural',
        categoriaId: getCategoryIdByName('Laticínios'),
        validadeOriginal: '2026-11-30',
        quantidade: 4,
        estado: 'FECHADO',
      },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json<{ food: { id: string } }>().food.id;

    const opened = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 4,
        dataAbertura: FIXED_SERVER_DATE,
        prazoAberturaDias: 7,
      },
    });
    expect(opened.statusCode).toBe(200);
    return { id };
  }

  beforeEach(async () => {
    accountRepository = new InMemoryAccountRepository();
    foodRepository = new InMemoryFoodRepository();
    movementRepository = new InMemoryMovementRepository(foodRepository);

    app = await buildApp({
      env: {
        NODE_ENV: 'test',
        JWT_SECRET: 'test-secret-with-at-least-32-characters-123456',
      },
      accountRepository,
      foodRepository,
      movementRepository,
      serverDateProvider: () => FIXED_SERVER_DATE,
    });
    await app.ready();

    sessionCookie = await registerSession('estoque@valimenta.com');
  });

  afterEach(async () => {
    await app.close();
  });

  it('Cenário 1 (US07): corrige a data de abertura, recalcula data limite/situação e preserva o histórico (RN02, RN03, RN04, RN20)', async () => {
    const { id } = await createOpenFoodHelper();

    const movement = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: 1,
        tipo: 'CONSUMO',
      },
    });
    expect(movement.statusCode).toBe(201);

    const historyBeforeCorrection = [...movementRepository.movements.values()];
    expect(historyBeforeCorrection).toHaveLength(1);

    const response = await app.inject({
      method: 'PATCH',
      url: `/api/foods/${id}/opening-date`,
      headers: { cookie: sessionCookie },
      payload: { dataAbertura: '2026-10-04' },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      food: {
        id: string;
        estado: string;
        dataAbertura: string;
        prazoAberturaDias: number;
        dataLimiteEfetiva: string;
        situacao: string;
        diasRestantes: number;
        emAlerta: boolean;
        possuiMovimentacoes: boolean;
      };
      serverDate: string;
    }>();
    expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    expect(body.food).toMatchObject({
      id,
      estado: 'ABERTO',
      dataAbertura: '2026-10-04',
      prazoAberturaDias: 7,
      dataLimiteEfetiva: '2026-10-11',
      situacao: 'PROXIMO_VENCIMENTO',
      diasRestantes: 3,
      emAlerta: true,
      possuiMovimentacoes: true,
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      quantidade: 3,
      estado: 'ABERTO',
      dataAbertura: '2026-10-04',
      dataLimiteEfetiva: '2026-10-11',
      possuiMovimentacoes: true,
    });
    expect([...movementRepository.movements.values()]).toEqual(historyBeforeCorrection);
  });

  it('Cenário 2 (US07 / RN10 / RN16): rejeita data de abertura futura com HTTP 400', async () => {
    const { id } = await createOpenFoodHelper();

    const response = await app.inject({
      method: 'PATCH',
      url: `/api/foods/${id}/opening-date`,
      headers: { cookie: sessionCookie },
      payload: { dataAbertura: '2026-10-09' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: 'FUTURE_OPENING_DATE',
      message: 'A data de abertura não pode ser uma data futura.',
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      dataAbertura: FIXED_SERVER_DATE,
      dataLimiteEfetiva: '2026-10-15',
      estado: 'ABERTO',
    });
  });

  it('Cenário 3 (US07 / RN05): rejeita correção de data de abertura em alimento fechado com HTTP 422', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
      payload: {
        nome: 'Arroz Integral',
        categoriaId: getCategoryIdByName('Grãos e Cereais'),
        validadeOriginal: '2026-12-30',
        quantidade: 2,
        estado: 'FECHADO',
      },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json<{ food: { id: string } }>().food.id;

    const response = await app.inject({
      method: 'PATCH',
      url: `/api/foods/${id}/opening-date`,
      headers: { cookie: sessionCookie },
      payload: { dataAbertura: '2026-10-04' },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      code: 'FOOD_NOT_OPEN',
      message: 'Apenas alimentos abertos permitem correção da data de abertura.',
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      estado: 'FECHADO',
      dataAbertura: null,
      dataLimiteEfetiva: '2026-12-30',
    });
  });

  it('Isolamento multi-tenant (RN17): não permite corrigir a abertura de alimento de outra conta', async () => {
    const { id } = await createOpenFoodHelper();
    const otherCookie = await registerSession('outra@valimenta.com');

    const response = await app.inject({
      method: 'PATCH',
      url: `/api/foods/${id}/opening-date`,
      headers: { cookie: otherCookie },
      payload: { dataAbertura: '2026-10-04' },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      code: 'FOOD_NOT_FOUND',
      message: 'Alimento não encontrado.',
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      dataAbertura: FIXED_SERVER_DATE,
      dataLimiteEfetiva: '2026-10-15',
    });
  });
});
