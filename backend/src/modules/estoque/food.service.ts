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
import type { CategoryDto, CreateFoodInput, FoodItemDto } from './food.schema.js';

export interface ListCategoriesResult {
  categories: CategoryDto[];
  serverDate: string;
}

export interface CreateFoodResult {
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
      criadoEm: record.criadoEm.toISOString(),
      atualizadoEm: record.atualizadoEm.toISOString(),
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
}
