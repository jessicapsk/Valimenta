import type { EstadoFiltro } from '../api/foods.api.ts';
import { FoodSearchInput } from './FoodSearchInput.tsx';

export interface FoodFiltersBarProps {
  estado: EstadoFiltro;
  search: string;
  onEstadoChange: (estado: EstadoFiltro) => void;
  onSearchChange: (search: string) => void;
}

const ESTADO_OPTIONS: Array<{ value: EstadoFiltro; label: string }> = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'ABERTO', label: 'Aberto' },
  { value: 'FECHADO', label: 'Fechado' },
];

export function FoodFiltersBar({
  estado,
  search,
  onEstadoChange,
  onSearchChange,
}: FoodFiltersBarProps) {
  return (
    <div className="mt-4 flex w-full flex-col gap-3">
      <div
        role="group"
        aria-label="Filtrar alimentos por estado"
        className="flex w-full flex-wrap gap-2"
      >
        {ESTADO_OPTIONS.map(({ value, label }) => {
          const isSelected = estado === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onEstadoChange(value)}
              className={`inline-flex items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 ${
                isSelected
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <FoodSearchInput value={search} onSearchChange={onSearchChange} />
    </div>
  );
}
