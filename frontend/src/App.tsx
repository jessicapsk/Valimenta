import { Plus } from 'lucide-react';
import { useState } from 'react';
import { BrowserRouter, Link, Outlet, Route, Routes } from 'react-router-dom';
import { AppHeader } from './components/layout/AppHeader.tsx';
import { ProtectedRoute } from './features/auth/components/ProtectedRoute.tsx';
import { AuthProvider } from './features/auth/context/AuthContext.tsx';
import type { FoodItemDTO } from './features/estoque/api/foods.api.ts';
import { CreateFoodModal } from './features/estoque/components/CreateFoodModal.tsx';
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

function FoodsEmptyPlaceholderView() {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createdFoods, setCreatedFoods] = useState<FoodItemDTO[]>([]);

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
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-800"
            >
              <span className="font-semibold">{item.nome}</span>
              <span>Qtd: {item.quantidade}</span>
            </li>
          ))}
        </ul>
      )}

      <CreateFoodModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={(food) => setCreatedFoods((prev) => [...prev, food])}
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
