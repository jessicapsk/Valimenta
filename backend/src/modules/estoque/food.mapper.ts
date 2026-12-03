import { toPureDate } from '../../shared/date/server-date.js';
import type {
  EstadoAlimento,
  ValidadeCalculatorEngine,
} from './domain/validade-calculator.engine.js';
import type { CategoryRecord, FoodRecord } from './food.repository.js';
import type { FoodItemDto } from './food.schema.js';

export function mapPrismaAlimentoToFoodRecord(record: {
  id: string;
  contaId: string;
  categoriaId: string;
  nome: string;
  quantidade: number;
  estado: EstadoAlimento;
  validadeOriginal: Date;
  dataAbertura: Date | null;
  prazoAberturaDias: number | null;
  dataLimiteEfetiva: Date;
  criadoEm: Date;
  atualizadoEm: Date;
  categoria: CategoryRecord;
  _count?: { movimentacoes: number };
}): FoodRecord {
  return {
    id: record.id,
    contaId: record.contaId,
    categoriaId: record.categoriaId,
    nome: record.nome,
    quantidade: record.quantidade,
    estado: record.estado,
    validadeOriginal: toPureDate(record.validadeOriginal),
    dataAbertura: record.dataAbertura ? toPureDate(record.dataAbertura) : null,
    prazoAberturaDias: record.prazoAberturaDias,
    dataLimiteEfetiva: toPureDate(record.dataLimiteEfetiva),
    possuiMovimentacoes: (record._count?.movimentacoes ?? 0) > 0,
    criadoEm: record.criadoEm,
    atualizadoEm: record.atualizadoEm,
    categoria: {
      id: record.categoria.id,
      nome: record.categoria.nome,
      prazoPadraoDias: record.categoria.prazoPadraoDias,
    },
  };
}

export function toFoodItemDto(
  record: FoodRecord,
  serverDate: string,
  calculator: ValidadeCalculatorEngine,
): FoodItemDto {
  const avaliacao = calculator.avaliarSituacaoValidade(record.dataLimiteEfetiva, serverDate);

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
