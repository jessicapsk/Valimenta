import { prisma } from '../../shared/database/prisma.js';
import { formatUtcMsToPureDate, parsePureDateToUtcMs } from '../../shared/date/server-date.js';
import type { EstadoAlimento } from './domain/validade-calculator.engine.js';

export interface CategoryRecord {
  id: string;
  nome: string;
  prazoPadraoDias: number;
}

export interface FoodRecord {
  id: string;
  contaId: string;
  categoriaId: string;
  nome: string;
  quantidade: number;
  estado: EstadoAlimento;
  validadeOriginal: string;
  dataAbertura: string | null;
  prazoAberturaDias: number | null;
  dataLimiteEfetiva: string;
  criadoEm: Date;
  atualizadoEm: Date;
  categoria: CategoryRecord;
}

export interface FindMatchingFoodLotParams {
  contaId: string;
  categoriaId: string;
  nome: string;
  estado: EstadoAlimento;
  validadeOriginal: string;
  dataAbertura: string | null;
  dataLimiteEfetiva: string;
}

export interface CreateFoodLotParams {
  contaId: string;
  categoriaId: string;
  nome: string;
  quantidade: number;
  estado: EstadoAlimento;
  validadeOriginal: string;
  dataAbertura: string | null;
  prazoAberturaDias: number | null;
  dataLimiteEfetiva: string;
}

export interface IncrementFoodLotQuantityParams {
  contaId: string;
  id: string;
  quantidadeIncremento: number;
}

export interface IFoodRepository {
  listCategories(): Promise<CategoryRecord[]>;
  findCategoryById(id: string): Promise<CategoryRecord | null>;
  findMatchingActiveLot(params: FindMatchingFoodLotParams): Promise<FoodRecord | null>;
  createLot(params: CreateFoodLotParams): Promise<FoodRecord>;
  incrementLotQuantity(params: IncrementFoodLotQuantityParams): Promise<FoodRecord>;
}

function toPureDate(date: Date): string {
  return formatUtcMsToPureDate(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function fromPureDate(dateStr: string): Date {
  return new Date(parsePureDateToUtcMs(dateStr));
}

function mapPrismaAlimentoToFoodRecord(record: {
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
    criadoEm: record.criadoEm,
    atualizadoEm: record.atualizadoEm,
    categoria: {
      id: record.categoria.id,
      nome: record.categoria.nome,
      prazoPadraoDias: record.categoria.prazoPadraoDias,
    },
  };
}

export class PrismaFoodRepository implements IFoodRepository {
  public async listCategories(): Promise<CategoryRecord[]> {
    return prisma.categoria.findMany({
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        prazoPadraoDias: true,
      },
    });
  }

  public async findCategoryById(id: string): Promise<CategoryRecord | null> {
    return prisma.categoria.findUnique({
      where: { id },
      select: {
        id: true,
        nome: true,
        prazoPadraoDias: true,
      },
    });
  }

  /**
   * Busca um lote ativo (quantidade > 0) na mesma conta (RN17) que compartilhe
   * nome normalizado case-insensitive (RN06), categoria, estado, validade original,
   * data de abertura e data limite efetiva (RN07).
   */
  public async findMatchingActiveLot(
    params: FindMatchingFoodLotParams,
  ): Promise<FoodRecord | null> {
    const found = await prisma.alimento.findFirst({
      where: {
        contaId: params.contaId,
        categoriaId: params.categoriaId,
        estado: params.estado,
        quantidade: { gt: 0 },
        nome: {
          equals: params.nome,
          mode: 'insensitive',
        },
        validadeOriginal: fromPureDate(params.validadeOriginal),
        dataAbertura: params.dataAbertura ? fromPureDate(params.dataAbertura) : null,
        dataLimiteEfetiva: fromPureDate(params.dataLimiteEfetiva),
      },
      include: {
        categoria: true,
      },
    });

    if (!found) {
      return null;
    }

    return mapPrismaAlimentoToFoodRecord(found);
  }

  public async createLot(params: CreateFoodLotParams): Promise<FoodRecord> {
    const created = await prisma.alimento.create({
      data: {
        contaId: params.contaId,
        categoriaId: params.categoriaId,
        nome: params.nome,
        quantidade: params.quantidade,
        estado: params.estado,
        validadeOriginal: fromPureDate(params.validadeOriginal),
        dataAbertura: params.dataAbertura ? fromPureDate(params.dataAbertura) : null,
        prazoAberturaDias: params.prazoAberturaDias,
        dataLimiteEfetiva: fromPureDate(params.dataLimiteEfetiva),
      },
      include: {
        categoria: true,
      },
    });

    return mapPrismaAlimentoToFoodRecord(created);
  }

  public async incrementLotQuantity(params: IncrementFoodLotQuantityParams): Promise<FoodRecord> {
    const updated = await prisma.alimento.update({
      where: {
        id: params.id,
        contaId: params.contaId,
      },
      data: {
        quantidade: {
          increment: params.quantidadeIncremento,
        },
      },
      include: {
        categoria: true,
      },
    });

    return mapPrismaAlimentoToFoodRecord(updated);
  }
}
