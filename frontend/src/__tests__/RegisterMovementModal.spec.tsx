import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FoodsEmptyPlaceholderView } from '../App.tsx';
import {
  registerMovement,
  type RegisterMovementInput,
  type RegisterMovementResponse,
} from '../features/baixas/api/movements.api.ts';
import { RegisterMovementModal } from '../features/baixas/components/RegisterMovementModal.tsx';
import type { FoodItemDTO } from '../features/estoque/api/foods.api.ts';

afterEach(() => {
  cleanup();
});

const MOCK_SERVER_DATE = '2026-10-08';

const NORMAL_FOOD: FoodItemDTO = {
  id: '22222222-2222-4222-8222-222222222222',
  contaId: '11111111-1111-4111-8111-111111111111',
  nome: 'Maçã Gala',
  categoria: {
    id: '00000000-0000-4000-8000-000000000002',
    nome: 'Hortifruti',
    prazoPadraoDias: 3,
  },
  quantidade: 3,
  estado: 'FECHADO',
  validadeOriginal: '2026-10-20',
  dataAbertura: null,
  prazoAberturaDias: null,
  dataLimiteEfetiva: '2026-10-20',
  situacao: 'NORMAL',
  diasRestantes: 12,
  emAlerta: false,
  criadoEm: '2026-10-08T12:00:00.000Z',
  atualizadoEm: '2026-10-08T12:00:00.000Z',
};

const EXPIRED_FOOD: FoodItemDTO = {
  ...NORMAL_FOOD,
  id: '33333333-3333-4333-8333-333333333333',
  nome: 'Queijo Minas',
  categoria: {
    id: '00000000-0000-4000-8000-000000000001',
    nome: 'Laticínios',
    prazoPadraoDias: 7,
  },
  quantidade: 2,
  validadeOriginal: '2026-10-04',
  dataLimiteEfetiva: '2026-10-04',
  situacao: 'VENCIDO',
  diasRestantes: -4,
  emAlerta: false,
};

function buildMockMovementResponse(
  food: FoodItemDTO,
  input: RegisterMovementInput,
): RegisterMovementResponse {
  const newQty = food.quantidade - input.quantidade;
  return {
    movement: {
      id: '88888888-8888-4888-8888-888888888888',
      contaId: food.contaId,
      alimentoId: food.id,
      tipo: input.tipo,
      quantidade: input.quantidade,
      dataHora: '2026-10-08T14:00:00.000Z',
      motivoDescarte: input.motivoDescarte ?? null,
      descricaoOutro: input.descricaoOutro ?? null,
      nomeSnapshot: food.nome,
      categoriaSnapshot: food.categoria.nome,
    },
    updatedFood: {
      ...food,
      quantidade: newQty,
    },
    isDepleted: newQty === 0,
    serverDate: MOCK_SERVER_DATE,
  };
}

