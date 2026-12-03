import { AlertCircle, Lock, Pencil, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../auth/api/auth.api.ts';
import {
  updateFood,
  type CategoryDTO,
  type EstadoAlimento,
  type FoodItemDTO,
  type UpdateFoodInput,
  type UpdateFoodResponse,
} from '../api/foods.api.ts';

export interface EditFoodModalProps {
  food: FoodItemDTO | null;
  serverDate: string;
  categories: CategoryDTO[];
  onClose: () => void;
  onSuccess?: (result: UpdateFoodResponse) => void;
  updateFoodFn?: (foodId: string, input: UpdateFoodInput) => Promise<UpdateFoodResponse>;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const INVALID_QUANTITY_MESSAGE = 'A quantidade deve ser um número inteiro igual ou superior a 1.';
const QUANTITY_LOCKED_MESSAGE =
  'A quantidade não pode ser alterada diretamente após o registro de movimentações. Utilize a opção de baixa.';
const INVALID_SHELF_LIFE_MESSAGE =
  'O prazo após abertura deve ser um número inteiro igual ou superior a 1 dia.';

export function EditFoodModal({
  food,
  serverDate,
  categories,
  onClose,
  onSuccess,
  updateFoodFn = updateFood,
}: EditFoodModalProps) {
  const [nome, setNome] = useState<string>('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [validadeOriginal, setValidadeOriginal] = useState<string>('');
  const [quantidadeRaw, setQuantidadeRaw] = useState<string>('');
  const [estado, setEstado] = useState<EstadoAlimento>('FECHADO');
  const [dataAbertura, setDataAbertura] = useState<string>('');
  const [prazoAberturaRaw, setPrazoAberturaRaw] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!food) {
      return;
    }

    const category = categories.find((item) => item.id === food.categoria.id) ?? food.categoria;
    setNome(food.nome);
    setCategoriaId(food.categoria.id);
    setValidadeOriginal(food.validadeOriginal);
    setQuantidadeRaw(String(food.quantidade));
    setEstado(food.estado);
    setDataAbertura(food.dataAbertura ?? '');
    setPrazoAberturaRaw(
      food.prazoAberturaDias !== null
        ? String(food.prazoAberturaDias)
        : food.estado === 'ABERTO'
          ? String(category.prazoPadraoDias)
          : '',
    );
    setErrorMessage(null);
    setIsSubmitting(false);
  }, [food, categories]);

  if (!food) {
    return null;
  }

  const currentFood = food;
  const isQuantityLocked = currentFood.possuiMovimentacoes === true;

  function validateAndBuildInput(): UpdateFoodInput | null {
    const trimmedName = nome.trim();
    if (!trimmedName) {
      setErrorMessage('O nome do alimento é obrigatório.');
      return null;
    }

    if (!categoriaId) {
      setErrorMessage('A categoria do alimento é obrigatória.');
      return null;
    }

    const trimmedValidade = validadeOriginal.trim();
    if (!trimmedValidade) {
      setErrorMessage('A data de validade original é obrigatória.');
      return null;
    }
    if (!ISO_DATE_REGEX.test(trimmedValidade)) {
      setErrorMessage('A data de validade original deve estar no formato YYYY-MM-DD.');
      return null;
    }

    let quantidade = currentFood.quantidade;
    if (!isQuantityLocked) {
      const trimmedQuantidade = quantidadeRaw.trim();
      const numericQuantidade = Number(trimmedQuantidade);
      if (
        trimmedQuantidade === '' ||
        Number.isNaN(numericQuantidade) ||
        !Number.isInteger(numericQuantidade) ||
        numericQuantidade < 1
      ) {
        setErrorMessage(INVALID_QUANTITY_MESSAGE);
        return null;
      }
      quantidade = numericQuantidade;
    }

    if (estado === 'FECHADO') {
      return {
        nome: trimmedName,
        categoriaId,
        validadeOriginal: trimmedValidade,
        quantidade,
        estado: 'FECHADO',
        dataAbertura: null,
        prazoAberturaDias: null,
      };
    }

    const trimmedDataAbertura = dataAbertura.trim();
    if (!trimmedDataAbertura) {
      setErrorMessage('A data de abertura é obrigatória para alimentos no estado Aberto.');
      return null;
    }
    if (!ISO_DATE_REGEX.test(trimmedDataAbertura)) {
      setErrorMessage('A data de abertura deve estar no formato YYYY-MM-DD.');
      return null;
    }
    if (serverDate && trimmedDataAbertura > serverDate) {
      setErrorMessage('A data de abertura não pode ser uma data futura.');
      return null;
    }

    const trimmedPrazo = prazoAberturaRaw.trim();
    if (!trimmedPrazo) {
      setErrorMessage(INVALID_SHELF_LIFE_MESSAGE);
      return null;
    }
    const numericPrazo = Number(trimmedPrazo);
    if (Number.isNaN(numericPrazo) || !Number.isInteger(numericPrazo) || numericPrazo < 1) {
      setErrorMessage(INVALID_SHELF_LIFE_MESSAGE);
      return null;
    }

    return {
      nome: trimmedName,
      categoriaId,
      validadeOriginal: trimmedValidade,
      quantidade,
      estado: 'ABERTO',
      dataAbertura: trimmedDataAbertura,
      prazoAberturaDias: numericPrazo,
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    const payload = validateAndBuildInput();
    if (!payload) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await updateFoodFn(currentFood.id, payload);
      onSuccess?.(result);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível editar o alimento.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-food-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 id="edit-food-modal-title" className="text-xl font-bold text-slate-900">
              Editar alimento
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">{currentFood.nome}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário de edição"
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
            <label htmlFor="edit-food-nome" className="block text-sm font-medium text-slate-800">
              Nome do alimento <span aria-hidden="true">*</span>
            </label>
            <input
              id="edit-food-nome"
              name="nome"
              type="text"
              required
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-food-categoria"
                className="block text-sm font-medium text-slate-800"
              >
                Categoria <span aria-hidden="true">*</span>
              </label>
              <select
                id="edit-food-categoria"
                name="categoriaId"
                required
                value={categoriaId}
                onChange={(event) => setCategoriaId(event.target.value)}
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
                htmlFor="edit-food-quantidade"
                className="block text-sm font-medium text-slate-800"
              >
                Quantidade
              </label>
              <input
                id="edit-food-quantidade"
                name="quantidade"
                type="number"
                step="1"
                min="1"
                required
                disabled={isQuantityLocked}
                aria-describedby={isQuantityLocked ? 'edit-food-quantidade-help' : undefined}
                value={quantidadeRaw}
                onChange={(event) => setQuantidadeRaw(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500"
              />
              {isQuantityLocked && (
                <p
                  id="edit-food-quantidade-help"
                  className="mt-1 flex items-start gap-1.5 text-xs font-medium text-slate-700"
                >
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{QUANTITY_LOCKED_MESSAGE}</span>
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-food-validade-original"
              className="block text-sm font-medium text-slate-800"
            >
              Validade original <span aria-hidden="true">*</span>
            </label>
            <input
              id="edit-food-validade-original"
              name="validadeOriginal"
              type="date"
              required
              value={validadeOriginal}
              onChange={(event) => setValidadeOriginal(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <label
              htmlFor="edit-food-estado"
              className="block text-sm font-semibold text-slate-800"
            >
              Estado do alimento
            </label>
            <select
              id="edit-food-estado"
              name="estado"
              value={estado}
              disabled
              aria-describedby="edit-food-estado-help"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {estado === 'ABERTO' ? (
                <option value="ABERTO">Aberto</option>
              ) : (
                <option value="FECHADO">Fechado</option>
              )}
            </select>
            <p id="edit-food-estado-help" className="mt-1 text-xs text-slate-600">
              O estado de um alimento aberto não pode retornar para fechado.
            </p>

            {estado === 'ABERTO' && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-food-data-abertura"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Data de abertura <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="edit-food-data-abertura"
                    name="dataAbertura"
                    type="date"
                    required
                    max={serverDate || undefined}
                    value={dataAbertura}
                    onChange={(event) => setDataAbertura(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-food-prazo-abertura"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Prazo após abertura (dias) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="edit-food-prazo-abertura"
                    name="prazoAberturaDias"
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={prazoAberturaRaw}
                    onChange={(event) => setPrazoAberturaRaw(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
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
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Salvando...' : 'Salvar alterações'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
