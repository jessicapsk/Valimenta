import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../../shared/database/prisma.js';
import { parsePureDateToUtcMs } from '../../shared/date/server-date.js';
import { ConflictError } from '../../shared/domain/errors.js';
import type { EstadoAlimento } from './domain/validade-calculator.engine.js';
import { mapPrismaAlimentoToFoodRecord } from './food.mapper.js';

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
  possuiMovimentacoes?: boolean;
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

export interface OpenEntireFoodLotParams {
  contaId: string;
  id: string;
  dataAbertura: string;
  prazoAberturaDias: number;
  dataLimiteEfetiva: string;
}

export interface UpdateOpeningDateParams {
  contaId: string;
  id: string;
  dataAbertura: string;
  dataLimiteEfetiva: string;
}

export interface UpdateFoodParams {
  contaId: string;
  id: string;
  nome: string;
  categoriaId: string;
  quantidade: number;
  estado: EstadoAlimento;
  validadeOriginal: string;
  dataAbertura: string | null;
  prazoAberturaDias: number | null;
  dataLimiteEfetiva: string;
}

export interface SplitAndOpenFoodLotParams {
  contaId: string;
  closedLotId: string;
  quantidadeAberta: number;
  categoriaId: string;
  nome: string;
  validadeOriginal: string;
  dataAbertura: string;
  prazoAberturaDias: number;
  dataLimiteEfetiva: string;
}

export interface SplitAndOpenFoodLotResult {
  openedLot: FoodRecord;
  remainingClosedLot: FoodRecord;
}

export interface ListActiveFoodsFilters {
  estado?: EstadoAlimento;
  categoriaId?: string;
  search?: string;
}

export interface IFoodRepository {
  listCategories(): Promise<CategoryRecord[]>;
  findCategoryById(id: string): Promise<CategoryRecord | null>;
  listActiveByConta(contaId: string, filters?: ListActiveFoodsFilters): Promise<FoodRecord[]>;
  findByIdAndConta(id: string, contaId: string): Promise<FoodRecord | null>;
  findMatchingActiveLot(params: FindMatchingFoodLotParams): Promise<FoodRecord | null>;
  createLot(params: CreateFoodLotParams): Promise<FoodRecord>;
  incrementLotQuantity(params: IncrementFoodLotQuantityParams): Promise<FoodRecord>;
  openEntireLot(params: OpenEntireFoodLotParams): Promise<FoodRecord>;
  updateOpeningDate(params: UpdateOpeningDateParams): Promise<FoodRecord>;
  updateFood(params: UpdateFoodParams): Promise<FoodRecord>;
  splitAndOpenLotAtomically(params: SplitAndOpenFoodLotParams): Promise<SplitAndOpenFoodLotResult>;
}

function fromPureDate(dateStr: string): Date {
  return new Date(parsePureDateToUtcMs(dateStr));
}

export class PrismaFoodRepository implements IFoodRepository {
  private readonly db: PrismaClient;

  constructor(db: PrismaClient = defaultPrisma) {
    this.db = db;
  }

