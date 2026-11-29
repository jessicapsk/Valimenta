import { ArrowDownCircle, PackageOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { BrowserRouter, Link, Outlet, Route, Routes } from 'react-router-dom';
import { AppHeader } from './components/layout/AppHeader.tsx';
import { ProtectedRoute } from './features/auth/components/ProtectedRoute.tsx';
import { AuthProvider } from './features/auth/context/AuthContext.tsx';
import type {
  RegisterMovementInput,
  RegisterMovementResponse,
} from './features/baixas/api/movements.api.ts';
import { RegisterMovementModal } from './features/baixas/components/RegisterMovementModal.tsx';
import type {
  FoodItemDTO,
  ListCategoriesResponse,
  OpenFoodInput,
  OpenFoodResponse,
} from './features/estoque/api/foods.api.ts';
import { CreateFoodModal } from './features/estoque/components/CreateFoodModal.tsx';
import { OpenFoodModal } from './features/estoque/components/OpenFoodModal.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';

function HomeRedirectView() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center p-4">
      <h1 className="text-2xl font-bold text-slate-900">Valimenta</h1>
      <p className="mt-2 text-sm text-slate-600">
        Sistema de Controle Doméstico de Validade de Alimentos
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          to="/login"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
        >
          Entrar
        </Link>
        <Link
          to="/cadastro"
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Criar conta
        </Link>
      </div>
    </main>
  );
}

function AuthenticatedShell() {
  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader />
      <Outlet />
    </div>
  );
}

export interface FoodsInventoryPreviewProps {
  initialFoods?: FoodItemDTO[];
  initialServerDate?: string;
  openFoodFn?: (foodId: string, input: OpenFoodInput) => Promise<OpenFoodResponse>;
  fetchCategoriesFn?: () => Promise<ListCategoriesResponse>;
  registerMovementFn?: (
    foodId: string,
    input: RegisterMovementInput,
  ) => Promise<RegisterMovementResponse>;
}

export function FoodsEmptyPlaceholderView({
  initialFoods = [],
  initialServerDate = '',
  openFoodFn,
  fetchCategoriesFn,
  registerMovementFn,
}: FoodsInventoryPreviewProps) {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createdFoods, setCreatedFoods] = useState<FoodItemDTO[]>(initialFoods);
  const [serverDate, setServerDate] = useState<string>(initialServerDate);
  const [foodToOpen, setFoodToOpen] = useState<FoodItemDTO | null>(null);
  const [foodToMove, setFoodToMove] = useState<FoodItemDTO | null>(null);

  function handleCreateSuccess(createdFood: FoodItemDTO, nextServerDate: string): void {
    setServerDate(nextServerDate);
    setCreatedFoods((prev) => {
      const exists = prev.some((item) => item.id === createdFood.id);
      if (exists) {
        return prev.map((item) => (item.id === createdFood.id ? createdFood : item));
      }
      return [...prev, createdFood];
    });
  }

  function handleOpenSuccess(result: OpenFoodResponse): void {
    setServerDate(result.serverDate);
    setCreatedFoods((prev) => {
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
    setCreatedFoods((prev) => {
      // Cenário 4 da US14 / RN20: Baixa total remove imediatamente o item da lista de alimentos ativos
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

      {createdFoods.length === 0 ? (
        <p className="mt-6 text-sm text-slate-600">Nenhum alimento cadastrado no momento.</p>
      ) : (
        <ul className="mt-6 w-full space-y-2">
          {createdFoods.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-800"
            >
              <div>
                <span className="font-semibold">{item.nome}</span>
                <span className="ml-2 text-slate-600">
                  • Qtd: {item.quantidade} • {item.estado === 'FECHADO' ? 'Fechado' : 'Aberto'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {item.estado === 'FECHADO' && (
                  <button
                    type="button"
                    onClick={() => setFoodToOpen(item)}
                    aria-label={`Registrar abertura de ${item.nome}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <PackageOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Registrar Abertura</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setFoodToMove(item)}
                  aria-label={`Registrar baixa de ${item.nome}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500"
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Registrar Baixa</span>
                </button>
              </div>
            </li>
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

function HistoryPlaceholderView() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col items-center justify-center p-6">
      <h1 className="text-2xl font-bold text-slate-900">Histórico de Movimentações</h1>
    </main>
  );
}

function WastePlaceholderView() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col items-center justify-center p-6">
      <h1 className="text-2xl font-bold text-slate-900">Painel de Desperdício</h1>
    </main>
  );
}

export function App() {
  return (
    <AuthProvider skipInitialCheck>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirectView />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/cadastro" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AuthenticatedShell />}>
              <Route path="/alimentos" element={<FoodsEmptyPlaceholderView />} />
              <Route path="/historico" element={<HistoryPlaceholderView />} />
              <Route path="/desperdicio" element={<WastePlaceholderView />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
