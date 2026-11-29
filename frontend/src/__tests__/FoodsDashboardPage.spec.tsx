import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../features/auth/api/auth.api.ts';
import {
  fetchFoods,
  type FoodItemDTO,
  type SituacaoValidade,
} from '../features/estoque/api/foods.api.ts';
import { ValidityStatusBadge } from '../features/estoque/components/ValidityStatusBadge.tsx';
import { FoodsDashboardPage } from '../pages/FoodsDashboardPage.tsx';

afterEach(() => {
  cleanup();
});

const SERVER_DATE = '2026-10-08';

function buildFood(
  nome: string,
  situacao: SituacaoValidade,
  dataLimiteEfetiva: string,
  diasRestantes: number,
): FoodItemDTO {
  return {
    id: `00000000-0000-4000-8000-${nome.length.toString().padStart(12, '0')}`,
    contaId: '11111111-1111-4111-8111-111111111111',
    nome,
    categoria: {
      id: '00000000-0000-4000-8000-000000000001',
      nome: 'Laticínios',
      prazoPadraoDias: 7,
    },
    quantidade: 1,
    estado: 'FECHADO',
    validadeOriginal: dataLimiteEfetiva,
    dataAbertura: null,
    prazoAberturaDias: null,
    dataLimiteEfetiva,
    situacao,
    diasRestantes,
    emAlerta: situacao === 'PROXIMO_VENCIMENTO' || situacao === 'VENCE_HOJE',
    possuiMovimentacoes: false,
    criadoEm: '2026-10-01T12:00:00.000Z',
    atualizadoEm: '2026-10-01T12:00:00.000Z',
  };
}

describe('FoodsDashboardPage, FoodCard & ValidityStatusBadge — US10 (Issue #39)', () => {
  it('Cenário 1 (US10 / RN11): deve renderizar os cards na mesma ordem entregue pelo servidor', async () => {
    const fetchFoodsMock = vi.fn(async () => ({
      foods: [
        buildFood('Banana', 'PROXIMO_VENCIMENTO', '2026-10-09', 1),
        buildFood('Aveia', 'NORMAL', '2026-10-20', 12),
        buildFood('Zebra de Chocolate', 'NORMAL', '2026-10-20', 12),
      ],
      serverDate: SERVER_DATE,
    }));

    render(<FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} />);

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(3);
    });

    const names = screen
      .getAllByRole('listitem')
      .map((item) => within(item).getByText(/^(Banana|Aveia|Zebra de Chocolate)$/).textContent);
    expect(names).toEqual(['Banana', 'Aveia', 'Zebra de Chocolate']);
  });

  it('Cenário 2 (US10 / RN04 / RN12 / RNF03): deve exibir ícone + texto + aria-label nos 4 estados de validade', () => {
    const expected: Array<[SituacaoValidade, string]> = [
      ['NORMAL', 'Normal'],
      ['PROXIMO_VENCIMENTO', 'Próximo do vencimento'],
      ['VENCE_HOJE', 'Vence hoje'],
      ['VENCIDO', 'Vencido'],
    ];

    for (const [situacao, label] of expected) {
      const { container, unmount } = render(<ValidityStatusBadge situacao={situacao} />);

      const badge = screen.getByLabelText(`Situação da validade: ${label}`);
      expect(badge.textContent).toBe(label);
      expect(badge.querySelector('svg')).not.toBeNull();
      expect(badge.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(container.querySelectorAll('[data-situacao]')).toHaveLength(1);
      unmount();
    }
  });

  it('Cenário 2 (US10): alimento vencido permanece na lista com badge "Vencido"', async () => {
    const fetchFoodsMock = vi.fn(async () => ({
      foods: [buildFood('Iogurte', 'VENCIDO', '2026-10-05', -3)],
      serverDate: SERVER_DATE,
    }));

    render(<FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} />);

    await waitFor(() => {
      expect(screen.getByText('Iogurte')).toBeDefined();
    });
    expect(screen.getByLabelText('Situação da validade: Vencido')).toBeDefined();
  });

  it('Cenário 3 (US10): deve exibir estado vazio amigável (não é alerta de erro) com CTA de cadastro', async () => {
    const fetchFoodsMock = vi.fn(async () => ({ foods: [], serverDate: SERVER_DATE }));

    render(<FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} />);

    await waitFor(() => {
      expect(screen.getByText('Nenhum alimento cadastrado no momento.')).toBeDefined();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /cadastrar alimento/i })).toBeDefined();
  });

  it('deve exibir alerta de erro técnico quando a listagem falhar, distinto do estado vazio', async () => {
    const fetchFoodsMock = vi.fn(async () => {
      throw new ApiError('Falha ao carregar.', 500, 'INTERNAL_SERVER_ERROR');
    });

    render(<FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Falha ao carregar.');
    });
    expect(screen.queryByText('Nenhum alimento cadastrado no momento.')).toBeNull();
  });

  it('Cliente HTTP fetchFoods: deve enviar GET /api/foods com credentials: "include"', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ foods: [], serverDate: SERVER_DATE }),
    }));

    const result = await fetchFoods(fetchMock as unknown as typeof fetch);

    expect(result.serverDate).toBe(SERVER_DATE);
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3333/api/foods', {
      method: 'GET',
      credentials: 'include',
    });
  });
});
