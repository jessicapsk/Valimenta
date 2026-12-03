import { z } from 'zod';
import { INVALID_QUANTITY_MESSAGE, ISO_DATE_REGEX } from '../../shared/validation/constants.js';
import { foodItemDtoSchema } from '../estoque/food.schema.js';
import { MOTIVOS_DESCARTE, TIPOS_MOVIMENTACAO } from './domain/movement.types.js';

export const tipoMovimentacaoSchema = z.enum(TIPOS_MOVIMENTACAO, {
  required_error: 'O tipo da movimentação é obrigatório.',
  invalid_type_error: 'O tipo da movimentação deve ser CONSUMO ou DESCARTE.',
});

export const motivoDescarteSchema = z.enum(MOTIVOS_DESCARTE, {
  invalid_type_error: 'O motivo de descarte informado é inválido.',
});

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
    .int(INVALID_QUANTITY_MESSAGE)
    .min(1, INVALID_QUANTITY_MESSAGE),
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

export type RegisterMovementInput = z.infer<typeof registerMovementBodySchema>;
export type MovementItemDto = z.infer<typeof movementItemDtoSchema>;
