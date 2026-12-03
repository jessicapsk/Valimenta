import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo.tsx';
import { LoginForm } from '../features/auth/components/LoginForm.tsx';
import { useAuth } from '../features/auth/context/AuthContext.tsx';
import type { LoginAccountInput, PublicAccountDTO } from '../features/auth/api/auth.api.ts';

export interface LoginPageProps {
  onLoginSuccess?: (conta: PublicAccountDTO) => void;
  loginFn?: (input: LoginAccountInput) => Promise<{ conta: PublicAccountDTO }>;
}

export function LoginPage({ onLoginSuccess, loginFn }: LoginPageProps) {
  const navigate = useNavigate();
  const { setAuthenticatedAccount } = useAuth();

  function handleSuccess(conta: PublicAccountDTO) {
    setAuthenticatedAccount(conta);
    onLoginSuccess?.(conta);
    navigate('/alimentos', { replace: true });
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-8">
      <div className="flex flex-col items-center text-center">
        <Logo size="xl" to="/" className="mb-3" />
        <p className="mx-auto mb-6 max-w-sm text-center text-sm text-slate-600 sm:text-base">
          Evite desperdícios e acompanhe a validade da sua despensa
        </p>
      </div>

      <LoginForm onSuccess={handleSuccess} loginFn={loginFn} />

      <p className="mt-6 text-center text-sm text-slate-600">
        Ainda não possui uma conta?{' '}
        <Link
          to="/cadastro"
          className="cursor-pointer font-semibold text-emerald-700 underline hover:text-emerald-800"
        >
          Criar conta
        </Link>
      </p>
    </main>
  );
}
