import { AlarmClock, AlertTriangle, CheckCircle2, XCircle, type LucideIcon } from 'lucide-react';
import type { SituacaoValidade } from '../api/foods.api.ts';

interface BadgeConfig {
  label: string;
  Icon: LucideIcon;
  className: string;
}

const BADGE_CONFIG: Record<SituacaoValidade, BadgeConfig> = {
  NORMAL: {
    label: 'Normal',
    Icon: CheckCircle2,
    className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  PROXIMO_VENCIMENTO: {
    label: 'Próximo do vencimento',
    Icon: AlertTriangle,
    className: 'border-amber-400 bg-amber-100 text-amber-950 ring-2 ring-amber-300',
  },
  VENCE_HOJE: {
    label: 'Vence hoje',
    Icon: AlarmClock,
    className: 'border-orange-500 bg-orange-100 text-orange-950 ring-2 ring-orange-400',
  },
  VENCIDO: {
    label: 'Vencido',
    Icon: XCircle,
    className: 'border-red-300 bg-red-50 text-red-900',
  },
};

export interface ValidityStatusBadgeProps {
  situacao: SituacaoValidade;
}

/**
 * Badge multimodal (ícone + rótulo textual + aria-label) para a situação da validade
 * (RN04, RN12, RNF03). Nunca depende apenas de cor.
 */
export function ValidityStatusBadge({ situacao }: ValidityStatusBadgeProps) {
  const { label, Icon, className } = BADGE_CONFIG[situacao];

  return (
    <span
      aria-label={`Situação da validade: ${label}`}
      data-situacao={situacao}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
