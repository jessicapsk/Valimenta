import { z } from 'zod';

export const errorResponseSchema = z.object({
  code: z.string(),
  message: z.string(),
  issues: z.array(z.unknown()).optional(),
});

export type ErrorResponseDTO = z.infer<typeof errorResponseSchema>;
