import { apiRequest } from '../../../shared/api/http-client.ts';
import type { ApiErrorPayload } from '../../../shared/api/http-client.ts';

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

interface CategoriesPayload extends ApiErrorPayload {
  categories?: CategoryDTO[];
  serverDate?: string;
}

interface FoodsPayload extends ApiErrorPayload {
  foods?: FoodItemDTO[];
  serverDate?: string;
}

interface FoodPayload extends ApiErrorPayload {
  food?: FoodItemDTO;
  serverDate?: string;
}

interface OpenFoodPayload extends ApiErrorPayload {
  openedFood?: FoodItemDTO;
  remainingClosedFood?: FoodItemDTO | null;
  serverDate?: string;
}

export function fetchCategories(fetchImpl: typeof fetch = fetch): Promise<ListCategoriesResponse> {
  return apiRequest<CategoriesPayload, ListCategoriesResponse>({
    path: '/api/categories',
    fetchImpl,
    fallbackMessage: 'Não foi possível carregar as categorias.',
    fallbackCode: 'CATEGORIES_LOAD_ERROR',
    map: ({ categories, serverDate }) =>
      categories && serverDate ? { categories, serverDate } : null,
  });
}

export function fetchFoods(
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

  return apiRequest<FoodsPayload, ListFoodsResponse>({
    path: `/api/foods${queryString ? `?${queryString}` : ''}`,
    fetchImpl,
    fallbackMessage: 'Não foi possível carregar os alimentos.',
    fallbackCode: 'LIST_FOODS_ERROR',
    map: ({ foods, serverDate }) => (foods && serverDate ? { foods, serverDate } : null),
  });
}

export function createFood(
  input: CreateFoodInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreateFoodResponse> {
  return apiRequest<FoodPayload, CreateFoodResponse>({
    path: '/api/foods',
    method: 'POST',
    body: input,
    fetchImpl,
    fallbackMessage: 'Não foi possível cadastrar o alimento.',
    fallbackCode: 'CREATE_FOOD_ERROR',
    map: ({ food, serverDate }) => (food && serverDate ? { food, serverDate } : null),
  });
}

export function openFood(
  foodId: string,
  input: OpenFoodInput,
  fetchImpl: typeof fetch = fetch,
): Promise<OpenFoodResponse> {
  return apiRequest<OpenFoodPayload, OpenFoodResponse>({
    path: `/api/foods/${foodId}/open`,
    method: 'POST',
    body: input,
    fetchImpl,
    fallbackMessage: 'Não foi possível registrar a abertura do alimento.',
    fallbackCode: 'OPEN_FOOD_ERROR',
    map: ({ openedFood, remainingClosedFood, serverDate }) =>
      openedFood && serverDate
        ? {
            openedFood,
            remainingClosedFood: remainingClosedFood ?? null,
            serverDate,
          }
        : null,
  });
}

export function updateFood(
  foodId: string,
  input: UpdateFoodInput,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateFoodResponse> {
  return apiRequest<FoodPayload, UpdateFoodResponse>({
    path: `/api/foods/${foodId}`,
    method: 'PUT',
    body: input,
    fetchImpl,
    fallbackMessage: 'Não foi possível editar o alimento.',
    fallbackCode: 'UPDATE_FOOD_ERROR',
    map: ({ food, serverDate }) => (food && serverDate ? { food, serverDate } : null),
  });
}

export function correctOpeningDate(
  foodId: string,
  input: CorrectOpeningDateInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CorrectOpeningDateResponse> {
  return apiRequest<FoodPayload, CorrectOpeningDateResponse>({
    path: `/api/foods/${foodId}/opening-date`,
    method: 'PATCH',
    body: input,
    fetchImpl,
    fallbackMessage: 'Não foi possível corrigir a data de abertura.',
    fallbackCode: 'CORRECT_OPENING_DATE_ERROR',
    map: ({ food, serverDate }) => (food && serverDate ? { food, serverDate } : null),
  });
}
