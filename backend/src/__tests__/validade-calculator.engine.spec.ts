import { describe, expect, it } from 'vitest';
import {
  addPureDays,
  diffPureDays,
  formatUtcMsToPureDate,
  obterDataReferenciaServidor,
  parsePureDateToUtcMs,
} from '../shared/date/server-date.js';
import { ValidationDomainError } from '../shared/domain/errors.js';
import {
  ValidadeCalculatorEngine,
  validadeCalculatorEngine,
} from '../modules/estoque/domain/validade-calculator.engine.js';

describe('ValidadeCalculatorEngine & Pure Server Date (RN01 a RN04, RN10, RN12, RN16)', () => {
  const engine = new ValidadeCalculatorEngine();

  describe('1. Referência Temporal do Servidor e Datas Puras (RN16)', () => {
    it('deve retornar a data de referência do servidor no formato estrito YYYY-MM-DD', () => {
      const fixedNow = new Date(Date.UTC(2026, 9, 8, 23, 59, 59)); // 2026-10-08T23:59:59Z
      expect(engine.obterDataReferenciaServidor(fixedNow)).toBe('2026-10-08');
      expect(obterDataReferenciaServidor(fixedNow)).toBe('2026-10-08');

      const currentServerDate = engine.obterDataReferenciaServidor();
      expect(currentServerDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('deve rejeitar formatos de data inválidos ou datas inexistentes no calendário', () => {
      expect(() => parsePureDateToUtcMs('08/10/2026')).toThrow('Formato de data inválido');
      expect(() => parsePureDateToUtcMs('2026-13-01')).toThrow('Data de calendário inexistente');
      expect(() => parsePureDateToUtcMs('2026-02-29')).toThrow('Data de calendário inexistente');
      // 2024 é ano bissexto
      expect(formatUtcMsToPureDate(parsePureDateToUtcMs('2024-02-29'))).toBe('2024-02-29');
    });

    it('deve calcular diferença e adição de dias puros em viradas de mês, ano e ano bissexto sem desvio de fuso', () => {
      expect(addPureDays('2026-01-30', 5)).toBe('2026-02-04');
      expect(addPureDays('2026-12-29', 5)).toBe('2027-01-03');
      expect(addPureDays('2024-02-27', 3)).toBe('2024-03-01'); // 2024 bissexto (29 dias em fev)
      expect(addPureDays('2026-02-27', 3)).toBe('2026-03-02'); // 2026 não-bissexto (28 dias em fev)
      expect(diffPureDays('2026-03-02', '2026-02-27')).toBe(3);
    });
  });

  describe('2. Validação de Data de Abertura Não Futura (RN10, RN16)', () => {
    it('deve permitir data de abertura igual ou anterior à data de referência do servidor', () => {
      expect(() => engine.validarDataAberturaNaoFutura('2026-10-08', '2026-10-08')).not.toThrow();

      expect(() => engine.validarDataAberturaNaoFutura('2026-10-05', '2026-10-08')).not.toThrow();
    });

    it('deve bloquear data de abertura futura com ValidationDomainError e mensagem oficial da RN10', () => {
      expect(() => engine.validarDataAberturaNaoFutura('2026-10-09', '2026-10-08')).toThrowError(
        ValidationDomainError,
      );

      expect(() => engine.validarDataAberturaNaoFutura('2026-10-09', '2026-10-08')).toThrow(
        'A data de abertura não pode ser uma data futura.',
      );
    });
  });

  describe('3. Cálculo de Data Limite Pós-Abertura e Menor Data Limite Efetiva (RN01, RN02, RN03)', () => {
    it('deve somar prazoDias inteiros sobre dataAbertura (RN02)', () => {
      expect(engine.calcularDataLimitePosAbertura('2026-10-08', 3)).toBe('2026-10-11');
      expect(engine.calcularDataLimitePosAbertura('2026-10-08', 7)).toBe('2026-10-15');
    });

    it('deve rejeitar prazoDias menor que 1 ou decimal em calcularDataLimitePosAbertura', () => {
      expect(() => engine.calcularDataLimitePosAbertura('2026-10-08', 0)).toThrowError(
        ValidationDomainError,
      );
      expect(() => engine.calcularDataLimitePosAbertura('2026-10-08', -2)).toThrowError(
        ValidationDomainError,
      );
      expect(() => engine.calcularDataLimitePosAbertura('2026-10-08', 1.5)).toThrowError(
        ValidationDomainError,
      );
    });

    it('deve retornar a validadeOriginal quando o alimento está FECHADO (RN01)', () => {
      const efetiva = engine.calcularDataLimiteEfetiva({
        validadeOriginal: '2026-11-20',
        estado: 'FECHADO',
      });

      expect(efetiva).toBe('2026-11-20');
    });

    it('deve retornar a data limite pós-abertura quando o item está ABERTO e pós-abertura < validadeOriginal (RN02, RN03)', () => {
      // Leite aberto em 2026-10-08 com 3 dias de prazo -> 2026-10-11 < validadeOriginal 2026-12-15
      const efetiva = engine.calcularDataLimiteEfetiva({
        validadeOriginal: '2026-12-15',
        estado: 'ABERTO',
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 3,
      });

      expect(efetiva).toBe('2026-10-11');
    });

    it('deve prevalecer a validadeOriginal quando o item está ABERTO e validadeOriginal < dataLimitePosAbertura (RN03)', () => {
      // Molho aberto em 2026-10-08 com 7 dias de prazo (2026-10-15), mas validade original é 2026-10-10
      const efetiva = engine.calcularDataLimiteEfetiva({
        validadeOriginal: '2026-10-10',
        estado: 'ABERTO',
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      });

      expect(efetiva).toBe('2026-10-10');
    });

    it('deve exigir dataAbertura e prazoAberturaDias quando estado === ABERTO', () => {
      expect(() =>
        engine.calcularDataLimiteEfetiva({
          validadeOriginal: '2026-10-20',
          estado: 'ABERTO',
          dataAbertura: null,
          prazoAberturaDias: 3,
        }),
      ).toThrow('A data de abertura é obrigatória');

      expect(() =>
        engine.calcularDataLimiteEfetiva({
          validadeOriginal: '2026-10-20',
          estado: 'ABERTO',
          dataAbertura: '2026-10-08',
          prazoAberturaDias: null,
        }),
      ).toThrow('O prazo após abertura é obrigatório');
    });
  });

  describe('4. Classificação de Situação da Validade e Alertas nas Fronteiras (RN01, RN04, RN12)', () => {
    const dataReferencia = '2026-10-08';

    it('Delta t = 4 (> 3 dias): deve classificar como NORMAL e sem alerta (RN04, RN12)', () => {
      const resultado = validadeCalculatorEngine.avaliarSituacaoValidade(
        '2026-10-12',
        dataReferencia,
      );

      expect(resultado).toEqual({
        situacao: 'NORMAL',
        diasRestantes: 4,
        emAlerta: false,
      });
    });

    it('Delta t = 3 (fronteira superior de alerta): deve classificar como PROXIMO_VENCIMENTO e emAlerta = true (RN04, RN12)', () => {
      const resultado = validadeCalculatorEngine.avaliarSituacaoValidade(
        '2026-10-11',
        dataReferencia,
      );

      expect(resultado).toEqual({
        situacao: 'PROXIMO_VENCIMENTO',
        diasRestantes: 3,
        emAlerta: true,
      });
    });

    it('Delta t = 2: deve classificar como PROXIMO_VENCIMENTO e emAlerta = true (RN04, RN12)', () => {
      const resultado = validadeCalculatorEngine.avaliarSituacaoValidade(
        '2026-10-10',
        dataReferencia,
      );

      expect(resultado).toEqual({
        situacao: 'PROXIMO_VENCIMENTO',
        diasRestantes: 2,
        emAlerta: true,
      });
    });

    it('Delta t = 1 (fronteira inferior de próximo do vencimento): deve classificar como PROXIMO_VENCIMENTO e emAlerta = true (RN04, RN12)', () => {
      const resultado = validadeCalculatorEngine.avaliarSituacaoValidade(
        '2026-10-09',
        dataReferencia,
      );

      expect(resultado).toEqual({
        situacao: 'PROXIMO_VENCIMENTO',
        diasRestantes: 1,
        emAlerta: true,
      });
    });

    it('Delta t = 0 (dia do vencimento): deve classificar como VENCE_HOJE e emAlerta = true, permanecendo válido até o último instante do dia (RN01, RN04, RN12)', () => {
      const resultado = validadeCalculatorEngine.avaliarSituacaoValidade(
        '2026-10-08',
        dataReferencia,
      );

      expect(resultado).toEqual({
        situacao: 'VENCE_HOJE',
        diasRestantes: 0,
        emAlerta: true,
      });
    });

    it('Delta t = -1 (dia seguinte ao vencimento): deve classificar como VENCIDO e emAlerta = false (RN01, RN04, RN12)', () => {
      const resultado = validadeCalculatorEngine.avaliarSituacaoValidade(
        '2026-10-07',
        dataReferencia,
      );

      expect(resultado).toEqual({
        situacao: 'VENCIDO',
        diasRestantes: -1,
        emAlerta: false,
      });
    });
  });
});
