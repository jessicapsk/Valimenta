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

type EditFoodPayload = {
  nome: string;
  categoriaId: string;
  validadeOriginal: string;
  quantidade: number;
  estado: 'FECHADO' | 'ABERTO';
  dataAbertura: string | null;
  prazoAberturaDias: number | null;
};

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
    const category = await this.findCategoryById(params.categoriaId);
    const updated: FoodRecord = {
      ...existing,
      nome: params.nome,
      categoriaId: params.categoriaId,
      categoria: category ?? existing.categoria,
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

describe('PUT /api/foods/:id — US08 Edição de alimento (Issue #48)', () => {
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

  function makePayload(overrides: Partial<EditFoodPayload> = {}): EditFoodPayload {
    return {
      nome: 'Iogurte Natural',
      categoriaId: getCategoryIdByName('Laticínios'),
      validadeOriginal: '2026-11-30',
      quantidade: 4,
      estado: 'FECHADO',
      dataAbertura: null,
      prazoAberturaDias: null,
      ...overrides,
    };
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

  async function createClosedFood(
    overrides: Partial<{
      nome: string;
      categoriaNome: string;
      validadeOriginal: string;
      quantidade: number;
    }> = {},
  ): Promise<string> {
    const response = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
      payload: {
        nome: overrides.nome ?? 'Iogurte Natural',
        categoriaId: getCategoryIdByName(overrides.categoriaNome ?? 'Laticínios'),
        validadeOriginal: overrides.validadeOriginal ?? '2026-11-30',
        quantidade: overrides.quantidade ?? 4,
        estado: 'FECHADO',
      },
    });
    expect(response.statusCode).toBe(201);
    return response.json<{ food: { id: string } }>().food.id;
  }

  async function openFood(id: string): Promise<void> {
    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/open`,
      headers: { cookie: sessionCookie },
      payload: {
        quantidade: foodRepository.foods.get(id)?.quantidade ?? 1,
        dataAbertura: FIXED_SERVER_DATE,
        prazoAberturaDias: 7,
      },
    });
    expect(response.statusCode).toBe(200);
  }

  async function registerMovement(id: string, quantidade: number): Promise<void> {
    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: { quantidade, tipo: 'CONSUMO' },
    });
    expect(response.statusCode).toBe(201);
  }

  async function editFood(id: string, payload: EditFoodPayload) {
    return app.inject({
      method: 'PUT',
      url: `/api/foods/${id}`,
      headers: { cookie: sessionCookie },
      payload,
    });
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

  it('Cenário 1 (US08/RN21): edita lote sem histórico sem fundir com outro grupo e recalcula validade', async () => {
    const editedId = await createClosedFood({
      nome: 'Iogurte Natural',
      validadeOriginal: '2026-11-30',
      quantidade: 3,
    });
    const untouchedId = await createClosedFood({
      nome: 'Iogurte Natural',
      validadeOriginal: '2026-12-30',
      quantidade: 1,
    });
    const untouchedBefore = { ...foodRepository.foods.get(untouchedId) };

    const response = await editFood(
      editedId,
      makePayload({
        nome: 'Iogurte Integral',
        validadeOriginal: '2026-11-15',
        quantidade: 5,
      }),
    );

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      food: {
        id: string;
        nome: string;
        quantidade: number;
        validadeOriginal: string;
        dataLimiteEfetiva: string;
        situacao: string;
      };
      serverDate: string;
    }>();
    expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    expect(body.food).toMatchObject({
      id: editedId,
      nome: 'Iogurte Integral',
      quantidade: 5,
      validadeOriginal: '2026-11-15',
      dataLimiteEfetiva: '2026-11-15',
      situacao: 'NORMAL',
    });
    expect(foodRepository.foods.size).toBe(2);
    expect(foodRepository.foods.get(untouchedId)).toEqual(untouchedBefore);
    expect(foodRepository.foods.get(editedId)).toMatchObject({
      nome: 'Iogurte Integral',
      quantidade: 5,
      validadeOriginal: '2026-11-15',
      dataLimiteEfetiva: '2026-11-15',
    });
  });

  it('Cenário 2 (US08/RN15): bloqueia edição direta de quantidade com HTTP 422 quando há movimentação', async () => {
    const id = await createClosedFood({ quantidade: 4 });
    await openFood(id);
    await registerMovement(id, 1);

    const response = await editFood(
      id,
      makePayload({
        quantidade: 5,
        estado: 'ABERTO',
        dataAbertura: FIXED_SERVER_DATE,
        prazoAberturaDias: 7,
      }),
    );

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      code: 'QUANTITY_LOCKED_BY_MOVEMENTS',
      message:
        'A quantidade não pode ser alterada diretamente após o registro de movimentações. Utilize a opção de baixa.',
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      quantidade: 3,
      estado: 'ABERTO',
    });
  });

  it('Cenário 3 (US08/RN05): bloqueia reversão de Aberto para Fechado com HTTP 422', async () => {
    const id = await createClosedFood({ quantidade: 3 });
    await openFood(id);

    const response = await editFood(
      id,
      makePayload({
        quantidade: 3,
        estado: 'FECHADO',
        dataAbertura: null,
        prazoAberturaDias: null,
      }),
    );

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      code: 'CANNOT_REVERT_TO_CLOSED',
      message: 'Um alimento aberto não pode retornar ao estado fechado.',
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      estado: 'ABERTO',
      dataAbertura: FIXED_SERVER_DATE,
      dataLimiteEfetiva: '2026-10-15',
    });
  });

  it('Cenário 4 (US08/RN10/RN16): bloqueia data de abertura futura com HTTP 400', async () => {
    const id = await createClosedFood({ quantidade: 3 });
    await openFood(id);

    const response = await editFood(
      id,
      makePayload({
        quantidade: 3,
        estado: 'ABERTO',
        dataAbertura: '2026-10-09',
        prazoAberturaDias: 7,
      }),
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: 'FUTURE_OPENING_DATE',
      message: 'A data de abertura não pode ser uma data futura.',
    });
    expect(foodRepository.foods.get(id)).toMatchObject({
      estado: 'ABERTO',
      dataAbertura: FIXED_SERVER_DATE,
      dataLimiteEfetiva: '2026-10-15',
    });
  });

  it('Cenário 5 (US08/RI01-RI04/RN21): rejeita campos obrigatórios/decimais e preserva snapshots antigos', async () => {
    const id = await createClosedFood({ nome: 'Iogurte Natural', quantidade: 2 });
    await openFood(id);
    await registerMovement(id, 1);

    const historyBeforeEdit = [...movementRepository.movements.values()];
    expect(historyBeforeEdit).toHaveLength(1);
    expect(historyBeforeEdit[0]).toMatchObject({
      nomeSnapshot: 'Iogurte Natural',
      categoriaSnapshot: 'Laticínios',
    });

    const invalidResponse = await editFood(
      id,
      makePayload({
        nome: '',
        validadeOriginal: '',
        quantidade: 1,
        estado: 'ABERTO',
        dataAbertura: FIXED_SERVER_DATE,
        prazoAberturaDias: 7,
      }),
    );
    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json()).toMatchObject({ code: 'VALIDATION_ERROR' });

    const decimalResponse = await editFood(
      id,
      makePayload({
        quantidade: 1.5,
        estado: 'ABERTO',
        dataAbertura: FIXED_SERVER_DATE,
        prazoAberturaDias: 7,
      }),
    );
    expect(decimalResponse.statusCode).toBe(400);
    expect(decimalResponse.json()).toMatchObject({ code: 'VALIDATION_ERROR' });

    const validResponse = await editFood(
      id,
      makePayload({
        nome: 'Iogurte Integral',
        categoriaId: getCategoryIdByName('Outros'),
        quantidade: 1,
        estado: 'ABERTO',
        dataAbertura: FIXED_SERVER_DATE,
        prazoAberturaDias: 7,
      }),
    );
    expect(validResponse.statusCode).toBe(200);
    expect(
      validResponse.json<{ food: { nome: string; categoria: { nome: string } } }>().food,
    ).toMatchObject({
      nome: 'Iogurte Integral',
      categoria: { nome: 'Outros' },
    });
    expect([...movementRepository.movements.values()]).toEqual(historyBeforeEdit);
    expect(foodRepository.foods.get(id)).toMatchObject({
      nome: 'Iogurte Integral',
      categoriaId: getCategoryIdByName('Outros'),
      quantidade: 1,
    });
  });

  it('Guardrail RN15: movimentação em outro grupo não bloqueia edição de quantidade do grupo sem histórico', async () => {
    const cleanId = await createClosedFood({
      nome: 'Iogurte Natural',
      validadeOriginal: '2026-11-30',
      quantidade: 2,
    });
    const withHistoryId = await createClosedFood({
      nome: 'Iogurte Natural',
      validadeOriginal: '2026-12-30',
      quantidade: 2,
    });
    await openFood(withHistoryId);
    await registerMovement(withHistoryId, 1);

    const response = await editFood(
      cleanId,
      makePayload({
        quantidade: 5,
        estado: 'FECHADO',
        validadeOriginal: '2026-11-30',
      }),
    );

    expect(response.statusCode).toBe(200);
    expect(foodRepository.foods.get(cleanId)).toMatchObject({
      quantidade: 5,
      possuiMovimentacoes: false,
    });
    expect(foodRepository.foods.get(withHistoryId)).toMatchObject({ quantidade: 1 });
  });

  it('Isolamento multi-tenant (RN17): não permite editar alimento de outra conta', async () => {
    const id = await createClosedFood({ quantidade: 4 });
    const before = { ...foodRepository.foods.get(id) };
    const otherCookie = await registerSession('outra@valimenta.com');

    const response = await app.inject({
      method: 'PUT',
      url: `/api/foods/${id}`,
      headers: { cookie: otherCookie },
      payload: makePayload({ quantidade: 8 }),
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      code: 'FOOD_NOT_FOUND',
      message: 'Alimento não encontrado.',
    });
    expect(foodRepository.foods.get(id)).toEqual(before);
  });
});
