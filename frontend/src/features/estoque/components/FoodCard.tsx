import { ArrowDownCircle, CalendarClock, PackageOpen, Pencil } from 'lucide-react';
import type { FoodItemDTO } from '../api/foods.api.ts';
import { ValidityStatusBadge } from './ValidityStatusBadge.tsx';

export interface FoodCardProps {
  food: FoodItemDTO;
  onEdit?: (food: FoodItemDTO) => void;
  onRegisterOpening?: (food: FoodItemDTO) => void;
  onCorrectOpeningDate?: (food: FoodItemDTO) => void;
  onRegisterMovement?: (food: FoodItemDTO) => void;
}

function formatPureDateBr(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export function FoodCard({
  food,
  onEdit,
  onRegisterOpening,
  onCorrectOpeningDate,
  onRegisterMovement,
}: FoodCardProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-800">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{food.nome}</span>
          <ValidityStatusBadge situacao={food.situacao} />
        </div>
        <p className="mt-1 text-slate-600">
          <span>
            Qtd: {food.quantidade} • {food.estado === 'FECHADO' ? 'Fechado' : 'Aberto'}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {food.categoria.nome} · Data limite: {formatPureDateBr(food.dataLimiteEfetiva)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(food)}
            aria-label={`Editar ${food.nome}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Editar</span>
          </button>
        )}

        {food.estado === 'FECHADO' && onRegisterOpening && (
          <button
            type="button"
            onClick={() => onRegisterOpening(food)}
            aria-label={`Registrar abertura de ${food.nome}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <PackageOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Registrar Abertura</span>
          </button>
        )}

        {food.estado === 'ABERTO' && onCorrectOpeningDate && (
          <button
            type="button"
            onClick={() => onCorrectOpeningDate(food)}
            aria-label={`Corrigir data de abertura de ${food.nome}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500"
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Corrigir data de abertura</span>
          </button>
        )}

        {onRegisterMovement && (
          <button
            type="button"
            onClick={() => onRegisterMovement(food)}
            aria-label={`Registrar baixa de ${food.nome}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Registrar Baixa</span>
          </button>
        )}
      </div>
    </li>
  );
}
