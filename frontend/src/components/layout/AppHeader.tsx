import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Logo } from '../Logo.tsx';
import { useAuth } from '../../features/auth/context/AuthContext.tsx';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `cursor-pointer font-medium transition-colors ${
    isActive
      ? 'text-emerald-700 underline decoration-2 underline-offset-4'
      : 'text-slate-700 hover:text-emerald-700'
  }`;

/**
 * AppHeader (US04 — Fazer logout / RN17 / RNF03 / RNF04 / RNF06):
 * Cabeçalho responsivo das telas autenticadas com ação explícita de encerramento de sessão,
 * limpeza imediata do estado em memória e substituição do histórico de navegação.
 */
export function AppHeader() {
  const { conta, logout } = useAuth();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <header className="w-full border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="order-1 flex shrink-0 items-center">
          <Logo size="sm" to="/alimentos" />
        </div>

        <div className="order-2 flex min-w-0 items-center gap-3 sm:order-3">
          {conta && (
            <span
              className="max-w-[140px] truncate text-xs font-medium text-slate-600 sm:max-w-none"
              aria-label="Conta autenticada"
            >
              {conta.email}
            </span>
          )}
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label="Sair"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus:ring-2 focus:ring-emerald-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
            <span>{isLoggingOut ? 'Saindo...' : 'Sair'}</span>
          </button>
        </div>

        <nav
          aria-label="Navegação principal"
          className="order-3 mt-2 grid w-full grid-cols-3 items-center border-t border-slate-100 pt-2 text-center text-sm sm:order-2 sm:mt-0 sm:flex sm:w-auto sm:gap-4 sm:border-0 sm:pt-0 sm:text-left"
        >
          <NavLink to="/alimentos" className={navLinkClass}>
            Despensa
          </NavLink>
          <NavLink to="/historico" className={navLinkClass}>
            Histórico
          </NavLink>
          <NavLink to="/desperdicio" className={navLinkClass}>
            Desperdício
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
