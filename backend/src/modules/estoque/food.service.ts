import { parsePureDateToUtcMs } from '../../shared/date/server-date.js';
import {
  BusinessRuleError,
  ResourceNotFoundError,
  ValidationDomainError,
} from '../../shared/domain/errors.js';
import {
  ValidadeCalculatorEngine,
  validadeCalculatorEngine,
} from './domain/validade-calculator.engine.js';
import type { FoodRecord, IFoodRepository } from './food.repository.js';
import type {
  CategoryDto,
  CorrectOpeningDateInput,
  CreateFoodInput,
  EstadoFiltro,
  FoodItemDto,
  OpenFoodInput,
  UpdateFoodInput,
} from './food.schema.js';

export interface ListCategoriesResult {
  categories: CategoryDto[];
  serverDate: string;
}

export interface ListActiveFoodsResult {
  foods: FoodItemDto[];
  serverDate: string;
}

export interface ListActiveFoodsQuery {
  estado?: EstadoFiltro;
  categoriaId?: string;
  search?: string;
}

export interface CreateFoodResult {
  food: FoodItemDto;
  serverDate: string;
}

export interface OpenFoodResult {
  openedFood: FoodItemDto;
  remainingClosedFood: FoodItemDto | null;
  serverDate: string;
}

export interface CorrectOpeningDateResult {
  food: FoodItemDto;
  serverDate: string;
}

export interface UpdateFoodResult {
  food: FoodItemDto;
  serverDate: string;
}

export class FoodService {
  private readonly foodRepository: IFoodRepository;
  private readonly calculator: ValidadeCalculatorEngine;
  private readonly serverDateProvider?: () => string;

  constructor(
    foodRepository: IFoodRepository,
    calculator: ValidadeCalculatorEngine = validadeCalculatorEngine,
    serverDateProvider?: () => string,
  ) {
    this.foodRepository = foodRepository;
    this.calculator = calculator;
    this.serverDateProvider = serverDateProvider;
  }

  private getServerDate(): string {
    if (this.serverDateProvider) {
      return this.serverDateProvider();
    }
    return this.calculator.obterDataReferenciaServidor();
  }

  private normalizeFoodName(rawName: string): string {
    return rawName.trim().replace(/\s+/g, ' ');
  }

  private validateCalendarDateOrThrow(dateStr: string, fieldLabel: string): void {
    try {
      parsePureDateToUtcMs(dateStr);
    } catch {
      throw new ValidationDomainError(
        `A ${fieldLabel} informada é inválida.`,
        'INVALID_CALENDAR_DATE',
      );
    }
  }

  private toFoodItemDto(record: FoodRecord, serverDate: string): FoodItemDto {
    const avaliacao = this.calculator.avaliarSituacaoValidade(record.dataLimiteEfetiva, serverDate);

    return {
      id: record.id,
      contaId: record.contaId,
      nome: record.nome,
      categoria: {
        id: record.categoria.id,
        nome: record.categoria.nome,
        prazoPadraoDias: record.categoria.prazoPadraoDias,
      },
      quantidade: record.quantidade,
      estado: record.estado,
      validadeOriginal: record.validadeOriginal,
      dataAbertura: record.dataAbertura,
      prazoAberturaDias: record.prazoAberturaDias,
      dataLimiteEfetiva: record.dataLimiteEfetiva,
      situacao: avaliacao.situacao,
      diasRestantes: avaliacao.diasRestantes,
      emAlerta: avaliacao.emAlerta,
      possuiMovimentacoes: record.possuiMovimentacoes ?? false,
      criadoEm: record.criadoEm.toISOString(),
      atualizadoEm: record.atualizadoEm.toISOString(),
    };
  }

  /**
   * Lista alimentos ativos (`quantidade >= 1`) da conta autenticada (RN17), combinando
   * de forma cumulativa os filtros opcionais por estado físico (RN05), categoria (RN13)
   * e busca textual parcial case-insensitive (RN06), ordenados pela menor data limite
   * efetiva com desempate alfabético case-insensitive (RN11) e classificados
   * dinamicamente com base na data oficial do servidor (RN04, RN12, RN16).
   */
  public async listActiveFoods(
    contaId: string,
    filters: ListActiveFoodsQuery = {},
  ): Promise<ListActiveFoodsResult> {
    const serverDate = this.getServerDate();
    const estado = filters.estado === 'TODOS' ? undefined : filters.estado;
    const search = filters.search?.trim() || undefined;
    const activeRecords = await this.foodRepository.listActiveByConta(contaId, {
      estado,
      categoriaId: filters.categoriaId,
      search,
    });

    const sortedRecords = [...activeRecords].sort((a, b) => {
      if (a.dataLimiteEfetiva !== b.dataLimiteEfetiva) {
        return a.dataLimiteEfetiva < b.dataLimiteEfetiva ? -1 : 1;
      }
      return a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
    });

    return {
      foods: sortedRecords.map((record) => this.toFoodItemDto(record, serverDate)),
      serverDate,
    };
  }

