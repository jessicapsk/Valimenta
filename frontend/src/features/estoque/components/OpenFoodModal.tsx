import { AlertCircle, CalendarClock, PackageOpen, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../auth/api/auth.api.ts';
import {
  fetchCategories,
  openFood,
  type FoodItemDTO,
  type ListCategoriesResponse,
  type OpenFoodInput,
  type OpenFoodResponse,
} from '../api/foods.api.ts';

export interface OpenFoodModalProps {
  food: FoodItemDTO | null;
  serverDate: string;
  onClose: () => void;
  onSuccess?: (result: OpenFoodResponse) => void;
  openFoodFn?: (foodId: string, input: OpenFoodInput) => Promise<OpenFoodResponse>;
  fetchCategoriesFn?: () => Promise<ListCategoriesResponse>;
}

const MILLISECONDS_PER_DAY = 86_400_000;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formata uma string pura `YYYY-MM-DD` para `DD/MM/AAAA` apenas para exibição visual
 * no resumo prévio antes da confirmação (sem criar Date local sujeito a timezone).
 */
function formatPureDateBr(isoDate: string): string {
  if (!ISO_DATE_REGEX.test(isoDate)) {
    return isoDate;
  }
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Calcula exclusivamente para exibição prévia no modal (conforme Cenários 1 e 2 da US06)
 * a data limite pós-abertura e a menor data limite efetiva em UTC puro.
 * A gravação e classificação oficiais continuam vindo do servidor em `POST /api/foods/:id/open`.
 */
function computePreviewDates(
  validadeOriginal: string,
  dataAbertura: string,
  prazoDias: number,
): { limitePosAbertura: string; novaDataLimiteEfetiva: string } | null {
  if (
    !ISO_DATE_REGEX.test(validadeOriginal) ||
    !ISO_DATE_REGEX.test(dataAbertura) ||
    !Number.isInteger(prazoDias) ||
    prazoDias < 1
  ) {
    return null;
  }

  const [yStr, mStr, dStr] = dataAbertura.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const baseUtc = Date.UTC(year, month - 1, day);
  const checkDate = new Date(baseUtc);
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() + 1 !== month ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const targetDate = new Date(baseUtc + prazoDias * MILLISECONDS_PER_DAY);
  const ty = String(targetDate.getUTCFullYear()).padStart(4, '0');
  const tm = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const td = String(targetDate.getUTCDate()).padStart(2, '0');
  const limitePosAbertura = `${ty}-${tm}-${td}`;

  const novaDataLimiteEfetiva =
    limitePosAbertura < validadeOriginal ? limitePosAbertura : validadeOriginal;

  return { limitePosAbertura, novaDataLimiteEfetiva };
}

export function OpenFoodModal({
  food,
  serverDate,
  onClose,
  onSuccess,
  openFoodFn = openFood,
  fetchCategoriesFn = fetchCategories,
}: OpenFoodModalProps) {
  const [resolvedServerDate, setResolvedServerDate] = useState<string>(serverDate);
  const [quantidadeRaw, setQuantidadeRaw] = useState<string>('1');
  const [dataAbertura, setDataAbertura] = useState<string>(serverDate);
  const [prazoRaw, setPrazoRaw] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!food || food.estado !== 'FECHADO') {
      return;
    }

    setQuantidadeRaw('1');
    setPrazoRaw(String(food.categoria.prazoPadraoDias));
    setErrorMessage(null);

    if (serverDate) {
      setResolvedServerDate(serverDate);
      setDataAbertura(serverDate);
      return;
    }

    let isMounted = true;
    fetchCategoriesFn()
      .then((res) => {
        if (!isMounted) {
          return;
        }
        setResolvedServerDate(res.serverDate);
        setDataAbertura(res.serverDate);
      })
      .catch(() => {
        // Caso falhe, o backend continuará validando a data de referência oficial (RN16)
      });

    return () => {
      isMounted = false;
    };
  }, [food, serverDate, fetchCategoriesFn]);

  // RN05: Nunca exibe o modal para alimentos inexistentes ou que já estejam no estado ABERTO
  if (!food || food.estado !== 'FECHADO') {
    return null;
  }

  const currentFood = food;
  const parsedQty = Number(quantidadeRaw.trim());
  const isValidQty =
    quantidadeRaw.trim() !== '' &&
    !Number.isNaN(parsedQty) &&
    Number.isInteger(parsedQty) &&
    parsedQty >= 1 &&
    parsedQty <= currentFood.quantidade;

  const parsedPrazo = Number(prazoRaw.trim());
  const preview = computePreviewDates(
    currentFood.validadeOriginal,
    dataAbertura.trim(),
    parsedPrazo,
  );
  const remainingUnits = isValidQty ? currentFood.quantidade - parsedQty : 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedQty = quantidadeRaw.trim();
    const numericQty = Number(trimmedQty);

    if (
      trimmedQty === '' ||
      Number.isNaN(numericQty) ||
      !Number.isInteger(numericQty) ||
      numericQty < 1
    ) {
      setErrorMessage('A quantidade deve ser um número inteiro igual ou superior a 1.');
      return;
    }

    if (numericQty > currentFood.quantidade) {
      setErrorMessage(
        `A quantidade informada não pode ser superior à quantidade disponível (${currentFood.quantidade} unidades).`,
      );
      return;
    }

    const trimmedDate = dataAbertura.trim();
    if (!trimmedDate) {
      setErrorMessage('A data de abertura é obrigatória.');
      return;
    }

    if (resolvedServerDate && trimmedDate > resolvedServerDate) {
      setErrorMessage('A data de abertura não pode ser uma data futura.');
      return;
    }

    const trimmedPrazo = prazoRaw.trim();
    const numericPrazo = Number(trimmedPrazo);
    if (
      trimmedPrazo === '' ||
      Number.isNaN(numericPrazo) ||
      !Number.isInteger(numericPrazo) ||
      numericPrazo < 1
    ) {
      setErrorMessage(
        'O prazo após abertura deve ser um número inteiro igual ou superior a 1 dia.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await openFoodFn(currentFood.id, {
        quantidade: numericQty,
        dataAbertura: trimmedDate,
        prazoAberturaDias: numericPrazo,
      });
      onSuccess?.(response);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível registrar a abertura.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-food-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 id="open-food-modal-title" className="text-xl font-bold text-slate-900">
              Registrar Abertura
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {currentFood.nome} ({currentFood.quantidade} disponível(is) fechado(s))
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de abertura"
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="open-food-quantidade"
                className="block text-sm font-medium text-slate-800"
              >
                Quantidade a abrir <span aria-hidden="true">*</span>
              </label>
              <input
                id="open-food-quantidade"
                name="quantidade"
                type="number"
                step="1"
                min="1"
                max={currentFood.quantidade}
                required
                value={quantidadeRaw}
                onChange={(e) => setQuantidadeRaw(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="open-food-data-abertura"
                className="block text-sm font-medium text-slate-800"
              >
                Data de abertura <span aria-hidden="true">*</span>
              </label>
              <input
                id="open-food-data-abertura"
                name="dataAbertura"
                type="date"
                required
                max={resolvedServerDate || undefined}
                value={dataAbertura}
                onChange={(e) => setDataAbertura(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="open-food-prazo" className="block text-sm font-medium text-slate-800">
                Prazo pós-abertura (dias) <span aria-hidden="true">*</span>
              </label>
              <input
                id="open-food-prazo"
                name="prazoAberturaDias"
                type="number"
                step="1"
                min="1"
                required
                value={prazoRaw}
                onChange={(e) => setPrazoRaw(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {preview && (
            <section
              aria-label="Resumo prévio da nova data limite efetiva"
              className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-slate-800"
            >
              <div className="flex items-center gap-2 font-semibold text-emerald-900">
                <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Prévia do cálculo de vigência</span>
              </div>
              <p className="mt-1.5 text-slate-700">
                Validade original: <strong>{formatPureDateBr(currentFood.validadeOriginal)}</strong>{' '}
                | Limite pós-abertura:{' '}
                <strong>{formatPureDateBr(preview.limitePosAbertura)}</strong> → Nova Data Limite
                Efetiva:{' '}
                <strong className="text-emerald-900">
                  {formatPureDateBr(preview.novaDataLimiteEfetiva)}
                </strong>
              </p>
              {isValidQty && remainingUnits > 0 && (
                <p className="mt-1 text-xs font-medium text-emerald-800">
                  Restarão {remainingUnits} unidade(s) fechada(s) no lote original.
                </p>
              )}
            </section>
          )}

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
              <PackageOpen className="h-4 w-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Confirmando...' : 'Confirmar abertura'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
