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
  UpdateOpeningDateParams,
  SplitAndOpenFoodLotResult,
  UpdateFoodParams,
} from '../modules/estoque/food.repository.js';
import { CATEGORIAS_FIXAS_CATALOGO } from '../shared/database/categories-catalog.js';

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
      throw new Error('Categoria inexistente no repositório em memória.');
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
      throw new Error('Alimento não encontrado para incremento.');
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
      throw new Error('Alimento não encontrado para abertura total.');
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
      throw new Error('Lote fechado não encontrado para divisão.');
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

describe('GET /api/categories & POST /api/foods — US05 Cadastrar Alimento (Issue #32)', () => {
  const FIXED_SERVER_DATE = '2026-10-08';
  let app: FastifyInstance;
  let accountRepository: InMemoryAccountRepository;
  let foodRepository: InMemoryFoodRepository;
  let sessionCookie: string;
  let contaIdAutenticada: string;

  function getCategoryIdByName(name: string): string {
    const category = foodRepository.categories.find((c) => c.nome === name);
    if (!category) {
      throw new Error(`Categoria "${name}" não encontrada.`);
    }
    return category.id;
  }

  beforeEach(async () => {
    accountRepository = new InMemoryAccountRepository();
    foodRepository = new InMemoryFoodRepository();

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
        email: 'dispensa@valimenta.com',
        senha: 'Password123',
      },
    });

    const cookieObj = regResponse.cookies.find((c) => c.name === SESSION_COOKIE_NAME);
    if (!cookieObj) {
      throw new Error('Cookie de sessão não encontrado no registro.');
    }
    sessionCookie = `${cookieObj.name}=${cookieObj.value}`;
    contaIdAutenticada = regResponse.json<{ conta: { id: string } }>().conta.id;
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/categories: deve listar o catálogo fixo de 9 categorias com seus prazos padrão pós-abertura e a data de referência do servidor (RN13, RN14, RN16)', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/categories',
      headers: {
        cookie: sessionCookie,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      categories: CategoryRecord[];
      serverDate: string;
    }>();

    expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    expect(body.categories).toHaveLength(9);

    const carne = body.categories.find((c) => c.nome === 'Carne');
    const laticinios = body.categories.find((c) => c.nome === 'Laticínios');
    const graos = body.categories.find((c) => c.nome === 'Grãos e Cereais');

    expect(carne?.prazoPadraoDias).toBe(2);
    expect(laticinios?.prazoPadraoDias).toBe(7);
    expect(graos?.prazoPadraoDias).toBe(60);
  });

  it('Cenário 1 (US05): deve cadastrar alimento FECHADO com quantidade omitida assumindo 1 unidade, data limite efetiva igual à validade original e vínculo estrito à conta autenticada (RI03, RN01, RN03, RN06, RN17)', async () => {
    const laticiniosId = getCategoryIdByName('Laticínios');

    const response = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: '  Leite   Integral  ',
        categoriaId: laticiniosId,
        validadeOriginal: '2026-10-25',
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<{
      food: {
        id: string;
        contaId: string;
        nome: string;
        quantidade: number;
        estado: string;
        validadeOriginal: string;
        dataAbertura: string | null;
        prazoAberturaDias: number | null;
        dataLimiteEfetiva: string;
        situacao: string;
        diasRestantes: number;
        emAlerta: boolean;
      };
      serverDate: string;
    }>();

    expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    expect(body.food.contaId).toBe(contaIdAutenticada);
    expect(body.food.nome).toBe('Leite Integral'); // RN06 normalizado
    expect(body.food.quantidade).toBe(1); // RI03 padrão = 1
    expect(body.food.estado).toBe('FECHADO');
    expect(body.food.validadeOriginal).toBe('2026-10-25');
    expect(body.food.dataAbertura).toBeNull();
    expect(body.food.prazoAberturaDias).toBeNull();
    expect(body.food.dataLimiteEfetiva).toBe('2026-10-25');
    expect(body.food.situacao).toBe('NORMAL');
    expect(body.food.diasRestantes).toBe(17);
    expect(body.food.emAlerta).toBe(false);
  });

  it('Cenário 2 (US05): deve cadastrar alimento já ABERTO aplicando prazo sugerido da categoria quando omitido e definindo a menor data limite efetiva (RN02, RN03, RN14)', async () => {
    const carneId = getCategoryIdByName('Carne');

    // Validade original daqui a 10 dias (2026-10-18), aberto hoje (2026-10-08) na categoria Carne (2 dias -> 2026-10-10)
    const response = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: 'Patinho Moído',
        categoriaId: carneId,
        validadeOriginal: '2026-10-18',
        estado: 'ABERTO',
        dataAbertura: '2026-10-08',
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<{
      food: {
        estado: string;
        dataAbertura: string;
        prazoAberturaDias: number;
        dataLimiteEfetiva: string;
        situacao: string;
        diasRestantes: number;
        emAlerta: boolean;
      };
    }>();

    expect(body.food.estado).toBe('ABERTO');
    expect(body.food.dataAbertura).toBe('2026-10-08');
    expect(body.food.prazoAberturaDias).toBe(2); // RN14 Carne = 2 dias
    expect(body.food.dataLimiteEfetiva).toBe('2026-10-10'); // RN03 min(2026-10-18, 2026-10-10)
    expect(body.food.situacao).toBe('PROXIMO_VENCIMENTO');
    expect(body.food.diasRestantes).toBe(2);
    expect(body.food.emAlerta).toBe(true);
  });

  it('Cenário 3 (US05): deve bloquear cadastro de alimento aberto com data de abertura futura em relação ao servidor (RN10, RN16)', async () => {
    const carneId = getCategoryIdByName('Carne');

    const response = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: 'Frango Desfiado',
        categoriaId: carneId,
        validadeOriginal: '2026-10-20',
        estado: 'ABERTO',
        dataAbertura: '2026-10-09', // > FIXED_SERVER_DATE (2026-10-08)
        prazoAberturaDias: 2,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: 'FUTURE_OPENING_DATE',
      message: 'A data de abertura não pode ser uma data futura.',
    });
    expect(foodRepository.foods.size).toBe(0);
  });

  it('Cenário 4 (US05): deve exigir confirmação explícita (HTTP 422 EXPIRED_CONFIRMATION_REQUIRED) quando a data limite efetiva já estiver vencida e permitir o cadastro quando confirmarVencido = true', async () => {
    const laticiniosId = getCategoryIdByName('Laticínios');

    // 1ª tentativa sem confirmarVencido
    const firstAttempt = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: 'Iogurte Natural',
        categoriaId: laticiniosId,
        validadeOriginal: '2026-10-05', // anterior a 2026-10-08
      },
    });

    expect(firstAttempt.statusCode).toBe(422);
    expect(firstAttempt.json()).toEqual({
      code: 'EXPIRED_CONFIRMATION_REQUIRED',
      message: 'A data informada já está vencida. Deseja cadastrar este alimento mesmo assim?',
    });
    expect(foodRepository.foods.size).toBe(0);

    // 2ª tentativa com confirmarVencido: true
    const confirmedAttempt = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: 'Iogurte Natural',
        categoriaId: laticiniosId,
        validadeOriginal: '2026-10-05',
        confirmarVencido: true,
      },
    });

    expect(confirmedAttempt.statusCode).toBe(201);
    const body = confirmedAttempt.json<{
      food: { situacao: string; diasRestantes: number; emAlerta: boolean };
    }>();
    expect(body.food.situacao).toBe('VENCIDO');
    expect(body.food.diasRestantes).toBe(-3);
    expect(body.food.emAlerta).toBe(false);
  });

  it('Cenário 5 (US05): deve bloquear submissão sem nome ou sem data de validade original válida (RI01, RI02)', async () => {
    const laticiniosId = getCategoryIdByName('Laticínios');

    const emptyNameResponse = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: '   ',
        categoriaId: laticiniosId,
        validadeOriginal: '2026-10-20',
      },
    });

    expect(emptyNameResponse.statusCode).toBe(400);
    expect(emptyNameResponse.json<{ message: string }>().message).toBe(
      'O nome do alimento é obrigatório.',
    );

    const missingDateResponse = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        nome: 'Queijo Prato',
        categoriaId: laticiniosId,
      },
    });

    expect(missingDateResponse.statusCode).toBe(400);
    expect(missingDateResponse.json<{ message: string }>().message).toBe(
      'A data de validade original é obrigatória.',
    );
  });

  it('Cenário 6 (US05): deve bloquear quantidade igual a 0, negativa ou decimal com a mensagem da RI03/RI04', async () => {
    const laticiniosId = getCategoryIdByName('Laticínios');

    for (const invalidQty of [0, -2, 1.5]) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/foods',
        headers: {
          cookie: sessionCookie,
        },
        payload: {
          nome: 'Requeijão',
          categoriaId: laticiniosId,
          validadeOriginal: '2026-10-25',
          quantidade: invalidQty,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json<{ message: string }>().message).toBe(
        'A quantidade deve ser um número inteiro igual ou superior a 1.',
      );
    }
  });

  it('Agrupamento por Lote e Isolamento Multi-tenant (RN06, RN07, RN17): deve somar quantidade quando cadastrado lote idêntico na mesma conta, mas manter separado entre contas distintas', async () => {
    const laticiniosId = getCategoryIdByName('Laticínios');

    const first = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
      payload: {
        nome: 'Leite Integral',
        categoriaId: laticiniosId,
        validadeOriginal: '2026-11-10',
        quantidade: 2,
      },
    });
    expect(first.statusCode).toBe(201);

    // Mesmo lote na mesma conta com casing diferente (RN06 + RN07)
    const second = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
      payload: {
        nome: '  leite integral ',
        categoriaId: laticiniosId,
        validadeOriginal: '2026-11-10',
        quantidade: 3,
      },
    });
    expect(second.statusCode).toBe(201);
    expect(second.json<{ food: { id: string; quantidade: number } }>().food).toMatchObject({
      id: first.json<{ food: { id: string } }>().food.id,
      quantidade: 5,
    });
  });
});
