export const TIPOS_MOVIMENTACAO = ['CONSUMO', 'DESCARTE'] as const;

export type TipoMovimentacao = (typeof TIPOS_MOVIMENTACAO)[number];

export const MOTIVOS_DESCARTE = [
  'VENCIMENTO',
  'ESTRAGADO',
  'EMBALAGEM_DANIFICADA',
  'NAO_SERA_CONSUMIDO',
  'OUTRO',
] as const;

export type MotivoDescarte = (typeof MOTIVOS_DESCARTE)[number];
