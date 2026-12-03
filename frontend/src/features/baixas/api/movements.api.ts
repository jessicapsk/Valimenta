import { apiRequest } from '../../../shared/api/http-client.ts';
import type { ApiErrorPayload } from '../../../shared/api/http-client.ts';
import type { FoodItemDTO } from '../../estoque/api/foods.api.ts';

export type TipoMovimentacao = 'CONSUMO' | 'DESCARTE';

export type MotivoDescarte =
  'VENCIMENTO' | 'ESTRAGADO' | 'EMBALAGEM_DANIFICADA' | 'NAO_SERA_CONSUMIDO' | 'OUTRO';

export interface RegisterMovementInput {
  tipo: TipoMovimentacao;
  quantidade: number;
  motivoDescarte?: MotivoDescarte | null;
  descricaoOutro?: string | null;
}

export interface MovementItemDTO {
  id: string;
  contaId: string;
  alimentoId: string | null;
  tipo: TipoMovimentacao;
  quantidade: number;
  dataHora: string;
  motivoDescarte: MotivoDescarte | null;
  descricaoOutro: string | null;
  nomeSnapshot: string;
  categoriaSnapshot: string;
}

export interface RegisterMovementResponse {
  movement: MovementItemDTO;
  updatedFood: FoodItemDTO;
  isDepleted: boolean;
  serverDate: string;
}

interface RegisterMovementPayload extends ApiErrorPayload {
  movement?: MovementItemDTO;
  updatedFood?: FoodItemDTO;
  isDepleted?: boolean;
  serverDate?: string;
}

export function registerMovement(
  foodId: string,
  input: RegisterMovementInput,
  fetchImpl: typeof fetch = fetch,
): Promise<RegisterMovementResponse> {
  return apiRequest<RegisterMovementPayload, RegisterMovementResponse>({
    path: `/api/foods/${foodId}/movements`,
    method: 'POST',
    body: input,
    fetchImpl,
    fallbackMessage: 'Não foi possível registrar a baixa do alimento.',
    fallbackCode: 'REGISTER_MOVEMENT_ERROR',
    map: ({ movement, updatedFood, isDepleted, serverDate }) =>
      movement && updatedFood && serverDate
        ? {
            movement,
            updatedFood,
            isDepleted: isDepleted ?? updatedFood.quantidade === 0,
            serverDate,
          }
        : null,
  });
}
