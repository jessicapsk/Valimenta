import type { CategoryDTO, EstadoFiltro } from '../api/foods.api.ts';
import { FoodSearchInput } from './FoodSearchInput.tsx';

export interface FoodFiltersBarProps {
  estado: EstadoFiltro;
  categoriaId: string;
  categorias: CategoryDTO[];
  search: string;
  onEstadoChange: (estado: EstadoFiltro) => void;
  onCategoriaChange: (categoriaId: string) => void;
  onSearchChange: (search: string) => void;
}

const ESTADO_OPTIONS: Array<{ value: EstadoFiltro; label: string }> = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'ABERTO', label: 'Aberto' },
  { value: 'FECHADO', label: 'Fechado' },
];

export function FoodFiltersBar({
  estado,
  categoriaId,
  categorias,
  search,
  onEstadoChange,
  onCategoriaChange,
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
              className={`inline-flex cursor-pointer items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 ${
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
      <select
        aria-label="Filtrar por categoria"
        value={categoriaId}
        onChange={(event) => onCategoriaChange(event.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
      >
        <option value="">Todas as categorias</option>
        {categorias.map((categoria) => (
          <option key={categoria.id} value={categoria.id}>
            {categoria.nome}
          </option>
        ))}
      </select>
      <FoodSearchInput value={search} onSearchChange={onSearchChange} />
    </div>
  );
}
