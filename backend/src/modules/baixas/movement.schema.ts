import { z } from 'zod';
import { foodItemDtoSchema } from '../estoque/food.schema.js';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const INVALID_QUANTITY_MESSAGE = 'A quantidade deve ser um número inteiro igual ou superior a 1.';

export const tipoMovimentacaoSchema = z.enum(['CONSUMO', 'DESCARTE'], {
  required_error: 'O tipo da movimentação é obrigatório.',
  invalid_type_error: 'O tipo da movimentação deve ser CONSUMO ou DESCARTE.',
});

export const motivoDescarteSchema = z.enum(
  ['VENCIMENTO', 'ESTRAGADO', 'EMBALAGEM_DANIFICADA', 'NAO_SERA_CONSUMIDO', 'OUTRO'],
  {
    invalid_type_error: 'O motivo de descarte informado é inválido.',
  },
);

export const movementFoodIdParamsSchema = z.object({
  id: z.string().uuid('Identificador de alimento inválido.'),
});

export const registerMovementBodySchema = z.object({
  tipo: tipoMovimentacaoSchema,
  quantidade: z
    .number({
      required_error: INVALID_QUANTITY_MESSAGE,
      invalid_type_error: INVALID_QUANTITY_MESSAGE,
    })
    .int(INVALID_QUANTITY_MESSAGE),
  motivoDescarte: motivoDescarteSchema.optional().nullable(),
  descricaoOutro: z.string().trim().optional().nullable(),
});

export const movementItemDtoSchema = z.object({
  id: z.string().uuid(),
  contaId: z.string().uuid(),
  alimentoId: z.string().uuid().nullable(),
  tipo: tipoMovimentacaoSchema,
  quantidade: z.number().int().min(1),
  dataHora: z.string(),
  motivoDescarte: motivoDescarteSchema.nullable(),
  descricaoOutro: z.string().nullable(),
  nomeSnapshot: z.string(),
  categoriaSnapshot: z.string(),
});

export const registerMovementResponseSchema = z.object({
  movement: movementItemDtoSchema,
  updatedFood: foodItemDtoSchema,
  isDepleted: z.boolean(),
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export type TipoMovimentacao = z.infer<typeof tipoMovimentacaoSchema>;
export type MotivoDescarte = z.infer<typeof motivoDescarteSchema>;
export type RegisterMovementInput = z.infer<typeof registerMovementBodySchema>;
export type MovementItemDto = z.infer<typeof movementItemDtoSchema>;
