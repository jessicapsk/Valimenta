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
import type { FoodItemDto } from '../modules/estoque/food.schema.js';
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

class InMemoryFoodAndMovementStore implements IFoodRepository, IMovementRepository {
  public readonly categories: CategoryRecord[] = CATEGORIAS_FIXAS_CATALOGO.map((item, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index + 1}`,
    nome: item.nome,
    prazoPadraoDias: item.prazoPadraoDias,
  }));

  public readonly foods = new Map<string, FoodRecord>();
  public readonly movements = new Map<string, MovementRecord>();

  private countMovementsForFood(foodId: string): number {
    let count = 0;
    for (const mov of this.movements.values()) {
      if (mov.alimentoId === foodId) {
        count += 1;
      }
    }
    return count;
  }

  public async listCategories(): Promise<CategoryRecord[]> {
    return [...this.categories];
  }

  public async findCategoryById(id: string): Promise<CategoryRecord | null> {
    return this.categories.find((c) => c.id === id) ?? null;
  }

  public async listActiveByConta(
    contaId: string,
    filters: ListActiveFoodsFilters = {},
  ): Promise<FoodRecord[]> {
    const normalizedSearch = filters.search?.trim().toLowerCase();
    return [...this.foods.values()]
      .filter(
        (f) =>
          f.contaId === contaId &&
          f.quantidade >= 1 &&
          (filters.estado === undefined || f.estado === filters.estado) &&
          (filters.categoriaId === undefined || f.categoriaId === filters.categoriaId) &&
          (normalizedSearch === undefined || f.nome.toLowerCase().includes(normalizedSearch)),
      )
      .map((f) => ({
        ...f,
        possuiMovimentacoes: this.countMovementsForFood(f.id) > 0,
      }));
  }

  public async findByIdAndConta(id: string, contaId: string): Promise<FoodRecord | null> {
    const found = this.foods.get(id);
    if (!found || found.contaId !== contaId) {
      return null;
    }
    return {
      ...found,
      possuiMovimentacoes: this.countMovementsForFood(found.id) > 0,
    };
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
        return {
          ...food,
          possuiMovimentacoes: this.countMovementsForFood(food.id) > 0,
        };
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
      possuiMovimentacoes: false,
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
      possuiMovimentacoes: this.countMovementsForFood(existing.id) > 0,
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
      possuiMovimentacoes: this.countMovementsForFood(existing.id) > 0,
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
      possuiMovimentacoes: this.countMovementsForFood(existing.id) > 0,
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
      possuiMovimentacoes: this.countMovementsForFood(existing.id) > 0,
    };
    const openedLot: FoodRecord = {
      ...existing,
      id: randomUUID(),
      quantidade: params.quantidadeAberta,
      estado: 'ABERTO',
      dataAbertura: params.dataAbertura,
      prazoAberturaDias: params.prazoAberturaDias,
      dataLimiteEfetiva: params.dataLimiteEfetiva,
      possuiMovimentacoes: false,
    };
    this.foods.set(remainingClosedLot.id, remainingClosedLot);
    this.foods.set(openedLot.id, openedLot);
    return { openedLot, remainingClosedLot };
  }

  public async registerMovementAtomically(
    params: RegisterMovementAtomicParams,
  ): Promise<RegisterMovementAtomicResult> {
    const existing = this.foods.get(params.alimentoId);
    if (!existing || existing.contaId !== params.contaId) {
      throw new Error('Alimento não encontrado.');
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

    const updatedFood: FoodRecord = {
      ...existing,
      quantidade: existing.quantidade - params.quantidadeBaixa,
      possuiMovimentacoes: true,
    };
    this.foods.set(updatedFood.id, updatedFood);

    return { movement, updatedFood };
  }
}

describe('GET /api/foods — US10 Listagem de Alimentos Ativos por Validade (Issue #38)', () => {
  const FIXED_SERVER_DATE = '2026-10-08';
  let app: FastifyInstance;
  let accountRepository: InMemoryAccountRepository;
  let store: InMemoryFoodAndMovementStore;
  let sessionCookie: string;

  function getCategoryIdByName(name: string): string {
    const category = store.categories.find((c) => c.nome === name);
    if (!category) {
      throw new Error(`Categoria "${name}" não encontrada.`);
    }
    return category.id;
  }

  async function createFoodViaApi(params: {
    nome: string;
    categoriaNome?: string;
    validadeOriginal: string;
    quantidade?: number;
    confirmarVencido?: boolean;
    cookie?: string;
  }): Promise<FoodItemDto> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/foods',
      headers: { cookie: params.cookie ?? sessionCookie },
      payload: {
        nome: params.nome,
        categoriaId: getCategoryIdByName(params.categoriaNome ?? 'Laticínios'),
        validadeOriginal: params.validadeOriginal,
        quantidade: params.quantidade ?? 1,
        confirmarVencido: params.confirmarVencido ?? false,
      },
    });
    expect(res.statusCode).toBe(201);
    return res.json<{ food: FoodItemDto }>().food;
  }

  beforeEach(async () => {
    accountRepository = new InMemoryAccountRepository();
    store = new InMemoryFoodAndMovementStore();

    app = await buildApp({
      env: {
        NODE_ENV: 'test',
        JWT_SECRET: 'test-secret-with-at-least-32-characters-123456',
      },
      accountRepository,
      foodRepository: store,
      movementRepository: store,
      serverDateProvider: () => FIXED_SERVER_DATE,
    });

    await app.ready();

    const regResponse = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'painel@valimenta.com',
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

  it('Cenário 3 (US10): deve retornar lista vazia [] (HTTP 200) e serverDate quando a conta não possui alimentos ativos', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      foods: [],
      serverDate: FIXED_SERVER_DATE,
    });
  });

  it('Cenário 1 (US10 / RN11): deve ordenar os alimentos ativos da menor para a maior dataLimiteEfetiva e desempatar alfabeticamente pelo nome (case-insensitive)', async () => {
    await createFoodViaApi({ nome: 'Requeijão', validadeOriginal: '2026-10-15' });
    await createFoodViaApi({ nome: 'Manteiga', validadeOriginal: '2026-10-10' });
    await createFoodViaApi({ nome: 'aveia em flocos', validadeOriginal: '2026-10-10' });
    await createFoodViaApi({ nome: 'Banana Prata', validadeOriginal: '2026-10-09' });

    const response = await app.inject({
      method: 'GET',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ foods: FoodItemDto[]; serverDate: string }>();

    expect(body.foods.map((f) => f.nome)).toEqual([
      'Banana Prata', // 2026-10-09
      'aveia em flocos', // 2026-10-10 (desempate alfabético A < M)
      'Manteiga', // 2026-10-10
      'Requeijão', // 2026-10-15
    ]);
  });

  it('Cenário 2 (US10 / RN04 / RN12 / RN16): deve classificar dinamicamente VENCIDO, VENCE_HOJE, PROXIMO_VENCIMENTO e NORMAL, sinalizar emAlerta apenas para vence hoje / 1..3 dias, manter vencidos ativos (qtd >= 1), excluir zerados e informar possuiMovimentacoes', async () => {
    // 1. VENCIDO (2026-10-06 -> -2 dias, emAlerta: false, permanece visível pois qtd = 2 >= 1)
    const vencido = await createFoodViaApi({
      nome: 'Iogurte Grego',
      validadeOriginal: '2026-10-06',
      quantidade: 2,
      confirmarVencido: true,
    });

    // Registra baixa parcial de 1 unidade para verificar possuiMovimentacoes = true e permanência na lista (saldo = 1)
    const partialMov = await app.inject({
      method: 'POST',
      url: `/api/foods/${vencido.id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'DESCARTE',
        quantidade: 1,
        motivoDescarte: 'VENCIMENTO',
      },
    });
    expect(partialMov.statusCode).toBe(201);

    // 2. VENCE_HOJE (2026-10-08 -> 0 dias, emAlerta: true)
    await createFoodViaApi({
      nome: 'Leite Pasteurizado',
      validadeOriginal: '2026-10-08',
    });

    // 3. PROXIMO_VENCIMENTO (2026-10-11 -> 3 dias, emAlerta: true)
    await createFoodViaApi({
      nome: 'Queijo Prato',
      validadeOriginal: '2026-10-11',
    });

    // 4. NORMAL (2026-10-12 -> 4 dias, emAlerta: false)
    await createFoodViaApi({
      nome: 'Arroz Integral',
      categoriaNome: 'Grãos e Cereais',
      validadeOriginal: '2026-10-12',
    });

    // 5. Alimento com baixa total (saldo = 0) NÃO deve aparecer na listagem ativa
    const esgotado = await createFoodViaApi({
      nome: 'Suco Esgotado',
      categoriaNome: 'Bebidas',
      validadeOriginal: '2026-10-09',
      quantidade: 1,
    });
    await app.inject({
      method: 'POST',
      url: `/api/foods/${esgotado.id}/movements`,
      headers: { cookie: sessionCookie },
      payload: {
        tipo: 'CONSUMO',
        quantidade: 1,
      },
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
    });

    expect(response.statusCode).toBe(200);
    const { foods } = response.json<{ foods: FoodItemDto[] }>();

    expect(foods).toHaveLength(4);
    expect(foods.find((f) => f.nome === 'Suco Esgotado')).toBeUndefined();

    expect(foods[0]).toMatchObject({
      nome: 'Iogurte Grego',
      quantidade: 1,
      situacao: 'VENCIDO',
      diasRestantes: -2,
      emAlerta: false,
      possuiMovimentacoes: true,
    });

    expect(foods[1]).toMatchObject({
      nome: 'Leite Pasteurizado',
      situacao: 'VENCE_HOJE',
      diasRestantes: 0,
      emAlerta: true,
      possuiMovimentacoes: false,
    });

    expect(foods[2]).toMatchObject({
      nome: 'Queijo Prato',
      situacao: 'PROXIMO_VENCIMENTO',
      diasRestantes: 3,
      emAlerta: true,
      possuiMovimentacoes: false,
    });

    expect(foods[3]).toMatchObject({
      nome: 'Arroz Integral',
      situacao: 'NORMAL',
      diasRestantes: 4,
      emAlerta: false,
      possuiMovimentacoes: false,
    });
  });

  it('Cenário 4 (US10 / RN17): deve isolar estritamente os alimentos entre contas diferentes', async () => {
    await createFoodViaApi({
      nome: 'Item Privado Conta A',
      validadeOriginal: '2026-10-20',
    });

    // Registra Conta B
    const regB = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'contab@valimenta.com',
        senha: 'Password123',
      },
    });
    const cookieObjB = regB.cookies.find((c) => c.name === SESSION_COOKIE_NAME);
    const cookieB = `${cookieObjB?.name}=${cookieObjB?.value}`;

    await createFoodViaApi({
      nome: 'Item Privado Conta B',
      validadeOriginal: '2026-10-18',
      cookie: cookieB,
    });

    const listA = await app.inject({
      method: 'GET',
      url: '/api/foods',
      headers: { cookie: sessionCookie },
    });
    expect(listA.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual([
      'Item Privado Conta A',
    ]);

    const listB = await app.inject({
      method: 'GET',
      url: '/api/foods',
      headers: { cookie: cookieB },
    });
    expect(listB.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual([
      'Item Privado Conta B',
    ]);
  });

  describe('Filtro por estado — US11 (Issue #40)', () => {
    async function createOpenedFoodViaApi(nome: string, validadeOriginal: string): Promise<void> {
      const food = await createFoodViaApi({ nome, validadeOriginal });
      const response = await app.inject({
        method: 'POST',
        url: `/api/foods/${food.id}/open`,
        headers: { cookie: sessionCookie },
        payload: {
          quantidade: 1,
          dataAbertura: FIXED_SERVER_DATE,
          prazoAberturaDias: 7,
        },
      });
      expect(response.statusCode).toBe(200);
    }

    async function createMixedStateFoods(): Promise<void> {
      await createFoodViaApi({ nome: 'Fechado A', validadeOriginal: '2026-10-09' });
      await createOpenedFoodViaApi('Aberto A', '2026-10-11');
      await createFoodViaApi({ nome: 'Fechado B', validadeOriginal: '2026-10-10' });
      await createOpenedFoodViaApi('Aberto B', '2026-10-12');
    }

    it('Cenário 1 (US11 / RN05 / RN11): deve listar apenas alimentos ABERTOS mantendo a ordenação por validade', async () => {
      await createMixedStateFoods();

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?estado=ABERTO',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ foods: FoodItemDto[]; serverDate: string }>();
      expect(body.foods.map((f) => f.nome)).toEqual(['Aberto A', 'Aberto B']);
      expect(body.foods.every((f) => f.estado === 'ABERTO')).toBe(true);
      expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    });

    it('Cenário 2 (US11 / RN05 / RN11): deve listar apenas alimentos FECHADOS mantendo a ordenação por validade', async () => {
      await createMixedStateFoods();

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?estado=FECHADO',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ foods: FoodItemDto[]; serverDate: string }>();
      expect(body.foods.map((f) => f.nome)).toEqual(['Fechado A', 'Fechado B']);
      expect(body.foods.every((f) => f.estado === 'FECHADO')).toBe(true);
      expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    });

    it('Cenário 3 (US11): deve restaurar o conjunto completo com estado=TODOS e com ausência do parâmetro', async () => {
      await createMixedStateFoods();

      const explicitResponse = await app.inject({
        method: 'GET',
        url: '/api/foods?estado=TODOS',
        headers: { cookie: sessionCookie },
      });
      const defaultResponse = await app.inject({
        method: 'GET',
        url: '/api/foods',
        headers: { cookie: sessionCookie },
      });

      expect(explicitResponse.statusCode).toBe(200);
      expect(defaultResponse.statusCode).toBe(200);
      const expectedNames = ['Fechado A', 'Fechado B', 'Aberto A', 'Aberto B'];
      expect(explicitResponse.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual(
        expectedNames,
      );
      expect(defaultResponse.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual(
        expectedNames,
      );
    });

    it('Cenário 4 (US11): deve retornar HTTP 200 com lista vazia quando nenhum alimento corresponde ao estado filtrado', async () => {
      await createFoodViaApi({ nome: 'Somente Fechado', validadeOriginal: '2026-10-09' });

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?estado=ABERTO',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ foods: [], serverDate: FIXED_SERVER_DATE });
    });

    it('Guardrail (RI/Query): deve rejeitar estado fora de TODOS | ABERTO | FECHADO com HTTP 400', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?estado=INVALIDO',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json<{ code: string }>().code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Busca textual por nome — US12 (Issue #42)', () => {
    async function createOpenedFoodViaApi(nome: string, validadeOriginal: string): Promise<void> {
      const food = await createFoodViaApi({ nome, validadeOriginal });
      const response = await app.inject({
        method: 'POST',
        url: `/api/foods/${food.id}/open`,
        headers: { cookie: sessionCookie },
        payload: {
          quantidade: 1,
          dataAbertura: FIXED_SERVER_DATE,
          prazoAberturaDias: 7,
        },
      });
      expect(response.statusCode).toBe(200);
    }

    async function registerSecondAccount(): Promise<string> {
      const regB = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: 'outra-conta@valimenta.com',
          senha: 'Password123',
        },
      });
      const cookieObjB = regB.cookies.find((c) => c.name === SESSION_COOKIE_NAME);
      if (!cookieObjB) {
        throw new Error('Cookie de sessão da conta B ausente.');
      }
      return `${cookieObjB.name}=${cookieObjB.value}`;
    }

    it('Cenário 1 (US12 / RN06 / RN11): deve encontrar correspondência parcial e case-insensitive mantendo a ordenação por validade', async () => {
      await createFoodViaApi({ nome: 'Leite Desnatado', validadeOriginal: '2026-10-12' });
      await createFoodViaApi({ nome: 'Queijo Minas', validadeOriginal: '2026-10-09' });
      await createFoodViaApi({ nome: 'Leite Integral', validadeOriginal: '2026-10-10' });

      const partialResponse = await app.inject({
        method: 'GET',
        url: '/api/foods?search=lei',
        headers: { cookie: sessionCookie },
      });
      const upperResponse = await app.inject({
        method: 'GET',
        url: '/api/foods?search=LEITE',
        headers: { cookie: sessionCookie },
      });

      expect(partialResponse.statusCode).toBe(200);
      expect(upperResponse.statusCode).toBe(200);
      const expectedNames = ['Leite Integral', 'Leite Desnatado'];
      expect(partialResponse.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual(
        expectedNames,
      );
      expect(upperResponse.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual(
        expectedNames,
      );
    });

    it('Cenário 2 (US12 / US11): deve aplicar busca e filtro de estado cumulativamente (AND lógico)', async () => {
      await createOpenedFoodViaApi('Leite Aberto', '2026-10-11');
      await createFoodViaApi({ nome: 'Leite Fechado', validadeOriginal: '2026-10-09' });
      await createOpenedFoodViaApi('Queijo Aberto', '2026-10-10');

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?search=LEITE&estado=ABERTO',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ foods: FoodItemDto[]; serverDate: string }>();
      expect(body.foods.map((f) => f.nome)).toEqual(['Leite Aberto']);
      expect(body.foods.every((f) => f.estado === 'ABERTO')).toBe(true);
      expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    });

    it('Cenário 3 (US12): deve retornar HTTP 200 com lista vazia quando o termo não existe', async () => {
      await createFoodViaApi({ nome: 'Leite Desnatado', validadeOriginal: '2026-10-12' });

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?search=Iogurte%20de%20Morango',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ foods: [], serverDate: FIXED_SERVER_DATE });
    });

    it('Cenário 4 (US12): deve restaurar a lista completa quando a busca está vazia após trim', async () => {
      await createOpenedFoodViaApi('Leite Aberto', '2026-10-11');
      await createFoodViaApi({ nome: 'Queijo Minas', validadeOriginal: '2026-10-09' });

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?search=%20%20',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual([
        'Queijo Minas',
        'Leite Aberto',
      ]);
    });

    it('Cenário 5 (US12 / RN17): deve buscar apenas entre os alimentos da própria conta', async () => {
      await createFoodViaApi({ nome: 'Leite Conta A', validadeOriginal: '2026-10-12' });
      const cookieB = await registerSecondAccount();
      await createFoodViaApi({
        nome: 'Leite Conta B',
        validadeOriginal: '2026-10-09',
        cookie: cookieB,
      });

      const listA = await app.inject({
        method: 'GET',
        url: '/api/foods?search=leITE',
        headers: { cookie: sessionCookie },
      });
      const listB = await app.inject({
        method: 'GET',
        url: '/api/foods?search=leITE',
        headers: { cookie: cookieB },
      });

      expect(listA.statusCode).toBe(200);
      expect(listB.statusCode).toBe(200);
      expect(listA.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual([
        'Leite Conta A',
      ]);
      expect(listB.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual([
        'Leite Conta B',
      ]);
    });

    it('Guardrail (RN06): deve tratar % e _ como caracteres literais, sem interpolação de SQL', async () => {
      await createFoodViaApi({ nome: 'Leite Integral', validadeOriginal: '2026-10-12' });

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?search=%25',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json<{ foods: FoodItemDto[] }>().foods).toEqual([]);
    });
  });

  describe('Filtro por categoria — US13 (Issue #44)', () => {
    async function createOpenedFoodViaApi(
      nome: string,
      categoriaNome: string,
      validadeOriginal: string,
    ): Promise<void> {
      const food = await createFoodViaApi({ nome, categoriaNome, validadeOriginal });
      const response = await app.inject({
        method: 'POST',
        url: `/api/foods/${food.id}/open`,
        headers: { cookie: sessionCookie },
        payload: {
          quantidade: 1,
          dataAbertura: FIXED_SERVER_DATE,
          prazoAberturaDias: 7,
        },
      });
      expect(response.statusCode).toBe(200);
    }

    it('Cenário 1 (US13 / RN13 / RN11): deve listar apenas a categoria selecionada mantendo a ordenação por validade', async () => {
      const laticiniosId = getCategoryIdByName('Laticínios');
      await createFoodViaApi({
        nome: 'Leite Desnatado',
        categoriaNome: 'Laticínios',
        validadeOriginal: '2026-10-12',
      });
      await createFoodViaApi({
        nome: 'Queijo Minas',
        categoriaNome: 'Laticínios',
        validadeOriginal: '2026-10-10',
      });
      await createFoodViaApi({
        nome: 'Arroz Integral',
        categoriaNome: 'Grãos e Cereais',
        validadeOriginal: '2026-10-11',
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/foods?categoriaId=${laticiniosId}`,
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ foods: FoodItemDto[]; serverDate: string }>();
      expect(body.foods.map((f) => f.nome)).toEqual(['Queijo Minas', 'Leite Desnatado']);
      expect(body.foods.every((f) => f.categoria.id === laticiniosId)).toBe(true);
      expect(body.serverDate).toBe(FIXED_SERVER_DATE);
    });

    it('Cenário 2 (US13): deve restaurar todas as categorias quando o parâmetro é omitido', async () => {
      await createFoodViaApi({
        nome: 'Leite Desnatado',
        categoriaNome: 'Laticínios',
        validadeOriginal: '2026-10-12',
      });
      await createFoodViaApi({
        nome: 'Queijo Minas',
        categoriaNome: 'Laticínios',
        validadeOriginal: '2026-10-10',
      });
      await createFoodViaApi({
        nome: 'Arroz Integral',
        categoriaNome: 'Grãos e Cereais',
        validadeOriginal: '2026-10-11',
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/foods',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json<{ foods: FoodItemDto[] }>().foods.map((f) => f.nome)).toEqual([
        'Queijo Minas',
        'Arroz Integral',
        'Leite Desnatado',
      ]);
    });

    it('Cenário 3 (US13 / US11 / US12): deve combinar categoria, estado e busca cumulativamente', async () => {
      const laticiniosId = getCategoryIdByName('Laticínios');
      await createOpenedFoodViaApi('Leite Aberto', 'Laticínios', '2026-10-11');
      await createFoodViaApi({
        nome: 'Leite Fechado',
        categoriaNome: 'Laticínios',
        validadeOriginal: '2026-10-09',
      });
      await createOpenedFoodViaApi('Arroz Aberto', 'Grãos e Cereais', '2026-10-10');

      const response = await app.inject({
        method: 'GET',
        url: `/api/foods?categoriaId=${laticiniosId}&estado=ABERTO&search=lei`,
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      const { foods } = response.json<{ foods: FoodItemDto[] }>();
      expect(foods.map((f) => f.nome)).toEqual(['Leite Aberto']);
      expect(foods[0]?.categoria.id).toBe(laticiniosId);
      expect(foods[0]?.estado).toBe('ABERTO');
    });

    it('Cenário 4 (US13): deve retornar HTTP 200 com lista vazia quando a categoria não possui itens ativos', async () => {
      await createFoodViaApi({
        nome: 'Leite Desnatado',
        categoriaNome: 'Laticínios',
        validadeOriginal: '2026-10-12',
      });

      const response = await app.inject({
        method: 'GET',
        url: `/api/foods?categoriaId=${getCategoryIdByName('Congelados')}`,
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ foods: [], serverDate: FIXED_SERVER_DATE });
    });

    it('Guardrail (RI/Query): deve rejeitar categoriaId com formato inválido com HTTP 400', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/foods?categoriaId=nao-e-uuid',
        headers: { cookie: sessionCookie },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json<{ code: string }>().code).toBe('VALIDATION_ERROR');
    });
  });
});
