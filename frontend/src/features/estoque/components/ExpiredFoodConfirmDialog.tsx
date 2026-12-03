import { AlertTriangle } from 'lucide-react';

export interface ExpiredFoodConfirmDialogProps {
  isOpen: boolean;
  message: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Modal acessível de confirmação explícita quando a data limite efetiva
 * informada no cadastro já está vencida (Cenário 4 da US05, RNF03, RNF04).
 */
export function ExpiredFoodConfirmDialog({
  isOpen,
  message,
  isSubmitting = false,
  onCancel,
  onConfirm,
}: ExpiredFoodConfirmDialogProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="expired-food-dialog-title"
      aria-describedby="expired-food-dialog-description"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-amber-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800"
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 id="expired-food-dialog-title" className="text-lg font-bold text-slate-900">
              Validade já expirada
            </h2>
            <p id="expired-food-dialog-description" className="mt-1 text-sm text-slate-700">
              {message}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="cursor-pointer rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Cadastrando...' : 'Confirmar cadastro'}
          </button>
        </div>
      </div>
    </div>
  );
}
