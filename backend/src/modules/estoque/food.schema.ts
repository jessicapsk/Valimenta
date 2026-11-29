import { z } from 'zod';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const INVALID_QUANTITY_MESSAGE = 'A quantidade deve ser um número inteiro igual ou superior a 1.';
const INVALID_SHELF_LIFE_MESSAGE =
  'O prazo após abertura deve ser um número inteiro igual ou superior a 1 dia.';

export const categoryDtoSchema = z.object({
  id: z.string().uuid(),
  nome: z.string(),
  prazoPadraoDias: z.number().int().min(1),
});

export const listCategoriesResponseSchema = z.object({
  categories: z.array(categoryDtoSchema),
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export const listFoodsQuerySchema = z.object({
  estado: z.enum(['TODOS', 'ABERTO', 'FECHADO']).optional().default('TODOS'),
  categoriaId: z.string().uuid('A categoria informada é inválida.').optional(),
  search: z.string().trim().optional(),
});

export const createFoodBodySchema = z.object({
  nome: z
    .string({ required_error: 'O nome do alimento é obrigatório.' })
    .trim()
    .min(1, 'O nome do alimento é obrigatório.'),
  categoriaId: z
    .string({ required_error: 'A categoria do alimento é obrigatória.' })
    .uuid('A categoria informada é inválida.'),
  validadeOriginal: z
    .string({
      required_error: 'A data de validade original é obrigatória.',
    })
    .regex(ISO_DATE_REGEX, 'A data de validade original deve estar no formato YYYY-MM-DD.'),
  quantidade: z
    .number({ invalid_type_error: INVALID_QUANTITY_MESSAGE })
    .int(INVALID_QUANTITY_MESSAGE)
    .min(1, INVALID_QUANTITY_MESSAGE)
    .optional()
    .default(1),
  estado: z.enum(['FECHADO', 'ABERTO']).optional().default('FECHADO'),
  dataAbertura: z
    .string()
    .regex(ISO_DATE_REGEX, 'A data de abertura deve estar no formato YYYY-MM-DD.')
    .optional()
    .nullable(),
  prazoAberturaDias: z
    .number({
      invalid_type_error: INVALID_SHELF_LIFE_MESSAGE,
    })
    .int(INVALID_SHELF_LIFE_MESSAGE)
    .min(1, INVALID_SHELF_LIFE_MESSAGE)
    .optional()
    .nullable(),
  confirmarVencido: z.boolean().optional().default(false),
});

export const foodIdParamsSchema = z.object({
  id: z.string().uuid('Identificador de alimento inválido.'),
});

export const openFoodBodySchema = z.object({
  quantidade: z
    .number({
      required_error: INVALID_QUANTITY_MESSAGE,
      invalid_type_error: INVALID_QUANTITY_MESSAGE,
    })
    .int(INVALID_QUANTITY_MESSAGE)
    .min(1, INVALID_QUANTITY_MESSAGE),
  dataAbertura: z
    .string({ required_error: 'A data de abertura é obrigatória.' })
    .regex(ISO_DATE_REGEX, 'A data de abertura deve estar no formato YYYY-MM-DD.'),
  prazoAberturaDias: z
    .number({
      required_error: INVALID_SHELF_LIFE_MESSAGE,
      invalid_type_error: INVALID_SHELF_LIFE_MESSAGE,
    })
    .int(INVALID_SHELF_LIFE_MESSAGE)
    .min(1, INVALID_SHELF_LIFE_MESSAGE),
});

export const updateFoodBodySchema = z.object({
  nome: z
    .string({ required_error: 'O nome do alimento é obrigatório.' })
    .trim()
    .min(1, 'O nome do alimento é obrigatório.'),
  categoriaId: z
    .string({ required_error: 'A categoria do alimento é obrigatória.' })
    .uuid('A categoria informada é inválida.'),
  validadeOriginal: z
    .string({
      required_error: 'A data de validade original é obrigatória.',
    })
    .regex(ISO_DATE_REGEX, 'A data de validade original deve estar no formato YYYY-MM-DD.'),
  quantidade: z
    .number({
      required_error: INVALID_QUANTITY_MESSAGE,
      invalid_type_error: INVALID_QUANTITY_MESSAGE,
    })
    .int(INVALID_QUANTITY_MESSAGE)
    .min(1, INVALID_QUANTITY_MESSAGE),
  estado: z.enum(['FECHADO', 'ABERTO']),
  dataAbertura: z
    .string()
    .regex(ISO_DATE_REGEX, 'A data de abertura deve estar no formato YYYY-MM-DD.')
    .optional()
    .nullable(),
  prazoAberturaDias: z
    .number({
      invalid_type_error: INVALID_SHELF_LIFE_MESSAGE,
    })
    .int(INVALID_SHELF_LIFE_MESSAGE)
    .min(1, INVALID_SHELF_LIFE_MESSAGE)
    .optional()
    .nullable(),
});

export const correctOpeningDateBodySchema = z.object({
  dataAbertura: z
    .string({ required_error: 'A data de abertura é obrigatória.' })
    .regex(ISO_DATE_REGEX, 'A data de abertura deve estar no formato YYYY-MM-DD.'),
});

export const foodItemDtoSchema = z.object({
  id: z.string().uuid(),
  contaId: z.string().uuid(),
  nome: z.string(),
  categoria: categoryDtoSchema,
  quantidade: z.number().int().min(0),
  estado: z.enum(['FECHADO', 'ABERTO']),
  validadeOriginal: z.string().regex(ISO_DATE_REGEX),
  dataAbertura: z.string().regex(ISO_DATE_REGEX).nullable(),
  prazoAberturaDias: z.number().int().min(1).nullable(),
  dataLimiteEfetiva: z.string().regex(ISO_DATE_REGEX),
  situacao: z.enum(['NORMAL', 'PROXIMO_VENCIMENTO', 'VENCE_HOJE', 'VENCIDO']),
  diasRestantes: z.number().int(),
  emAlerta: z.boolean(),
  possuiMovimentacoes: z.boolean(),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
});

export const listFoodsResponseSchema = z.object({
  foods: z.array(foodItemDtoSchema),
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export const createFoodResponseSchema = z.object({
  food: foodItemDtoSchema,
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export const openFoodResponseSchema = z.object({
  openedFood: foodItemDtoSchema,
  remainingClosedFood: foodItemDtoSchema.nullable(),
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export const correctOpeningDateResponseSchema = z.object({
  food: foodItemDtoSchema,
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export const updateFoodResponseSchema = z.object({
  food: foodItemDtoSchema,
  serverDate: z.string().regex(ISO_DATE_REGEX),
});

export type CategoryDto = z.infer<typeof categoryDtoSchema>;
export type ListFoodsQuery = z.infer<typeof listFoodsQuerySchema>;
export type EstadoFiltro = ListFoodsQuery['estado'];
export type CreateFoodInput = z.infer<typeof createFoodBodySchema>;
export type OpenFoodInput = z.infer<typeof openFoodBodySchema>;
export type CorrectOpeningDateInput = z.infer<typeof correctOpeningDateBodySchema>;
export type UpdateFoodInput = z.infer<typeof updateFoodBodySchema>;
export type FoodItemDto = z.infer<typeof foodItemDtoSchema>;
