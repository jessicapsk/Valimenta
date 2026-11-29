import { AlertCircle, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError } from '../features/auth/api/auth.api.ts';
import type {
  RegisterMovementInput,
  RegisterMovementResponse,
} from '../features/baixas/api/movements.api.ts';
import { RegisterMovementModal } from '../features/baixas/components/RegisterMovementModal.tsx';
import {
  fetchFoods,
  type FoodItemDTO,
  type ListCategoriesResponse,
  type ListFoodsResponse,
  type OpenFoodInput,
  type OpenFoodResponse,
} from '../features/estoque/api/foods.api.ts';
import { CreateFoodModal } from '../features/estoque/components/CreateFoodModal.tsx';
import { FoodCard } from '../features/estoque/components/FoodCard.tsx';
import { OpenFoodModal } from '../features/estoque/components/OpenFoodModal.tsx';

export interface FoodsDashboardPageProps {
  initialFoods?: FoodItemDTO[];
  initialServerDate?: string;
  fetchFoodsFn?: () => Promise<ListFoodsResponse>;
  openFoodFn?: (foodId: string, input: OpenFoodInput) => Promise<OpenFoodResponse>;
  fetchCategoriesFn?: () => Promise<ListCategoriesResponse>;
  registerMovementFn?: (
    foodId: string,
    input: RegisterMovementInput,
  ) => Promise<RegisterMovementResponse>;
}

/**
 * Painel principal (US10): exibe os alimentos ativos na ordem entregue pelo servidor
 * (RN11), com badges acessíveis (RN04, RN12, RNF03) e estado vazio amigável.
 */
export function FoodsDashboardPage({
  initialFoods,
  initialServerDate = '',
  fetchFoodsFn = fetchFoods,
  openFoodFn,
  fetchCategoriesFn,
  registerMovementFn,
}: FoodsDashboardPageProps) {
  const [foods, setFoods] = useState<FoodItemDTO[]>(initialFoods ?? []);
  const [serverDate, setServerDate] = useState<string>(initialServerDate);
  const [isLoading, setIsLoading] = useState<boolean>(initialFoods === undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [foodToOpen, setFoodToOpen] = useState<FoodItemDTO | null>(null);
  const [foodToMove, setFoodToMove] = useState<FoodItemDTO | null>(null);

  useEffect(() => {
    if (initialFoods !== undefined) {
      return;
    }

    let isMounted = true;
    fetchFoodsFn()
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
  }, [initialFoods, fetchFoodsFn]);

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
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Cadastrar alimento</span>
        </button>
      </div>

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
      ) : foods.length === 0 && !loadError ? (
        <div
          role="status"
          className="mt-6 w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center"
        >
          <p className="text-sm text-slate-700">Nenhum alimento cadastrado no momento.</p>
          <p className="mt-1 text-xs text-slate-500">
            Cadastre o primeiro alimento para acompanhar a validade.
          </p>
        </div>
      ) : (
        <ul className="mt-6 w-full space-y-2">
          {foods.map((item) => (
            <FoodCard
              key={item.id}
              food={item}
              onRegisterOpening={setFoodToOpen}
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

      <RegisterMovementModal
        food={foodToMove}
        onClose={() => setFoodToMove(null)}
        onSuccess={handleMovementSuccess}
        registerMovementFn={registerMovementFn}
      />
    </main>
  );
}
