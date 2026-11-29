import { ResourceNotFoundError, ValidationDomainError } from '../../shared/domain/errors.js';
import {
  ValidadeCalculatorEngine,
  validadeCalculatorEngine,
} from '../estoque/domain/validade-calculator.engine.js';
import type { FoodRecord, IFoodRepository } from '../estoque/food.repository.js';
import type { FoodItemDto } from '../estoque/food.schema.js';
import type { IMovementRepository, MovementRecord } from './movement.repository.js';
import type { MotivoDescarte, MovementItemDto, RegisterMovementInput } from './movement.schema.js';

export interface RegisterMovementResult {
  movement: MovementItemDto;
  updatedFood: FoodItemDto;
  isDepleted: boolean;
  serverDate: string;
}

export class MovementService {
  private readonly foodRepository: IFoodRepository;
  private readonly movementRepository: IMovementRepository;
  private readonly calculator: ValidadeCalculatorEngine;
  private readonly serverDateProvider?: () => string;

  constructor(
    foodRepository: IFoodRepository,
    movementRepository: IMovementRepository,
    calculator: ValidadeCalculatorEngine = validadeCalculatorEngine,
    serverDateProvider?: () => string,
  ) {
    this.foodRepository = foodRepository;
    this.movementRepository = movementRepository;
    this.calculator = calculator;
    this.serverDateProvider = serverDateProvider;
  }

  private getServerDate(): string {
    if (this.serverDateProvider) {
      return this.serverDateProvider();
    }
    return this.calculator.obterDataReferenciaServidor();
  }

  private toMovementDto(record: MovementRecord): MovementItemDto {
    return {
      id: record.id,
      contaId: record.contaId,
      alimentoId: record.alimentoId,
      tipo: record.tipo,
      quantidade: record.quantidade,
      dataHora: record.dataHora.toISOString(),
      motivoDescarte: record.motivoDescarte,
      descricaoOutro: record.descricaoOutro,
      nomeSnapshot: record.nomeSnapshot,
      categoriaSnapshot: record.categoriaSnapshot,
    };
  }

  private toFoodDto(record: FoodRecord, serverDate: string): FoodItemDto {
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
      possuiMovimentacoes: true,
      criadoEm: record.criadoEm.toISOString(),
      atualizadoEm: record.atualizadoEm.toISOString(),
    };
  }

  /**
   * Registra uma baixa operacional de Consumo ou Descarte (US14):
   * - Verifica isolamento multi-tenant (RN17) e saldo ativo >= 1;
   * - Valida quantidade inteira entre 1 e o saldo disponível (RI03 / Cenário 5);
   * - Em DESCARTE, exige motivoDescarte (RN09) e exige descricaoOutro quando motivo === 'OUTRO' (Cenário 3);
   * - Decrementa o saldo e persiste atomicamente a movimentação imutável com snapshot de nome e categoria (RN20, RN21, RNF05).
   */
  public async registerMovement(
    contaId: string,
    foodId: string,
    input: RegisterMovementInput,
  ): Promise<RegisterMovementResult> {
    const serverDate = this.getServerDate();

    const food = await this.foodRepository.findByIdAndConta(foodId, contaId);
    if (!food || food.quantidade <= 0) {
      throw new ResourceNotFoundError('Alimento ativo não encontrado.', 'FOOD_NOT_FOUND');
    }

    if (input.quantidade < 1 || input.quantidade > food.quantidade) {
      throw new ValidationDomainError(
        `A quantidade deve ser um número inteiro entre 1 e o total disponível (${food.quantidade}).`,
        'INVALID_MOVEMENT_QUANTITY',
      );
    }

    let motivoDescarte: MotivoDescarte | null = null;
    let descricaoOutro: string | null = null;

    if (input.tipo === 'DESCARTE') {
      if (!input.motivoDescarte) {
        throw new ValidationDomainError(
          'O motivo do descarte é obrigatório para baixas do tipo Descarte.',
          'MISSING_DISCARD_REASON',
        );
      }

      motivoDescarte = input.motivoDescarte;

      if (motivoDescarte === 'OUTRO') {
        const trimmedDesc = input.descricaoOutro?.trim() ?? '';
        if (!trimmedDesc) {
          throw new ValidationDomainError(
            "Para o motivo 'Outro', é obrigatório preencher uma descrição.",
            'MISSING_OTHER_DESCRIPTION',
          );
        }
        descricaoOutro = trimmedDesc;
      }
    }

    const novaQuantidade = food.quantidade - input.quantidade;

    const { movement, updatedFood } = await this.movementRepository.registerMovementAtomically({
      contaId,
      alimentoId: food.id,
      novaQuantidadeAlimento: novaQuantidade,
      tipo: input.tipo,
      quantidadeBaixa: input.quantidade,
      motivoDescarte,
      descricaoOutro,
      nomeSnapshot: food.nome,
      categoriaSnapshot: food.categoria.nome,
    });

    return {
      movement: this.toMovementDto(movement),
      updatedFood: this.toFoodDto(updatedFood, serverDate),
      isDepleted: updatedFood.quantidade === 0,
      serverDate,
    };
  }
}
