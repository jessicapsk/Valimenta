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
      throw new Error('Alimento não encontrado.');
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
      throw new Error('Alimento não encontrado.');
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
      throw new Error('Alimento não encontrado para correção de abertura.');
    }
    const updated: FoodRecord = {
      ...existing,
      dataAbertura: params.dataAbertura,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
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
      throw new Error('Alimento não encontrado.');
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
      dataAbertura: params.dataAbertura,
      prazoAberturaDias: params.prazoAberturaDias,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
    };
    this.foods.set(remainingClosedLot.id, remainingClosedLot);
    this.foods.set(openedLot.id, openedLot);
    return { openedLot, remainingClosedLot };
  }
}

class TransactionalInMemoryMovementRepository implements IMovementRepository {
  private readonly foodRepo: InMemoryFoodRepository;
  public readonly movements = new Map<string, MovementRecord>();
  public simulateInsertFailure = false;
  public beforeTransaction?: () => void;

  constructor(foodRepo: InMemoryFoodRepository) {
    this.foodRepo = foodRepo;
  }

  public async registerMovementAtomically(
    params: RegisterMovementAtomicParams,
  ): Promise<RegisterMovementAtomicResult> {
    const foodSnapshot = new Map(this.foodRepo.foods);
    const movementsSnapshot = new Map(this.movements);

    try {
      this.beforeTransaction?.();

      const existingFood = this.foodRepo.foods.get(params.alimentoId);
      if (!existingFood || existingFood.contaId !== params.contaId) {
        throw new Error('Alimento não encontrado na transação.');
      }

      if (existingFood.quantidade < params.quantidadeBaixa) {
        throw new ConflictError('Saldo insuficiente para registrar a baixa.', 'INSUFFICIENT_STOCK');
      }

      const updatedFood: FoodRecord = {
        ...existingFood,
        quantidade: existingFood.quantidade - params.quantidadeBaixa,
        atualizadoEm: new Date('2026-10-08T14:00:00.000Z'),
      };
      this.foodRepo.foods.set(updatedFood.id, updatedFood);

      if (this.simulateInsertFailure) {
        throw new Error('Falha simulada na inserção do registro de Movimentacao.');
      }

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
    } catch (err) {
      this.foodRepo.foods.clear();
      for (const [k, v] of foodSnapshot.entries()) {
        this.foodRepo.foods.set(k, v);
      }
      this.movements.clear();
      for (const [k, v] of movementsSnapshot.entries()) {
        this.movements.set(k, v);
      }
      throw err;
    }
  }
}

