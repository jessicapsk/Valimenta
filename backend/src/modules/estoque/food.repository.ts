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
  novaQuantidadeFechada: number;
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
   * Consulta alimentos ativos (`quantidade >= 1`) pertencentes exclusivamente à conta (RN17),
   * aplicando de forma cumulativa os predicados opcionais de estado (RN05), categoria (RN13)
   * e busca textual parcial case-insensitive (RN06), ordenando por data limite efetiva
   * ascendente no banco e incluindo a contagem de movimentações (RN11).
   */
  public async listActiveByConta(
    contaId: string,
    filters: ListActiveFoodsFilters = {},
  ): Promise<FoodRecord[]> {
    const rows = await prisma.alimento.findMany({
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
    const found = await prisma.alimento.findFirst({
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
    const updated = await prisma.alimento.update({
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
    const updated = await prisma.alimento.update({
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
    const updated = await prisma.alimento.update({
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
    return prisma.$transaction(async (tx) => {
      const remainingClosed = await tx.alimento.update({
        where: {
          id: params.closedLotId,
          contaId: params.contaId,
        },
        data: {
          quantidade: params.novaQuantidadeFechada,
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

      return {
        openedLot: mapPrismaAlimentoToFoodRecord(opened),
        remainingClosedLot: mapPrismaAlimentoToFoodRecord(remainingClosed),
      };
    });
  }
}
