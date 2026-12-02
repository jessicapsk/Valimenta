import { AlertCircle, CheckCircle2, Trash2, Utensils, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../auth/api/auth.api.ts';
import type { FoodItemDTO } from '../../estoque/api/foods.api.ts';
import {
  registerMovement,
  type MotivoDescarte,
  type RegisterMovementInput,
  type RegisterMovementResponse,
  type TipoMovimentacao,
} from '../api/movements.api.ts';

export interface RegisterMovementModalProps {
  food: FoodItemDTO | null;
  onClose: () => void;
  onSuccess?: (result: RegisterMovementResponse) => void;
  registerMovementFn?: (
    foodId: string,
    input: RegisterMovementInput,
  ) => Promise<RegisterMovementResponse>;
}

interface DiscardReasonOption {
  value: MotivoDescarte;
  label: string;
}

const DISCARD_REASONS: readonly DiscardReasonOption[] = [
  { value: 'VENCIMENTO', label: 'Vencimento' },
  { value: 'ESTRAGADO', label: 'Estragado' },
  { value: 'EMBALAGEM_DANIFICADA', label: 'Embalagem danificada' },
  { value: 'NAO_SERA_CONSUMIDO', label: 'Não será consumido' },
  { value: 'OUTRO', label: 'Outro' },
] as const;

export function RegisterMovementModal({
  food,
  onClose,
  onSuccess,
  registerMovementFn = registerMovement,
}: RegisterMovementModalProps) {
  const [tipo, setTipo] = useState<TipoMovimentacao>('CONSUMO');
  const [quantidadeRaw, setQuantidadeRaw] = useState<string>('1');
  const [motivoDescarte, setMotivoDescarte] = useState<MotivoDescarte | ''>('');
  const [descricaoOutro, setDescricaoOutro] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!food) {
      return;
    }
    const isExpired = food.situacao === 'VENCIDO';
    setTipo(isExpired ? 'DESCARTE' : 'CONSUMO');
    setQuantidadeRaw('1');
    setMotivoDescarte(isExpired ? 'VENCIMENTO' : '');
    setDescricaoOutro('');
    setErrorMessage(null);
  }, [food]);

  if (!food || food.quantidade <= 0) {
    return null;
  }

  const currentFood = food;

  function handleChangeTipo(nextTipo: TipoMovimentacao): void {
    setTipo(nextTipo);
    setErrorMessage(null);
    if (nextTipo === 'DESCARTE') {
      // RN09 / Cenário 2 da US14: Se a situação calculada pelo servidor for VENCIDO, sugere VENCIMENTO
      if (currentFood.situacao === 'VENCIDO') {
        setMotivoDescarte('VENCIMENTO');
      } else {
        setMotivoDescarte('');
      }
    } else {
      setMotivoDescarte('');
      setDescricaoOutro('');
    }
  }

  function adjustQuantity(delta: number): void {
    const parsed = Number.parseInt(quantidadeRaw, 10);
    const base = Number.isNaN(parsed) ? 1 : parsed;
    const next = Math.min(currentFood.quantidade, Math.max(1, base + delta));
    setQuantidadeRaw(String(next));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedQty = quantidadeRaw.trim();
    const numericQty = Number(trimmedQty);

    if (
      trimmedQty === '' ||
      Number.isNaN(numericQty) ||
      !Number.isInteger(numericQty) ||
      numericQty < 1 ||
      numericQty > currentFood.quantidade
    ) {
      setErrorMessage(
        `A quantidade deve ser um número inteiro entre 1 e o total disponível (${currentFood.quantidade}).`,
      );
      return;
    }

    let payload: RegisterMovementInput = {
      tipo,
      quantidade: numericQty,
    };

    if (tipo === 'DESCARTE') {
      if (!motivoDescarte) {
        setErrorMessage('O motivo do descarte é obrigatório para baixas do tipo Descarte.');
        return;
      }

      if (motivoDescarte === 'OUTRO') {
        const trimmedOutro = descricaoOutro.trim();
        if (!trimmedOutro) {
          setErrorMessage("Para o motivo 'Outro', é obrigatório preencher uma descrição.");
          return;
        }
        payload = {
          tipo: 'DESCARTE',
          quantidade: numericQty,
          motivoDescarte,
          descricaoOutro: trimmedOutro,
        };
      } else {
        payload = {
          tipo: 'DESCARTE',
          quantidade: numericQty,
          motivoDescarte,
        };
      }
    }

    setIsSubmitting(true);
    try {
      const response = await registerMovementFn(currentFood.id, payload);
      onSuccess?.(response);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível registrar a baixa do alimento.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-movement-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 id="register-movement-modal-title" className="text-xl font-bold text-slate-900">
              Registrar Baixa
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {currentFood.nome} ({currentFood.quantidade}{' '}
              {currentFood.quantidade === 1 ? 'disponível' : 'disponíveis'})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de baixa"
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
          <fieldset>
            <legend className="block text-sm font-medium text-slate-800">
              Tipo de movimentação <span aria-hidden="true">*</span>
            </legend>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                htmlFor="movement-tipo-consumo"
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-semibold transition-colors ${
                  tipo === 'CONSUMO'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  id="movement-tipo-consumo"
                  type="radio"
                  name="tipoMovimentacao"
                  value="CONSUMO"
                  checked={tipo === 'CONSUMO'}
                  onChange={() => handleChangeTipo('CONSUMO')}
                  className="h-4 w-4 accent-emerald-700 focus:ring-emerald-600"
                />
                <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Consumo</span>
              </label>

              <label
                htmlFor="movement-tipo-descarte"
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-semibold transition-colors ${
                  tipo === 'DESCARTE'
                    ? 'border-red-600 bg-red-50 text-red-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  id="movement-tipo-descarte"
                  type="radio"
                  name="tipoMovimentacao"
                  value="DESCARTE"
                  checked={tipo === 'DESCARTE'}
                  onChange={() => handleChangeTipo('DESCARTE')}
                  className="h-4 w-4 accent-emerald-700 focus:ring-emerald-600"
                />
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descarte</span>
              </label>
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="movement-quantidade"
              className="block text-sm font-medium text-slate-800"
            >
              Quantidade <span aria-hidden="true">*</span>
            </label>
            <div className="mt-1 flex items-stretch rounded-lg border border-slate-300 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600">
              <button
                type="button"
                onClick={() => adjustQuantity(-1)}
                disabled={currentFood.quantidade === 1 || Number(quantidadeRaw) <= 1}
                aria-label="Diminuir quantidade"
                className="inline-flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-l-lg border-r border-slate-300 bg-slate-50 text-lg font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                −
              </button>
              <input
                id="movement-quantidade"
                name="quantidade"
                type="number"
                step="1"
                min="1"
                max={currentFood.quantidade}
                required
                value={quantidadeRaw}
                onChange={(e) => setQuantidadeRaw(e.target.value)}
                disabled={currentFood.quantidade === 1}
                className="block w-full border-0 bg-white px-3 py-2 text-center text-sm text-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              />
              <button
                type="button"
                onClick={() => adjustQuantity(1)}
                disabled={
                  currentFood.quantidade === 1 || Number(quantidadeRaw) >= currentFood.quantidade
                }
                aria-label="Aumentar quantidade"
                className="inline-flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-r-lg border-l border-slate-300 bg-slate-50 text-lg font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                +
              </button>
            </div>
          </div>

          {tipo === 'DESCARTE' && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
              <div>
                <label
                  htmlFor="movement-motivo-descarte"
                  className="block text-sm font-medium text-slate-800"
                >
                  Motivo do descarte <span aria-hidden="true">*</span>
                </label>
                <select
                  id="movement-motivo-descarte"
                  name="motivoDescarte"
                  required
                  value={motivoDescarte}
                  onChange={(e) => setMotivoDescarte(e.target.value as MotivoDescarte | '')}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  <option value="">Selecione um motivo...</option>
                  {DISCARD_REASONS.map((reason) => (
                    <option key={reason.value} value={reason.value}>
                      {reason.label}
                    </option>
                  ))}
                </select>
              </div>

              {motivoDescarte === 'OUTRO' && (
                <div>
                  <label
                    htmlFor="movement-descricao-outro"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Descreva o motivo <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="movement-descricao-outro"
                    name="descricaoOutro"
                    type="text"
                    required
                    value={descricaoOutro}
                    onChange={(e) => setDescricaoOutro(e.target.value)}
                    placeholder="Ex.: Queda acidental no chão"
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
              )}
            </div>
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
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Registrando...' : 'Confirmar baixa'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
