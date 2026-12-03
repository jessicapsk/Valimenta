import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export const FOOD_SEARCH_DEBOUNCE_MS = 300;

export interface FoodSearchInputProps {
  value: string;
  onSearchChange: (search: string) => void;
  debounceMs?: number;
}

export function FoodSearchInput({
  value,
  onSearchChange,
  debounceMs = FOOD_SEARCH_DEBOUNCE_MS,
}: FoodSearchInputProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft((current) => (current.trim() === value.trim() ? current : value));
  }, [value]);

  useEffect(() => {
    if (draft.trim() === value.trim()) {
      return;
    }

    const timeoutId = window.setTimeout(() => onSearchChange(draft.trim()), debounceMs);
    return () => window.clearTimeout(timeoutId);
  }, [draft, value, debounceMs, onSearchChange]);

  function handleClear(): void {
    setDraft('');
    onSearchChange('');
  }

  return (
    <div className="w-full">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Pesquisar alimento por nome"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-28 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          placeholder="Pesquisar alimento..."
        />
        {draft.length > 0 && (
          <button
            type="button"
            aria-label="Limpar pesquisa"
            onClick={handleClear}
            className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Limpar pesquisa</span>
          </button>
        )}
      </div>
    </div>
  );
}