  public async listCategories(): Promise<ListCategoriesResult> {
    const categories = await this.foodRepository.listCategories();
    const serverDate = this.getServerDate();

    return {
      categories,
      serverDate,
    };
  }

  public async createFood(contaId: string, input: CreateFoodInput): Promise<CreateFoodResult> {
    const serverDate = this.getServerDate();
    const normalizedName = this.normalizeFoodName(input.nome);

    this.validateCalendarDateOrThrow(input.validadeOriginal, 'data de validade original');

    const category = await this.foodRepository.findCategoryById(input.categoriaId);
    if (!category) {
      throw new ResourceNotFoundError('Categoria não encontrada.', 'CATEGORY_NOT_FOUND');
    }

    let dataAbertura: string | null = null;
    let prazoAberturaDias: number | null = null;

    if (input.estado === 'ABERTO') {
      if (!input.dataAbertura) {
        throw new ValidationDomainError(
          'A data de abertura é obrigatória para alimentos no estado Aberto.',
          'MISSING_OPENING_DATE',
        );
      }

      this.validateCalendarDateOrThrow(input.dataAbertura, 'data de abertura');

      this.calculator.validarDataAberturaNaoFutura(input.dataAbertura, serverDate);

      dataAbertura = input.dataAbertura;
      prazoAberturaDias = input.prazoAberturaDias ?? category.prazoPadraoDias;
    }

    const dataLimiteEfetiva = this.calculator.calcularDataLimiteEfetiva({
      validadeOriginal: input.validadeOriginal,
      estado: input.estado,
      dataAbertura,
      prazoAberturaDias,
    });

    if (dataLimiteEfetiva < serverDate && !input.confirmarVencido) {
      throw new BusinessRuleError(
        'A data informada já está vencida. Deseja cadastrar este alimento mesmo assim?',
        'EXPIRED_CONFIRMATION_REQUIRED',
        422,
      );
    }

    const existingLot = await this.foodRepository.findMatchingActiveLot({
      contaId,
      categoriaId: category.id,
      nome: normalizedName,
      estado: input.estado,
      validadeOriginal: input.validadeOriginal,
      dataAbertura,
      dataLimiteEfetiva,
    });

    const savedRecord = existingLot
      ? await this.foodRepository.incrementLotQuantity({
          contaId,
          id: existingLot.id,
          quantidadeIncremento: input.quantidade,
        })
      : await this.foodRepository.createLot({
          contaId,
          categoriaId: category.id,
          nome: normalizedName,
          quantidade: input.quantidade,
          estado: input.estado,
          validadeOriginal: input.validadeOriginal,
          dataAbertura,
          prazoAberturaDias,
          dataLimiteEfetiva,
        });

    return {
      food: this.toFoodItemDto(savedRecord, serverDate),
      serverDate,
    };
  }

  /**
   * Registra a abertura total ou parcial de unidades de um lote fechado (US06):
   * - Verifica isolamento multi-tenant (RN17);
   * - Bloqueia alimento já aberto (RN05 — HTTP 422);
   * - Valida saldo disponível (RI03) e data de abertura não futura (RN10, RN16);
   * - Calcula a menor data limite efetiva (RN02, RN03);
   * - Em abertura parcial, divide o lote atomicamente via repositório transacional (RN08, RNF05).
   */
  public async openFood(
    contaId: string,
    foodId: string,
    input: OpenFoodInput,
  ): Promise<OpenFoodResult> {
    const serverDate = this.getServerDate();

    const food = await this.foodRepository.findByIdAndConta(foodId, contaId);
    if (!food || food.quantidade <= 0) {
      throw new ResourceNotFoundError('Alimento não encontrado.', 'FOOD_NOT_FOUND');
    }

    if (food.estado === 'ABERTO') {
      throw new BusinessRuleError('Este alimento já se encontra aberto.', 'FOOD_ALREADY_OPEN', 422);
    }

    if (input.quantidade > food.quantidade) {
      throw new ValidationDomainError(
        `A quantidade informada não pode ser superior à quantidade disponível (${food.quantidade} unidades).`,
        'QUANTITY_EXCEEDS_AVAILABLE',
      );
    }

    this.validateCalendarDateOrThrow(input.dataAbertura, 'data de abertura');
    this.calculator.validarDataAberturaNaoFutura(input.dataAbertura, serverDate);

    const novaDataLimiteEfetiva = this.calculator.calcularDataLimiteEfetiva({
      validadeOriginal: food.validadeOriginal,
      estado: 'ABERTO',
      dataAbertura: input.dataAbertura,
      prazoAberturaDias: input.prazoAberturaDias,
    });

    if (input.quantidade === food.quantidade) {
      const openedRecord = await this.foodRepository.openEntireLot({
        contaId,
        id: food.id,
        dataAbertura: input.dataAbertura,
        prazoAberturaDias: input.prazoAberturaDias,
        dataLimiteEfetiva: novaDataLimiteEfetiva,
      });

      return {
        openedFood: this.toFoodItemDto(openedRecord, serverDate),
        remainingClosedFood: null,
        serverDate,
      };
    }

    const { openedLot, remainingClosedLot } = await this.foodRepository.splitAndOpenLotAtomically({
      contaId,
      closedLotId: food.id,
      novaQuantidadeFechada: food.quantidade - input.quantidade,
      quantidadeAberta: input.quantidade,
      categoriaId: food.categoriaId,
      nome: food.nome,
      validadeOriginal: food.validadeOriginal,
      dataAbertura: input.dataAbertura,
      prazoAberturaDias: input.prazoAberturaDias,
      dataLimiteEfetiva: novaDataLimiteEfetiva,
    });

    return {
      openedFood: this.toFoodItemDto(openedLot, serverDate),
      remainingClosedFood: this.toFoodItemDto(remainingClosedLot, serverDate),
      serverDate,
    };
  }

