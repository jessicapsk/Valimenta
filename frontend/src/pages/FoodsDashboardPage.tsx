import { AlertCircle, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../features/auth/api/auth.api.ts';
import type {
  RegisterMovementInput,
  RegisterMovementResponse,
} from '../features/baixas/api/movements.api.ts';
import { RegisterMovementModal } from '../features/baixas/components/RegisterMovementModal.tsx';
import {
  correctOpeningDate,
  fetchCategories,
  fetchFoods,
  type CategoryDTO,
  type CorrectOpeningDateInput,
  type CorrectOpeningDateResponse,
  type EstadoFiltro,
  type FoodItemDTO,
  type ListCategoriesResponse,
  type ListFoodsResponse,
  type OpenFoodInput,
  type OpenFoodResponse,
  type UpdateFoodInput,
  type UpdateFoodResponse,
  updateFood,
} from '../features/estoque/api/foods.api.ts';
import { CreateFoodModal } from '../features/estoque/components/CreateFoodModal.tsx';
import { EditFoodModal } from '../features/estoque/components/EditFoodModal.tsx';
import { EditOpeningDateModal } from '../features/estoque/components/EditOpeningDateModal.tsx';
import { FoodCard } from '../features/estoque/components/FoodCard.tsx';
import { FoodFiltersBar } from '../features/estoque/components/FoodFiltersBar.tsx';
import { OpenFoodModal } from '../features/estoque/components/OpenFoodModal.tsx';

export interface FoodFilters {
  estado: EstadoFiltro;
  categoriaId: string;
  search: string;
}

export interface FoodsDashboardPageProps {
  initialFoods?: FoodItemDTO[];
  initialCategories?: CategoryDTO[];
  initialServerDate?: string;
  fetchFoodsFn?: (filters: FoodFilters) => Promise<ListFoodsResponse>;
  openFoodFn?: (foodId: string, input: OpenFoodInput) => Promise<OpenFoodResponse>;
  correctOpeningDateFn?: (
    foodId: string,
    input: CorrectOpeningDateInput,
  ) => Promise<CorrectOpeningDateResponse>;
  fetchCategoriesFn?: () => Promise<ListCategoriesResponse>;
  registerMovementFn?: (
    foodId: string,
    input: RegisterMovementInput,
  ) => Promise<RegisterMovementResponse>;
  updateFoodFn?: (foodId: string, input: UpdateFoodInput) => Promise<UpdateFoodResponse>;
}

function getEmptyMessage({ estado, categoriaId, search }: FoodFilters): string {
  if (search.trim()) {
    return 'Nenhum alimento encontrado para o termo pesquisado.';
  }
  if (categoriaId) {
    return 'Nenhum alimento cadastrado nesta categoria.';
  }
  if (estado === 'ABERTO') {
    return 'Não há alimentos abertos no momento.';
  }
  if (estado === 'FECHADO') {
    return 'Não há alimentos fechados no momento.';
  }
  return 'Nenhum alimento cadastrado no momento.';
}

/**
 * Painel principal (US10/US11/US12/US13): exibe os alimentos ativos na ordem
 * entregue pelo servidor (RN11), com filtros de estado (RN05), categoria (RN13)
 * e busca textual normalizada (RN06), badges acessíveis (RN04, RN12, RNF03)
 * e estados vazios contextuais.
 */
export function FoodsDashboardPage({
  initialFoods,
  initialCategories,
  initialServerDate = '',
  fetchFoodsFn = fetchFoods,
  openFoodFn,
  correctOpeningDateFn = correctOpeningDate,
  fetchCategoriesFn = fetchCategories,
  registerMovementFn,
  updateFoodFn = updateFood,
}: FoodsDashboardPageProps) {
  const [foods, setFoods] = useState<FoodItemDTO[]>(initialFoods ?? []);
  const [categories, setCategories] = useState<CategoryDTO[]>(initialCategories ?? []);
  const [serverDate, setServerDate] = useState<string>(initialServerDate);
  const [filters, setFilters] = useState<FoodFilters>({
    estado: 'TODOS',
    categoriaId: '',
    search: '',
  });
  const [isLoading, setIsLoading] = useState<boolean>(initialFoods === undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [foodToOpen, setFoodToOpen] = useState<FoodItemDTO | null>(null);
  const [foodToCorrectOpeningDate, setFoodToCorrectOpeningDate] = useState<FoodItemDTO | null>(
    null,
  );
  const [foodToEdit, setFoodToEdit] = useState<FoodItemDTO | null>(null);
  const [foodToMove, setFoodToMove] = useState<FoodItemDTO | null>(null);

  const { estado, categoriaId, search } = filters;
  const normalizedSearch = search.trim().toLowerCase();
  const visibleFoods = foods.filter(
    (food) =>
      (estado === 'TODOS' || food.estado === estado) &&
      (!categoriaId || food.categoria.id === categoriaId) &&
      (!normalizedSearch || food.nome.toLowerCase().includes(normalizedSearch)),
  );

  useEffect(() => {
    if (initialFoods !== undefined) {
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setLoadError(null);

    fetchFoodsFn(filters)
      .then((res) => {
        if (!isMounted) {
          return;
        }
        setFoods(res.foods);
        setServerDate(res.serverDate);
      })
      .catch((err: unknown) => {
        if (!isMounted) {
          return;
        }
        setFoods([]);
        setLoadError(
          err instanceof ApiError ? err.message : 'Não foi possível carregar os alimentos.',
        );
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [initialFoods, fetchFoodsFn, filters.estado, filters.categoriaId, filters.search]);

  useEffect(() => {
    if (initialCategories !== undefined) {
      return;
    }

    let isMounted = true;
    fetchCategoriesFn()
      .then((res) => {
        if (isMounted) {
          setCategories(res.categories);
        }
      })
      .catch(() => {
        if (isMounted) {
          setCategories([]);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [initialCategories, fetchCategoriesFn]);

  const handleEstadoChange = useCallback((nextEstado: EstadoFiltro) => {
    setFilters((prev) => ({ ...prev, estado: nextEstado }));
  }, []);

  const handleCategoriaChange = useCallback((nextCategoriaId: string) => {
    setFilters((prev) => ({ ...prev, categoriaId: nextCategoriaId }));
  }, []);

  const handleSearchChange = useCallback((nextSearch: string) => {
    setFilters((prev) => ({ ...prev, search: nextSearch }));
  }, []);

  function handleCreateSuccess(createdFood: FoodItemDTO, nextServerDate: string): void {
    setServerDate(nextServerDate);
    setFoods((prev) => {
      const exists = prev.some((item) => item.id === createdFood.id);
      if (exists) {
        return prev.map((item) => (item.id === createdFood.id ? createdFood : item));
      }
      return [...prev, createdFood];
    });
  }

  function handleOpenSuccess(result: OpenFoodResponse): void {
    setServerDate(result.serverDate);
    setFoods((prev) => {
      if (!result.remainingClosedFood) {
        return prev.map((item) => (item.id === result.openedFood.id ? result.openedFood : item));
      }

      const updated = prev.map((item) =>
        item.id === result.remainingClosedFood?.id ? result.remainingClosedFood : item,
      );
      return [...updated, result.openedFood];
    });
  }

  function handleCorrectOpeningDateSuccess(result: CorrectOpeningDateResponse): void {
    setServerDate(result.serverDate);
    setFoods((prev) => prev.map((item) => (item.id === result.food.id ? result.food : item)));
  }

  function handleUpdateFoodSuccess(result: UpdateFoodResponse): void {
    setServerDate(result.serverDate);
    setFoods((prev) => prev.map((item) => (item.id === result.food.id ? result.food : item)));
  }

  function handleMovementSuccess(result: RegisterMovementResponse): void {
    setServerDate(result.serverDate);
    setFoods((prev) => {
      if (result.isDepleted || result.updatedFood.quantidade <= 0) {
        return prev.filter((item) => item.id !== result.updatedFood.id);
      }
      return prev.map((item) => (item.id === result.updatedFood.id ? result.updatedFood : item));
    });
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col items-center justify-center p-6">
      <div className="flex w-full flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Minha Despensa</h1>
        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Cadastrar alimento</span>
        </button>
      </div>

      <FoodFiltersBar
        estado={estado}
        categoriaId={categoriaId}
        categorias={categories}
        search={search}
        onEstadoChange={handleEstadoChange}
        onCategoriaChange={handleCategoriaChange}
        onSearchChange={handleSearchChange}
      />

      {loadError && (
        <div
          role="alert"
          className="mt-6 flex w-full items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading ? (
        <p role="status" className="mt-6 text-sm text-slate-600">
          Carregando alimentos...
        </p>
      ) : visibleFoods.length === 0 && !loadError ? (
        <div
          role="status"
          className="mt-6 w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center"
        >
          <p className="text-sm text-slate-700">{getEmptyMessage(filters)}</p>
          {estado === 'TODOS' && !categoriaId && !normalizedSearch && (
            <p className="mt-1 text-xs text-slate-500">
              Cadastre o primeiro alimento para acompanhar a validade.
            </p>
          )}
        </div>
      ) : (
        <ul className="mt-6 w-full space-y-2">
          {visibleFoods.map((item) => (
            <FoodCard
              key={item.id}
              food={item}
              onEdit={setFoodToEdit}
              onRegisterOpening={setFoodToOpen}
              onCorrectOpeningDate={setFoodToCorrectOpeningDate}
              onRegisterMovement={setFoodToMove}
            />
          ))}
        </ul>
      )}

      <CreateFoodModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={handleCreateSuccess}
        fetchCategoriesFn={fetchCategoriesFn}
      />

      <OpenFoodModal
        food={foodToOpen}
        serverDate={serverDate}
        onClose={() => setFoodToOpen(null)}
        onSuccess={handleOpenSuccess}
        openFoodFn={openFoodFn}
        fetchCategoriesFn={fetchCategoriesFn}
      />

      <EditFoodModal
        food={foodToEdit}
        serverDate={serverDate}
        categories={categories}
        onClose={() => setFoodToEdit(null)}
        onSuccess={handleUpdateFoodSuccess}
        updateFoodFn={updateFoodFn}
      />

      <EditOpeningDateModal
        food={foodToCorrectOpeningDate}
        serverDate={serverDate}
        onClose={() => setFoodToCorrectOpeningDate(null)}
        onSuccess={handleCorrectOpeningDateSuccess}
        correctOpeningDateFn={correctOpeningDateFn}
      />

      <RegisterMovementModal
        food={foodToMove}
        onClose={() => setFoodToMove(null)}
        onSuccess={handleMovementSuccess}
        registerMovementFn={registerMovementFn}
      />
    </main>
  );
}
