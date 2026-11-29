import { ApiError } from '../../auth/api/auth.api.ts';

export type EstadoAlimento = 'FECHADO' | 'ABERTO';

export type EstadoFiltro = 'TODOS' | EstadoAlimento;

export interface FoodListFilters {
  estado?: EstadoFiltro;
  categoriaId?: string;
  search?: string;
}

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

export interface OpenFoodInput {
  quantidade: number;
  dataAbertura: string;
  prazoAberturaDias: number;
}

export interface UpdateFoodInput {
  nome: string;
  categoriaId: string;
  validadeOriginal: string;
  quantidade: number;
  estado: EstadoAlimento;
  dataAbertura: string | null;
  prazoAberturaDias: number | null;
}

export interface CorrectOpeningDateInput {
  dataAbertura: string;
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
  possuiMovimentacoes?: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ListFoodsResponse {
  foods: FoodItemDTO[];
  serverDate: string;
}

export interface CreateFoodResponse {
  food: FoodItemDTO;
  serverDate: string;
}

export interface OpenFoodResponse {
  openedFood: FoodItemDTO;
  remainingClosedFood: FoodItemDTO | null;
  serverDate: string;
}

export interface UpdateFoodResponse {
  food: FoodItemDTO;
  serverDate: string;
}

export interface CorrectOpeningDateResponse {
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

export async function fetchFoods(
  filters: FoodListFilters = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ListFoodsResponse> {
  const params = new URLSearchParams();
  if (filters.estado && filters.estado !== 'TODOS') {
    params.set('estado', filters.estado);
  }
  if (filters.categoriaId) {
    params.set('categoriaId', filters.categoriaId);
  }
  const search = filters.search?.trim();
  if (search) {
    params.set('search', search);
  }
  const queryString = params.toString();
  const response = await fetchImpl(
    `${API_BASE_URL}/api/foods${queryString ? `?${queryString}` : ''}`,
    {
      method: 'GET',
      credentials: 'include',
    },
  );

  const data = (await response.json()) as {
    foods?: FoodItemDTO[];
    serverDate?: string;
    message?: string;
    code?: string;
  };

  if (!response.ok || !data.foods || !data.serverDate) {
    throw new ApiError(
      data.message ?? 'Não foi possível carregar os alimentos.',
      response.status,
      data.code ?? 'LIST_FOODS_ERROR',
    );
  }

  return { foods: data.foods, serverDate: data.serverDate };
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

export async function openFood(
  foodId: string,
  input: OpenFoodInput,
  fetchImpl: typeof fetch = fetch,
): Promise<OpenFoodResponse> {
  const response = await fetchImpl(`${API_BASE_URL}/api/foods/${foodId}/open`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(input),
  });

  const data = (await response.json()) as {
    openedFood?: FoodItemDTO;
    remainingClosedFood?: FoodItemDTO | null;
    serverDate?: string;
    message?: string;
    code?: string;
  };

  if (!response.ok || !data.openedFood || !data.serverDate) {
    throw new ApiError(
      data.message ?? 'Não foi possível registrar a abertura do alimento.',
      response.status,
      data.code ?? 'OPEN_FOOD_ERROR',
    );
  }

  return {
    openedFood: data.openedFood,
    remainingClosedFood: data.remainingClosedFood ?? null,
    serverDate: data.serverDate,
  };
}

export async function updateFood(
  foodId: string,
  input: UpdateFoodInput,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateFoodResponse> {
  const response = await fetchImpl(`${API_BASE_URL}/api/foods/${foodId}`, {
    method: 'PUT',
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
      data.message ?? 'Não foi possível editar o alimento.',
      response.status,
      data.code ?? 'UPDATE_FOOD_ERROR',
    );
  }

  return {
    food: data.food,
    serverDate: data.serverDate,
  };
}

export async function correctOpeningDate(
  foodId: string,
  input: CorrectOpeningDateInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CorrectOpeningDateResponse> {
  const response = await fetchImpl(`${API_BASE_URL}/api/foods/${foodId}/opening-date`, {
    method: 'PATCH',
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
      data.message ?? 'Não foi possível corrigir a data de abertura.',
      response.status,
      data.code ?? 'CORRECT_OPENING_DATE_ERROR',
    );
  }

  return {
    food: data.food,
    serverDate: data.serverDate,
  };
}