  public async correctOpeningDate(
    contaId: string,
    foodId: string,
    input: CorrectOpeningDateInput,
  ): Promise<CorrectOpeningDateResult> {
    const serverDate = this.getServerDate();
    const food = await this.foodRepository.findByIdAndConta(foodId, contaId);

    if (!food || food.quantidade <= 0) {
      throw new ResourceNotFoundError('Alimento não encontrado.', 'FOOD_NOT_FOUND');
    }

    if (food.estado !== 'ABERTO') {
      throw new BusinessRuleError(
        'Apenas alimentos abertos permitem correção da data de abertura.',
        'FOOD_NOT_OPEN',
        422,
      );
    }

    this.validateCalendarDateOrThrow(input.dataAbertura, 'data de abertura');
    this.calculator.validarDataAberturaNaoFutura(input.dataAbertura, serverDate);

    const dataLimiteEfetiva = this.calculator.calcularDataLimiteEfetiva({
      validadeOriginal: food.validadeOriginal,
      estado: 'ABERTO',
      dataAbertura: input.dataAbertura,
      prazoAberturaDias: food.prazoAberturaDias,
    });

    const updatedFood = await this.foodRepository.updateOpeningDate({
      contaId,
      id: food.id,
      dataAbertura: input.dataAbertura,
      dataLimiteEfetiva,
    });

    return {
      food: this.toFoodItemDto(updatedFood, serverDate),
      serverDate,
    };
  }

  public async updateFood(
    contaId: string,
    foodId: string,
    input: UpdateFoodInput,
  ): Promise<UpdateFoodResult> {
    const serverDate = this.getServerDate();
    const currentFood = await this.foodRepository.findByIdAndConta(foodId, contaId);

    if (!currentFood || currentFood.quantidade <= 0) {
      throw new ResourceNotFoundError('Alimento não encontrado.', 'FOOD_NOT_FOUND');
    }

    if (currentFood.estado === 'ABERTO' && input.estado === 'FECHADO') {
      throw new BusinessRuleError(
        'Um alimento aberto não pode retornar ao estado fechado.',
        'CANNOT_REVERT_TO_CLOSED',
        422,
      );
    }

    if (input.quantidade !== currentFood.quantidade && currentFood.possuiMovimentacoes) {
      throw new BusinessRuleError(
        'A quantidade não pode ser alterada diretamente após o registro de movimentações. Utilize a opção de baixa.',
        'QUANTITY_LOCKED_BY_MOVEMENTS',
        422,
      );
    }

    this.validateCalendarDateOrThrow(input.validadeOriginal, 'data de validade original');

    const category = await this.foodRepository.findCategoryById(input.categoriaId);
    if (!category) {
      throw new ResourceNotFoundError('Categoria não encontrada.', 'CATEGORY_NOT_FOUND');
    }

    let dataAbertura: string | null = input.dataAbertura ?? null;
    let prazoAberturaDias: number | null = input.prazoAberturaDias ?? null;

    if (input.estado === 'ABERTO') {
      if (!dataAbertura) {
        throw new ValidationDomainError(
          'A data de abertura é obrigatória para alimentos no estado Aberto.',
          'MISSING_OPENING_DATE',
        );
      }

      this.validateCalendarDateOrThrow(dataAbertura, 'data de abertura');
      this.calculator.validarDataAberturaNaoFutura(dataAbertura, serverDate);

      if (prazoAberturaDias === null) {
        prazoAberturaDias =
          currentFood.estado === 'ABERTO' && currentFood.prazoAberturaDias !== null
            ? currentFood.prazoAberturaDias
            : category.prazoPadraoDias;
      }
    } else {
      dataAbertura = null;
      prazoAberturaDias = null;
    }

    const dataLimiteEfetiva = this.calculator.calcularDataLimiteEfetiva({
      validadeOriginal: input.validadeOriginal,
      estado: input.estado,
      dataAbertura,
      prazoAberturaDias,
    });

    const updatedFood = await this.foodRepository.updateFood({
      contaId,
      id: currentFood.id,
      nome: this.normalizeFoodName(input.nome),
      categoriaId: category.id,
      quantidade: input.quantidade,
      estado: input.estado,
      validadeOriginal: input.validadeOriginal,
      dataAbertura,
      prazoAberturaDias,
      dataLimiteEfetiva,
    });

    return {
      food: this.toFoodItemDto(updatedFood, serverDate),
      serverDate,
    };
  }
}