describe('POST /api/foods/:id/movements — US14 Registrar Consumo ou Descarte (Issue #36)', () => {
  const FIXED_SERVER_DATE = '2026-10-08';
  let app: FastifyInstance;
  let accountRepository: InMemoryAccountRepository;
  let foodRepository: InMemoryFoodRepository;
  let movementRepository: TransactionalInMemoryMovementRepository;
  let sessionCookie: string;

  function getCategoryIdByName(name: string): string {
    const category = foodRepository.categories.find((c) => c.nome === name);
    if (!category) {
      throw new Error(`Categoria "${name}" não encontrada.`);
    }
    return category.id;
  }

  async function createFoodHelper(params: {
    nome: string;
    categoriaNome: string;
    validadeOriginal: string;
    quantidade: number;
    confirmarVencido?: boolean;
  }): Promise<{ id: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
      payload: {
        nome: params.nome,
        categoriaId: getCategoryIdByName(params.categoriaNome),
        validadeOriginal: params.validadeOriginal,
        quantidade: params.quantidade,
        confirmarVencido: params.confirmarVencido ?? false,
      },
    });
    expect(res.statusCode).toBe(201);
    return { id: res.json<{ food: { id: string } }>().food.id };
  }

  beforeEach(async () => {
    accountRepository = new InMemoryAccountRepository();
    foodRepository = new InMemoryFoodRepository();
    movementRepository = new TransactionalInMemoryMovementRepository(foodRepository);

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

    const regResponse = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'baixas@valimenta.com',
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

  it('Cenário 1 (US14): deve registrar consumo parcial (2 de 3 unidades) sem motivo, gravar snapshot imutável de nome e categoria e atualizar saldo para 1 (RN20, RN21, RNF05)', async () => {
    const { id } = await createFoodHelper({
      nome: 'Maçã Gala',
      categoriaNome: 'Hortifruti',
      validadeOriginal: '2026-10-15',
      quantidade: 3,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 2,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<{
      movement: {
        alimentoId: string;
        tipo: string;
        quantidade: number;
        motivoDescarte: null;
        descricaoOutro: null;
        nomeSnapshot: string;
        categoriaSnapshot: string;
      };
      updatedFood: {
        id: string;
        quantidade: number;
      };
      isDepleted: boolean;
    }>();

    expect(body.isDepleted).toBe(false);
    expect(body.updatedFood).toMatchObject({
      id,
      quantidade: 1,
    });
    expect(body.movement).toMatchObject({
      alimentoId: id,
      tipo: 'CONSUMO',
      quantidade: 2,
      motivoDescarte: null,
      descricaoOutro: null,
      nomeSnapshot: 'Maçã Gala',
      categoriaSnapshot: 'Hortifruti',
    });
  });

  it('Cenário 2 (US14 / RN09): deve registrar descarte com motivo válido (ex.: VENCIMENTO) e bloquear descarte sem motivo', async () => {
    const { id } = await createFoodHelper({
      nome: 'Queijo Minas',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-10-03',
      quantidade: 2,
      confirmarVencido: true,
    });

    // Sem motivo -> HTTP 400
    const missingReason = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'DESCARTE',
        quantidade: 1,
      },
    });
    expect(missingReason.statusCode).toBe(400);

    // Com motivo VENCIMENTO -> HTTP 201
    const validDiscard = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'DESCARTE',
        quantidade: 1,
        motivoDescarte: 'VENCIMENTO',
      },
    });

    expect(validDiscard.statusCode).toBe(201);
    expect(
      validDiscard.json<{
        movement: { tipo: string; motivoDescarte: string; nomeSnapshot: string };
      }>().movement,
    ).toMatchObject({
      tipo: 'DESCARTE',
      motivoDescarte: 'VENCIMENTO',
      nomeSnapshot: 'Queijo Minas',
    });
  });

  it('Cenário 3 (US14 / RN09): deve exigir descricaoOutro quando motivoDescarte === "OUTRO" e aceitar quando preenchida', async () => {
    const { id } = await createFoodHelper({
      nome: 'Pão de Forma',
      categoriaNome: 'Padaria',
      validadeOriginal: '2026-10-12',
      quantidade: 1,
    });

    const missingDescription = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'DESCARTE',
        quantidade: 1,
        motivoDescarte: 'OUTRO',
        descricaoOutro: '   ',
      },
    });

    expect(missingDescription.statusCode).toBe(400);
    expect(missingDescription.json()).toEqual({
      code: 'MISSING_OTHER_DESCRIPTION',
      message: "Para o motivo 'Outro', é obrigatório preencher uma descrição.",
    });

    const withDescription = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'DESCARTE',
        quantidade: 1,
        motivoDescarte: 'OUTRO',
        descricaoOutro: 'Queda acidental no chão',
      },
    });

    expect(withDescription.statusCode).toBe(201);
    expect(
      withDescription.json<{
        movement: { motivoDescarte: string; descricaoOutro: string };
      }>().movement,
    ).toMatchObject({
      motivoDescarte: 'OUTRO',
      descricaoOutro: 'Queda acidental no chão',
    });
  });

  it('Cenário 4 (US14 / RN20): Baixa total zera o saldo (isDepleted = true), impede novas baixas sobre o item zerado e preserva o histórico imutável (405 em PUT/PATCH/DELETE)', async () => {
    const { id } = await createFoodHelper({
      nome: 'Suco Integral',
      categoriaNome: 'Bebidas',
      validadeOriginal: '2026-10-20',
      quantidade: 2,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 2,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<{
      movement: { id: string };
      updatedFood: { quantidade: number };
      isDepleted: boolean;
    }>();
    expect(body.updatedFood.quantidade).toBe(0);
    expect(body.isDepleted).toBe(true);
    expect(movementRepository.movements.size).toBe(1);

    // Tentativa subsequente de baixa sobre item com saldo 0 deve retornar 404 (não é mais ativo)
    const afterZeroAttempt = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 1,
      },
    });
    expect(afterZeroAttempt.statusCode).toBe(404);

    // RN20: chamadas PUT, PATCH e DELETE em /api/movements/:id retornam HTTP 405
    for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
      const immutableRes = await app.inject({
        method,
        url: `/api/movements/${body.movement.id}`,
        headers: { cookie: sessionCookie },
      });
      expect(immutableRes.statusCode).toBe(405);
    }
  });

  it('Cenário 5 (US14 / RI03): deve bloquear quantidade maior que a disponível (3 quando há 2) e rejeitar zero/negativa no schema', async () => {
    const { id } = await createFoodHelper({
      nome: 'Arroz Branco',
      categoriaNome: 'Grãos e Cereais',
      validadeOriginal: '2027-01-10',
      quantidade: 2,
    });

    // Maior que o disponível -> regra de negócio da US14 (INVALID_MOVEMENT_QUANTITY)
    const exceedsAvailable = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 3,
      },
    });

    expect(exceedsAvailable.statusCode).toBe(400);
    expect(exceedsAvailable.json()).toEqual({
      code: 'INVALID_MOVEMENT_QUANTITY',
      message: 'A quantidade deve ser um número inteiro entre 1 e o total disponível (2).',
    });

    // Zero ou negativa -> rejeitado pelo schema Zod (RI03)
    for (const invalidQty of [0, -1]) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/foods/${id}/movements`,
        headers: { cookie: sessionCookie },
        payload: {
          tipo: 'CONSUMO',
          quantidade: invalidQty,
        },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'A quantidade deve ser um número inteiro igual ou superior a 1.',
      });
    }

    // Decimal (RI04)
    const decimalRes = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 1.5,
      },
    });
    expect(decimalRes.statusCode).toBe(400);
  });

  it('Isolamento Multi-tenant (RN17) & Atomicidade Transacional (RNF05): deve retornar 404 para outra conta e reverter o saldo de Alimento se o insert em Movimentacao falhar', async () => {
    const { id } = await createFoodHelper({
      nome: 'Filé de Frango',
      categoriaNome: 'Carne',
      validadeOriginal: '2026-10-12',
      quantidade: 4,
    });

    // Outra conta tenta registrar baixa -> 404 (Anti-IDOR RN17)
    const otherReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'intruso@valimenta.com',
        senha: 'Password123',
      },
    });
    const otherCookieObj = otherReg.cookies.find((c) => c.name === SESSION_COOKIE_NAME);
    const otherCookie = `${otherCookieObj?.name}=${otherCookieObj?.value}`;

    const crossTenant = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: otherCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 1,
      },
    });
    expect(crossTenant.statusCode).toBe(404);

    // Simula falha ao gravar Movimentacao após decrementar Alimento -> rollback atômico (RNF05)
    movementRepository.simulateInsertFailure = true;
    const failedTx = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 2,
      },
    });

    expect(failedTx.statusCode).toBe(500);
    expect(foodRepository.foods.get(id)?.quantidade).toBe(4);
    expect(movementRepository.movements.size).toBe(0);
  });

  it('Atomicidade Transacional (RNF05): deve retornar 409, não gravar movimentação e reverter o saldo quando o estoque for esgotado concorrentemente', async () => {
    const { id } = await createFoodHelper({
      nome: 'Iogurte Grego',
      categoriaNome: 'Laticínios',
      validadeOriginal: '2026-10-20',
      quantidade: 4,
    });

    movementRepository.beforeTransaction = () => {
      const current = foodRepository.foods.get(id);
      if (current) {
        foodRepository.foods.set(id, { ...current, quantidade: 0 });
      }
    };

    const response = await app.inject({
      method: 'POST',
      url: `/api/foods/${id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 2,
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      code: 'INSUFFICIENT_STOCK',
      message: 'Saldo insuficiente para registrar a baixa.',
    });
    expect(movementRepository.movements.size).toBe(0);
    expect(foodRepository.foods.get(id)?.quantidade).toBe(4);
  });
});
