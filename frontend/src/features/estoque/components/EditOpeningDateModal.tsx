import { AlertCircle, CalendarClock, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../auth/api/auth.api.ts';
import {
  correctOpeningDate,
  type CorrectOpeningDateInput,
  type CorrectOpeningDateResponse,
  type FoodItemDTO,
} from '../api/foods.api.ts';

export interface EditOpeningDateModalProps {
  food: FoodItemDTO | null;
  serverDate: string;
  onClose: () => void;
  onSuccess?: (result: CorrectOpeningDateResponse) => void;
  correctOpeningDateFn?: (
    foodId: string,
    input: CorrectOpeningDateInput,
  ) => Promise<CorrectOpeningDateResponse>;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function EditOpeningDateModal({
  food,
  serverDate,
  onClose,
  onSuccess,
  correctOpeningDateFn = correctOpeningDate,
}: EditOpeningDateModalProps) {
  const [dataAbertura, setDataAbertura] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!food || food.estado !== 'ABERTO') {
      return;
    }
    setDataAbertura(food.dataAbertura ?? '');
    setErrorMessage(null);
    setIsSubmitting(false);
  }, [food]);

  if (!food || food.estado !== 'ABERTO') {
    return null;
  }

  const currentFood = food;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedDate = dataAbertura.trim();
    if (!trimmedDate) {
      setErrorMessage('A data de abertura é obrigatória.');
      return;
    }

    if (!ISO_DATE_REGEX.test(trimmedDate)) {
      setErrorMessage('A data de abertura deve estar no formato YYYY-MM-DD.');
      return;
    }

    if (serverDate && trimmedDate > serverDate) {
      setErrorMessage('A data de abertura não pode ser uma data futura.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await correctOpeningDateFn(currentFood.id, { dataAbertura: trimmedDate });
      onSuccess?.(result);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível corrigir a data de abertura.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-opening-date-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 id="edit-opening-date-modal-title" className="text-xl font-bold text-slate-900">
              Corrigir data de abertura
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">{currentFood.nome}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de correção de abertura"
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="edit-opening-date" className="block text-sm font-medium text-slate-800">
              Data de abertura <span aria-hidden="true">*</span>
            </label>
            <input
              id="edit-opening-date"
              name="dataAbertura"
              type="date"
              required
              max={serverDate || undefined}
              value={dataAbertura}
              onChange={(event) => setDataAbertura(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Salvando...' : 'Salvar correção'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
