import { ApiError } from '../../auth/api/auth.api.ts';

export type EstadoAlimento = 'FECHADO' | 'ABERTO';

export type SituacaoValidade = 'NORMAL' | 'PROXIMO_VENCIMENTO' | 'VENCE_HOJE' | 'VENCIDO';

export interface CategoryDTO {
  id: string;
  nome: string;
  prazoPadraoDias: number;
}

export interface ListCategoriesResponse {
  categories: CategoryDTO[];
  serverDate: string;
}

export interface CreateFoodInput {
  nome: string;
  categoriaId: string;
  validadeOriginal: string;
  quantidade?: number;
  estado?: EstadoAlimento;
  dataAbertura?: string | null;
  prazoAberturaDias?: number | null;
  confirmarVencido?: boolean;
}

export interface FoodItemDTO {
  id: string;
  contaId: string;
  nome: string;
  categoria: CategoryDTO;
  quantidade: number;
  estado: EstadoAlimento;
  validadeOriginal: string;
  dataAbertura: string | null;
  prazoAberturaDias: number | null;
  dataLimiteEfetiva: string;
  situacao: SituacaoValidade;
  diasRestantes: number;
  emAlerta: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export interface CreateFoodResponse {
  food: FoodItemDTO;
  serverDate: string;
}

const API_BASE_URL = 'http://localhost:3333';

export async function fetchCategories(
  fetchImpl: typeof fetch = fetch,
): Promise<ListCategoriesResponse> {
  const response = await fetchImpl(`${API_BASE_URL}/api/categories`, {
    method: 'GET',
    credentials: 'include',
  });

  const data = (await response.json()) as {
    categories?: CategoryDTO[];
    serverDate?: string;
    message?: string;
    code?: string;
  };

  if (!response.ok || !data.categories || !data.serverDate) {
    throw new ApiError(
      data.message ?? 'Não foi possível carregar as categorias.',
      response.status,
      data.code ?? 'CATEGORIES_LOAD_ERROR',
    );
  }

  return {
    categories: data.categories,
    serverDate: data.serverDate,
  };
}

export async function createFood(
  input: CreateFoodInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreateFoodResponse> {
  const response = await fetchImpl(`${API_BASE_URL}/api/foods`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(input),
  });

  const data = (await response.json()) as {
    food?: FoodItemDTO;
    serverDate?: string;
    message?: string;
    code?: string;
  };

  if (!response.ok || !data.food || !data.serverDate) {
    throw new ApiError(
      data.message ?? 'Não foi possível cadastrar o alimento.',
      response.status,
      data.code ?? 'CREATE_FOOD_ERROR',
    );
  }

  return {
    food: data.food,
    serverDate: data.serverDate,
  };
}
