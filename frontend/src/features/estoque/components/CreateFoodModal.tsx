import { AlertCircle, Plus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../auth/api/auth.api.ts';
import {
  createFood,
  fetchCategories,
  type CategoryDTO,
  type CreateFoodInput,
  type CreateFoodResponse,
  type FoodItemDTO,
  type ListCategoriesResponse,
} from '../api/foods.api.ts';
import { ExpiredFoodConfirmDialog } from './ExpiredFoodConfirmDialog.tsx';

export interface CreateFoodModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (createdFood: FoodItemDTO, serverDate: string) => void;
  fetchCategoriesFn?: () => Promise<ListCategoriesResponse>;
  createFoodFn?: (input: CreateFoodInput) => Promise<CreateFoodResponse>;
}

const INVALID_QUANTITY_MESSAGE = 'A quantidade deve ser um número inteiro igual ou superior a 1.';

export function CreateFoodModal({
  isOpen,
  onClose,
  onSuccess,
  fetchCategoriesFn = fetchCategories,
  createFoodFn = createFood,
}: CreateFoodModalProps) {
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [serverDate, setServerDate] = useState<string>('');
  const [isLoadingCategories, setIsLoadingCategories] = useState<boolean>(false);

  const [nome, setNome] = useState<string>('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [validadeOriginal, setValidadeOriginal] = useState<string>('');
  const [quantidadeRaw, setQuantidadeRaw] = useState<string>('');
  const [jaEstaAberto, setJaEstaAberto] = useState<boolean>(false);
  const [dataAbertura, setDataAbertura] = useState<string>('');
  const [prazoAberturaRaw, setPrazoAberturaRaw] = useState<string>('');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [pendingExpiredInput, setPendingExpiredInput] = useState<CreateFoodInput | null>(null);
  const [expiredDialogMessage, setExpiredDialogMessage] = useState<string>(
    'A data informada já está vencida. Deseja cadastrar este alimento mesmo assim?',
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let isMounted = true;
    setIsLoadingCategories(true);
    setErrorMessage(null);

    fetchCategoriesFn()
      .then((res) => {
        if (!isMounted) {
          return;
        }
        setCategories(res.categories);
        setServerDate(res.serverDate);
        if (res.categories.length > 0 && !categoriaId) {
          const firstCategory = res.categories[0];
          if (firstCategory) {
            setCategoriaId(firstCategory.id);
          }
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) {
          return;
        }
        if (err instanceof ApiError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('Não foi possível carregar as categorias.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingCategories(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, fetchCategoriesFn]);

  function findSuggestedDaysForCategory(targetCategoryId: string): string {
    const found = categories.find((cat) => cat.id === targetCategoryId);
    return found ? String(found.prazoPadraoDias) : '';
  }

  function handleCategoryChange(nextCategoryId: string): void {
    setCategoriaId(nextCategoryId);
    if (jaEstaAberto) {
      setPrazoAberturaRaw(findSuggestedDaysForCategory(nextCategoryId));
    }
  }

  function handleToggleJaEstaAberto(checked: boolean): void {
    setJaEstaAberto(checked);
    if (checked) {
      if (!dataAbertura && serverDate) {
        setDataAbertura(serverDate);
      }
      setPrazoAberturaRaw(findSuggestedDaysForCategory(categoriaId));
    } else {
      setDataAbertura('');
      setPrazoAberturaRaw('');
    }
  }

  function resetForm(): void {
    setNome('');
    setValidadeOriginal('');
    setQuantidadeRaw('');
    setJaEstaAberto(false);
    setDataAbertura('');
    setPrazoAberturaRaw('');
    setErrorMessage(null);
    setPendingExpiredInput(null);
  }

  function validateAndBuildInput(): CreateFoodInput | null {
    const trimmedName = nome.trim();
    if (!trimmedName) {
      setErrorMessage('O nome do alimento é obrigatório.');
      return null;
    }

    if (!categoriaId) {
      setErrorMessage('A categoria do alimento é obrigatória.');
      return null;
    }

    if (!validadeOriginal.trim()) {
      setErrorMessage('A data de validade original é obrigatória.');
      return null;
    }

    let parsedQuantity: number | undefined;
    const trimmedQty = quantidadeRaw.trim();
    if (trimmedQty !== '') {
      const numericQty = Number(trimmedQty);
      if (Number.isNaN(numericQty) || !Number.isInteger(numericQty) || numericQty < 1) {
        setErrorMessage(INVALID_QUANTITY_MESSAGE);
        return null;
      }
      parsedQuantity = numericQty;
    }

    if (!jaEstaAberto) {
      return {
        nome: trimmedName,
        categoriaId,
        validadeOriginal: validadeOriginal.trim(),
        ...(parsedQuantity !== undefined ? { quantidade: parsedQuantity } : {}),
        estado: 'FECHADO',
      };
    }

    if (!dataAbertura.trim()) {
      setErrorMessage('A data de abertura é obrigatória para alimentos no estado Aberto.');
      return null;
    }

    if (serverDate && dataAbertura.trim() > serverDate) {
      setErrorMessage('A data de abertura não pode ser uma data futura.');
      return null;
    }

    const trimmedPrazo = prazoAberturaRaw.trim();
    let parsedPrazo: number | undefined;
    if (trimmedPrazo !== '') {
      const numericPrazo = Number(trimmedPrazo);
      if (Number.isNaN(numericPrazo) || !Number.isInteger(numericPrazo) || numericPrazo < 1) {
        setErrorMessage(
          'O prazo após abertura deve ser um número inteiro igual ou superior a 1 dia.',
        );
        return null;
      }
      parsedPrazo = numericPrazo;
    }

    return {
      nome: trimmedName,
      categoriaId,
      validadeOriginal: validadeOriginal.trim(),
      ...(parsedQuantity !== undefined ? { quantidade: parsedQuantity } : {}),
      estado: 'ABERTO',
      dataAbertura: dataAbertura.trim(),
      ...(parsedPrazo !== undefined ? { prazoAberturaDias: parsedPrazo } : {}),
    };
  }

  async function submitFoodPayload(payload: CreateFoodInput): Promise<void> {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await createFoodFn(payload);
      resetForm();
      onSuccess?.(response.food, response.serverDate);
      onClose();
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.statusCode === 422 &&
        err.code === 'EXPIRED_CONFIRMATION_REQUIRED'
      ) {
        setPendingExpiredInput(payload);
        setExpiredDialogMessage(err.message);
        return;
      }

      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível cadastrar o alimento.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const payload = validateAndBuildInput();
    if (!payload) {
      return;
    }

    await submitFoodPayload(payload);
  }

  async function handleConfirmExpired(): Promise<void> {
    if (!pendingExpiredInput) {
      return;
    }
    const confirmedPayload: CreateFoodInput = {
      ...pendingExpiredInput,
      confirmarVencido: true,
    };
    setPendingExpiredInput(null);
    await submitFoodPayload(confirmedPayload);
  }

  if (!isOpen) {
    return null;
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-food-modal-title"
        className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4"
      >
        <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 id="create-food-modal-title" className="text-xl font-bold text-slate-900">
              Cadastrar Alimento
            </h2>
            <button
              type="button"
              onClick={() => {
                resetForm();
                onClose();
              }}
              aria-label="Fechar formulário de cadastro"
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
              <label htmlFor="food-nome" className="block text-sm font-medium text-slate-800">
                Nome do alimento <span aria-hidden="true">*</span>
              </label>
              <input
                id="food-nome"
                name="nome"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Leite Integral"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="food-categoria"
                  className="block text-sm font-medium text-slate-800"
                >
                  Categoria <span aria-hidden="true">*</span>
                </label>
                <select
                  id="food-categoria"
                  name="categoriaId"
                  required
                  disabled={isLoadingCategories}
                  value={categoriaId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="food-quantidade"
                  className="block text-sm font-medium text-slate-800"
                >
                  Quantidade
                </label>
                <input
                  id="food-quantidade"
                  name="quantidade"
                  type="number"
                  step="1"
                  min="1"
                  value={quantidadeRaw}
                  onChange={(e) => setQuantidadeRaw(e.target.value)}
                  placeholder="1 (padrão)"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="food-validade-original"
                className="block text-sm font-medium text-slate-800"
              >
                Validade original <span aria-hidden="true">*</span>
              </label>
              <input
                id="food-validade-original"
                name="validadeOriginal"
                type="date"
                required
                value={validadeOriginal}
                onChange={(e) => setValidadeOriginal(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <input
                  id="food-ja-esta-aberto"
                  name="jaEstaAberto"
                  type="checkbox"
                  checked={jaEstaAberto}
                  onChange={(e) => handleToggleJaEstaAberto(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <label
                  htmlFor="food-ja-esta-aberto"
                  className="text-sm font-semibold text-slate-800"
                >
                  Já está aberto
                </label>
              </div>

              {jaEstaAberto && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="food-data-abertura"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Data de abertura <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="food-data-abertura"
                      name="dataAbertura"
                      type="date"
                      required
                      max={serverDate || undefined}
                      value={dataAbertura}
                      onChange={(e) => setDataAbertura(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="food-prazo-abertura"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Prazo após abertura (dias)
                    </label>
                    <input
                      id="food-prazo-abertura"
                      name="prazoAberturaDias"
                      type="number"
                      step="1"
                      min="1"
                      value={prazoAberturaRaw}
                      onChange={(e) => setPrazoAberturaRaw(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onClose();
                }}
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
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{isSubmitting ? 'Salvando...' : 'Salvar alimento'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <ExpiredFoodConfirmDialog
        isOpen={pendingExpiredInput !== null}
        message={expiredDialogMessage}
        isSubmitting={isSubmitting}
        onCancel={() => setPendingExpiredInput(null)}
        onConfirm={handleConfirmExpired}
      />
    </>
  );
}
