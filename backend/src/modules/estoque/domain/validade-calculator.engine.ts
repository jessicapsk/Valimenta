import {
  addPureDays,
  diffPureDays,
  obterDataReferenciaServidor as obterDataServidor,
  parsePureDateToUtcMs,
} from '../../../shared/date/server-date.js';
import { BusinessRuleError } from '../../../shared/domain/errors.js';

export type EstadoAlimento = 'FECHADO' | 'ABERTO';

export type SituacaoValidade = 'NORMAL' | 'PROXIMO_VENCIMENTO' | 'VENCE_HOJE' | 'VENCIDO';

export interface CalcularDataLimiteEfetivaParams {
  validadeOriginal: string;
  estado: EstadoAlimento;
  dataAbertura?: string | null;
  prazoAberturaDias?: number | null;
}

export interface AvaliacaoValidadeResult {
  situacao: SituacaoValidade;
  diasRestantes: number;
  emAlerta: boolean;
}

/**
 * Motor determinístico puro de cálculo de vigência, menor data limite efetiva e
 * classificação de validade dos alimentos (Modelo C4 Níveis 3 e 4).
 *
 * Zero dependências de HTTP, Fastify, Prisma ou I/O assíncrono.
 */
export class ValidadeCalculatorEngine {
  /**
   * Obtém a data de referência atual do servidor no formato `YYYY-MM-DD` (RN16).
   */
  public obterDataReferenciaServidor(now?: Date): string {
    return obterDataServidor(now);
  }

  /**
   * Valida que a data de abertura não é posterior à data de referência do servidor (RN10, RN16).
   * Lança `BusinessRuleError` (HTTP 422 / 400 conforme mapeamento de domínio) quando futura.
   */
  public validarDataAberturaNaoFutura(dataAbertura: string, dataReferencia: string): void {
    const diff = diffPureDays(dataAbertura, dataReferencia);
    if (diff > 0) {
      throw new BusinessRuleError(
        'A data de abertura não pode ser uma data futura.',
        'FUTURE_OPENING_DATE',
        400,
      );
    }
  }

  /**
   * Calcula a data limite pós-abertura somando `prazoDias` (inteiro >= 1) sobre
   * `dataAbertura` em dias de calendário puros (RN02).
   */
  public calcularDataLimitePosAbertura(dataAbertura: string, prazoDias: number): string {
    if (!Number.isInteger(prazoDias) || prazoDias < 1) {
      throw new BusinessRuleError(
        'O prazo após abertura deve ser um número inteiro igual ou superior a 1 dia.',
        'INVALID_OPENING_SHELF_LIFE',
        400,
      );
    }

    return addPureDays(dataAbertura, prazoDias);
  }

  /**
   * Determina a Data Limite Efetiva de consumo do alimento (RN01, RN02, RN03):
   * - Se `FECHADO`: retorna `validadeOriginal`.
   * - Se `ABERTO`: retorna `min(validadeOriginal, dataAbertura + prazoAberturaDias)`.
   */
  public calcularDataLimiteEfetiva(params: CalcularDataLimiteEfetivaParams): string {
    const { validadeOriginal, estado, dataAbertura, prazoAberturaDias } = params;

    // Garante que validadeOriginal é uma data pura YYYY-MM-DD válida
    parsePureDateToUtcMs(validadeOriginal);

    if (estado === 'FECHADO') {
      return validadeOriginal;
    }

    if (!dataAbertura) {
      throw new BusinessRuleError(
        'A data de abertura é obrigatória para alimentos no estado Aberto.',
        'MISSING_OPENING_DATE',
        400,
      );
    }

    if (prazoAberturaDias === undefined || prazoAberturaDias === null) {
      throw new BusinessRuleError(
        'O prazo após abertura é obrigatório para alimentos no estado Aberto.',
        'MISSING_OPENING_SHELF_LIFE',
        400,
      );
    }

    const dataLimitePosAbertura = this.calcularDataLimitePosAbertura(
      dataAbertura,
      prazoAberturaDias,
    );

    return dataLimitePosAbertura < validadeOriginal ? dataLimitePosAbertura : validadeOriginal;
  }

  /**
   * Classifica a situação de validade e a presença de alerta ativo a partir de
   * `Delta t = dataLimiteEfetiva - dataReferencia` em dias inteiros (RN01, RN04, RN12):
   * - Delta t > 3: `NORMAL` (`emAlerta: false`)
   * - 1 <= Delta t <= 3: `PROXIMO_VENCIMENTO` (`emAlerta: true`)
   * - Delta t == 0: `VENCE_HOJE` (`emAlerta: true` — válido até o último instante do dia)
   * - Delta t < 0: `VENCIDO` (`emAlerta: false`)
   */
  public avaliarSituacaoValidade(
    dataLimiteEfetiva: string,
    dataReferencia: string,
  ): AvaliacaoValidadeResult {
    const diasRestantes = diffPureDays(dataLimiteEfetiva, dataReferencia);

    if (diasRestantes > 3) {
      return {
        situacao: 'NORMAL',
        diasRestantes,
        emAlerta: false,
      };
    }

    if (diasRestantes >= 1) {
      return {
        situacao: 'PROXIMO_VENCIMENTO',
        diasRestantes,
        emAlerta: true,
      };
    }

    if (diasRestantes === 0) {
      return {
        situacao: 'VENCE_HOJE',
        diasRestantes: 0,
        emAlerta: true,
      };
    }

    return {
      situacao: 'VENCIDO',
      diasRestantes,
      emAlerta: false,
    };
  }
}

export const validadeCalculatorEngine = new ValidadeCalculatorEngine();