  public async listCategories(): Promise<CategoryRecord[]> {
    return this.db.categoria.findMany({
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        prazoPadraoDias: true,
      },
    });
  }

  public async findCategoryById(id: string): Promise<CategoryRecord | null> {
    return this.db.categoria.findUnique({
      where: { id },
      select: {
        id: true,
        nome: true,
        prazoPadraoDias: true,
      },
    });
  }

  /**
   * Consulta alimentos ativos (`quantidade >= 1`) pertencentes exclusivamente à conta (RN17),
   * aplicando de forma cumulativa os predicados opcionais de estado (RN05), categoria (RN13)
   * e busca textual parcial case-insensitive (RN06), ordenando por data limite efetiva
   * ascendente no banco e incluindo a contagem de movimentações (RN11).
   */
  public async listActiveByConta(
    contaId: string,
    filters: ListActiveFoodsFilters = {},
  ): Promise<FoodRecord[]> {
    const rows = await this.db.alimento.findMany({
      where: {
        contaId,
        quantidade: { gte: 1 },
        ...(filters.estado ? { estado: filters.estado } : {}),
        ...(filters.categoriaId ? { categoriaId: filters.categoriaId } : {}),
        ...(filters.search ? { nome: { contains: filters.search, mode: 'insensitive' } } : {}),
      },
      include: {
        categoria: true,
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
      orderBy: [{ dataLimiteEfetiva: 'asc' }, { nome: 'asc' }],
    });

    return rows.map(mapPrismaAlimentoToFoodRecord);
  }

  public async findByIdAndConta(id: string, contaId: string): Promise<FoodRecord | null> {
    const found = await this.db.alimento.findFirst({
      where: {
        id,
        contaId,
      },
      include: {
        categoria: true,
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
    });

    if (!found) {
      return null;
    }

    return mapPrismaAlimentoToFoodRecord(found);
  }

  public async findMatchingActiveLot(
    params: FindMatchingFoodLotParams,
  ): Promise<FoodRecord | null> {
    const found = await this.db.alimento.findFirst({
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
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
    });

    if (!found) {
      return null;
    }

    return mapPrismaAlimentoToFoodRecord(found);
  }

  public async createLot(params: CreateFoodLotParams): Promise<FoodRecord> {
    const created = await this.db.alimento.create({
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
    const updated = await this.db.alimento.update({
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
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
    });

    return mapPrismaAlimentoToFoodRecord(updated);
  }

  public async openEntireLot(params: OpenEntireFoodLotParams): Promise<FoodRecord> {
    const updated = await this.db.alimento.update({
      where: {
        id: params.id,
        contaId: params.contaId,
      },
      data: {
        estado: 'ABERTO',
        dataAbertura: fromPureDate(params.dataAbertura),
        prazoAberturaDias: params.prazoAberturaDias,
        dataLimiteEfetiva: fromPureDate(params.dataLimiteEfetiva),
      },
      include: {
        categoria: true,
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
    });

    return mapPrismaAlimentoToFoodRecord(updated);
  }

  public async updateOpeningDate(params: UpdateOpeningDateParams): Promise<FoodRecord> {
    const updated = await this.db.alimento.update({
      where: {
        id: params.id,
        contaId: params.contaId,
      },
      data: {
        dataAbertura: fromPureDate(params.dataAbertura),
        dataLimiteEfetiva: fromPureDate(params.dataLimiteEfetiva),
      },
      include: {
        categoria: true,
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
    });

    return mapPrismaAlimentoToFoodRecord(updated);
  }

  public async updateFood(params: UpdateFoodParams): Promise<FoodRecord> {
    const updated = await this.db.alimento.update({
      where: {
        id: params.id,
        contaId: params.contaId,
      },
      data: {
        nome: params.nome,
        categoriaId: params.categoriaId,
        quantidade: params.quantidade,
        estado: params.estado,
        validadeOriginal: fromPureDate(params.validadeOriginal),
        dataAbertura: params.dataAbertura ? fromPureDate(params.dataAbertura) : null,
        prazoAberturaDias: params.prazoAberturaDias,
        dataLimiteEfetiva: fromPureDate(params.dataLimiteEfetiva),
      },
      include: {
        categoria: true,
        _count: {
          select: {
            movimentacoes: true,
          },
        },
      },
    });

    return mapPrismaAlimentoToFoodRecord(updated);
  }

  public async splitAndOpenLotAtomically(
    params: SplitAndOpenFoodLotParams,
  ): Promise<SplitAndOpenFoodLotResult> {
    return this.db.$transaction(async (tx) => {
      const decrementResult = await tx.alimento.updateMany({
        where: {
          id: params.closedLotId,
          contaId: params.contaId,
          quantidade: { gte: params.quantidadeAberta },
        },
        data: {
          quantidade: { decrement: params.quantidadeAberta },
        },
      });

      if (decrementResult.count === 0) {
        throw new ConflictError(
          'Saldo insuficiente para registrar a abertura.',
          'INSUFFICIENT_STOCK',
        );
      }

      const opened = await tx.alimento.create({
        data: {
          contaId: params.contaId,
          categoriaId: params.categoriaId,
          nome: params.nome,
          quantidade: params.quantidadeAberta,
          estado: 'ABERTO',
          validadeOriginal: fromPureDate(params.validadeOriginal),
          dataAbertura: fromPureDate(params.dataAbertura),
          prazoAberturaDias: params.prazoAberturaDias,
          dataLimiteEfetiva: fromPureDate(params.dataLimiteEfetiva),
        },
        include: {
          categoria: true,
        },
      });

      const remainingClosed = await tx.alimento.findFirst({
        where: {
          id: params.closedLotId,
          contaId: params.contaId,
        },
        include: {
          categoria: true,
          _count: {
            select: {
              movimentacoes: true,
            },
          },
        },
      });

      if (!remainingClosed) {
        throw new ConflictError(
          'Saldo insuficiente para registrar a abertura.',
          'INSUFFICIENT_STOCK',
        );
      }

      return {
        openedLot: mapPrismaAlimentoToFoodRecord(opened),
        remainingClosedLot: mapPrismaAlimentoToFoodRecord(remainingClosed),
      };
    });
  }
}