describe('RegisterMovementModal & Listagem — US14 Registrar Consumo ou Descarte (Issue #37)', () => {
  it('Cenário 1 (US14): deve registrar consumo parcial sem exigir motivo e atualizar a quantidade restante na listagem', async () => {
    const registerMovementMock = vi.fn(async (_foodId: string, input: RegisterMovementInput) =>
      buildMockMovementResponse(NORMAL_FOOD, input),
    );

    render(
      <FoodsEmptyPlaceholderView
        initialFoods={[NORMAL_FOOD]}
        initialServerDate={MOCK_SERVER_DATE}
        registerMovementFn={registerMovementMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /registrar baixa de maçã gala/i }));

    fireEvent.change(screen.getByLabelText(/^quantidade/i), {
      target: { value: '2' },
    });

    fireEvent.click(screen.getByRole('button', { name: /confirmar baixa/i }));

    await waitFor(() => {
      expect(registerMovementMock).toHaveBeenCalledWith(NORMAL_FOOD.id, {
        tipo: 'CONSUMO',
        quantidade: 2,
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/Qtd: 1 • Fechado/i)).toBeDefined();
    });
  });

  it('Cenário 2 (US14 / RN09): ao selecionar "Descarte" para um alimento com situação VENCIDO, deve pré-selecionar automaticamente o motivo "Vencimento"', async () => {
    const registerMovementMock = vi.fn(async (_foodId: string, input: RegisterMovementInput) =>
      buildMockMovementResponse(EXPIRED_FOOD, input),
    );

    render(
      <RegisterMovementModal
        food={EXPIRED_FOOD}
        onClose={vi.fn()}
        registerMovementFn={registerMovementMock}
      />,
    );

    // VENCIDO: Descarte já vem selecionado por padrão (proteção contra cliques rápidos)
    expect((screen.getByLabelText(/^descarte$/i) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/queijo minas \(2 disponíveis\)/i)).toBeDefined();

    fireEvent.click(screen.getByLabelText(/^descarte$/i));

    const motivoSelect = screen.getByLabelText(/motivo do descarte/i) as HTMLSelectElement;
    expect(motivoSelect.value).toBe('VENCIMENTO');

    fireEvent.click(screen.getByRole('button', { name: /confirmar baixa/i }));

    await waitFor(() => {
      expect(registerMovementMock).toHaveBeenCalledWith(EXPIRED_FOOD.id, {
        tipo: 'DESCARTE',
        quantidade: 1,
        motivoDescarte: 'VENCIMENTO',
      });
    });
  });

  it('Cenário 3 e 5 (US14 / RN09 / RI03): deve bloquear quantidade inválida/superior ao saldo e exigir descrição textual ao selecionar o motivo "Outro"', async () => {
    const registerMovementMock = vi.fn(async (_foodId: string, input: RegisterMovementInput) =>
      buildMockMovementResponse(NORMAL_FOOD, input),
    );

    render(
      <RegisterMovementModal
        food={NORMAL_FOOD}
        onClose={vi.fn()}
        registerMovementFn={registerMovementMock}
      />,
    );

    // Cenário 5: Quantidade 4 quando há 3
    fireEvent.change(screen.getByLabelText(/^quantidade/i), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar baixa/i }));
    expect(screen.getByRole('alert').textContent).toBe(
      'A quantidade deve ser um número inteiro entre 1 e o total disponível (3).',
    );

    // Corrige quantidade e escolhe Descarte -> Outro sem descrição (Cenário 3)
    fireEvent.change(screen.getByLabelText(/^quantidade/i), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByLabelText(/^descarte$/i));

    const motivoSelect = screen.getByLabelText(/motivo do descarte/i) as HTMLSelectElement;
    // Alimento NORMAL não pré-seleciona VENCIMENTO
    expect(motivoSelect.value).toBe('');

    fireEvent.change(motivoSelect, { target: { value: 'OUTRO' } });
    fireEvent.click(screen.getByRole('button', { name: /confirmar baixa/i }));

    expect(screen.getByRole('alert').textContent).toBe(
      "Para o motivo 'Outro', é obrigatório preencher uma descrição.",
    );
    expect(registerMovementMock).not.toHaveBeenCalled();

    // Preenche descrição e confirma
    fireEvent.change(screen.getByLabelText(/descreva o motivo/i), {
      target: { value: '  Queda acidental  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar baixa/i }));

    await waitFor(() => {
      expect(registerMovementMock).toHaveBeenCalledWith(NORMAL_FOOD.id, {
        tipo: 'DESCARTE',
        quantidade: 1,
        motivoDescarte: 'OUTRO',
        descricaoOutro: 'Queda acidental',
      });
    });
  });

  it('Cenário 4 (US14 / RN20): ao confirmar uma baixa total (quantidade === disponível), deve remover imediatamente o card da lista de alimentos ativos', async () => {
    const registerMovementMock = vi.fn(async (_foodId: string, input: RegisterMovementInput) =>
      buildMockMovementResponse(EXPIRED_FOOD, input),
    );

    render(
      <FoodsEmptyPlaceholderView
        initialFoods={[EXPIRED_FOOD]}
        initialServerDate={MOCK_SERVER_DATE}
        registerMovementFn={registerMovementMock}
      />,
    );

    expect(screen.getByText('Queijo Minas')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /registrar baixa de queijo minas/i }));
    fireEvent.click(screen.getByLabelText(/^descarte$/i));
    fireEvent.change(screen.getByLabelText(/^quantidade/i), {
      target: { value: '2' },
    });

    fireEvent.click(screen.getByRole('button', { name: /confirmar baixa/i }));

    await waitFor(() => {
      expect(screen.queryByText('Queijo Minas')).toBeNull();
      expect(screen.getByText(/nenhum alimento cadastrado no momento\./i)).toBeDefined();
    });
  });

  it('Cliente HTTP registerMovement: deve enviar POST /api/foods/:id/movements com credentials: "include"', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => buildMockMovementResponse(NORMAL_FOOD, { tipo: 'CONSUMO', quantidade: 1 }),
    }));

    const result = await registerMovement(
      NORMAL_FOOD.id,
      { tipo: 'CONSUMO', quantidade: 1 },
      fetchMock as unknown as typeof fetch,
    );

    expect(result.movement.tipo).toBe('CONSUMO');
    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:3333/api/foods/${NORMAL_FOOD.id}/movements`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    );
  });
});
