import { ApiError } from '../../auth/api/auth.api.ts';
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

const API_BASE_URL = 'http://localhost:3333';

export async function registerMovement(
  foodId: string,
  input: RegisterMovementInput,
  fetchImpl: typeof fetch = fetch,
): Promise<RegisterMovementResponse> {
  const response = await fetchImpl(`${API_BASE_URL}/api/foods/${foodId}/movements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(input),
  });

  const data = (await response.json()) as {
    movement?: MovementItemDTO;
    updatedFood?: FoodItemDTO;
    isDepleted?: boolean;
    serverDate?: string;
    message?: string;
    code?: string;
  };

  if (!response.ok || !data.movement || !data.updatedFood || !data.serverDate) {
    throw new ApiError(
      data.message ?? 'Não foi possível registrar a baixa do alimento.',
      response.status,
      data.code ?? 'REGISTER_MOVEMENT_ERROR',
    );
  }

  return {
    movement: data.movement,
    updatedFood: data.updatedFood,
    isDepleted: data.isDepleted ?? data.updatedFood.quantidade === 0,
    serverDate: data.serverDate,
  };
}
