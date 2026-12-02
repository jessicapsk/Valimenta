import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo.tsx';
import { RegisterForm } from '../features/auth/components/RegisterForm.tsx';
import { useAuth } from '../features/auth/context/AuthContext.tsx';
import type { PublicAccountDTO, RegisterAccountInput } from '../features/auth/api/auth.api.ts';

export interface RegisterPageProps {
  onAccountCreated?: (conta: PublicAccountDTO) => void;
  registerFn?: (input: RegisterAccountInput) => Promise<{ conta: PublicAccountDTO }>;
}

export function RegisterPage({ onAccountCreated, registerFn }: RegisterPageProps) {
  const navigate = useNavigate();
  const { setAuthenticatedAccount } = useAuth();

  function handleSuccess(conta: PublicAccountDTO) {
    setAuthenticatedAccount(conta);
    onAccountCreated?.(conta);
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

      <RegisterForm onSuccess={handleSuccess} registerFn={registerFn} />

      <p className="mt-6 text-center text-sm text-slate-600">
        Já possui uma conta?{' '}
        <Link
          to="/login"
          className="cursor-pointer font-semibold text-emerald-700 underline hover:text-emerald-800"
        >
          Fazer login
        </Link>
      </p>
    </main>
  );
}
