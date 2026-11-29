import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { correctOpeningDate } from '../features/estoque/api/foods.api.ts';
import type {
  CategoryDTO,
  FoodItemDTO,
  SituacaoValidade,
} from '../features/estoque/api/foods.api.ts';
import { EditOpeningDateModal } from '../features/estoque/components/EditOpeningDateModal.tsx';
import { FoodCard } from '../features/estoque/components/FoodCard.tsx';
import { FoodsDashboardPage } from '../pages/FoodsDashboardPage.tsx';

const SERVER_DATE = '2026-10-08';

const CATEGORIA: CategoryDTO = {
  id: '00000000-0000-4000-8000-000000000006',
  nome: 'Laticínios',
  prazoPadraoDias: 7,
};

function buildFood(params: {
  nome: string;
  situacao: SituacaoValidade;
  dataAbertura: string;
  dataLimiteEfetiva: string;
  estado?: 'ABERTO' | 'FECHADO';
}): FoodItemDTO {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    contaId: '22222222-2222-4222-8222-222222222222',
    nome: params.nome,
    categoria: CATEGORIA,
    quantidade: 2,
    estado: params.estado ?? 'ABERTO',
    validadeOriginal: '2026-11-30',
    dataAbertura: params.dataAbertura,
    prazoAberturaDias: 7,
    dataLimiteEfetiva: params.dataLimiteEfetiva,
    situacao: params.situacao,
    diasRestantes: params.situacao === 'NORMAL' ? 7 : 3,
    emAlerta: params.situacao !== 'NORMAL',
    possuiMovimentacoes: false,
    criadoEm: '2026-10-06T12:00:00.000Z',
    atualizadoEm: '2026-10-06T12:00:00.000Z',
  };
}

describe('Correção da data de abertura — US07 (Issue #47)', () => {
  afterEach(() => {
    cleanup();
  });

  const openedFood = buildFood({
    nome: 'Iogurte Natural',
    situacao: 'NORMAL',
    dataAbertura: '2026-10-06',
    dataLimiteEfetiva: '2026-10-15',
  });

  const closedFood = buildFood({
    nome: 'Arroz Integral',
    situacao: 'NORMAL',
    dataAbertura: '2026-10-06',
    dataLimiteEfetiva: '2026-11-30',
    estado: 'FECHADO',
  });

  it('Cenário 3 (US07 / RN05): deve exibir a ação apenas para alimentos no estado ABERTO', () => {
    const onCorrectOpeningDate = vi.fn();

    const { rerender } = render(
      <FoodCard food={openedFood} onCorrectOpeningDate={onCorrectOpeningDate} />,
    );
    const action = screen.getByRole('button', {
      name: 'Corrigir data de abertura de Iogurte Natural',
    });
    fireEvent.click(action);
    expect(onCorrectOpeningDate).toHaveBeenCalledWith(openedFood);

    rerender(<FoodCard food={closedFood} onCorrectOpeningDate={onCorrectOpeningDate} />);
    expect(screen.queryByRole('button', { name: /corrigir data de abertura/i })).toBeNull();
  });

  it('Cenário 2 (US07 / RN10 / RN16): deve bloquear data futura sem chamar a API', async () => {
    const correctOpeningDateFn = vi.fn(async () => ({
      food: openedFood,
      serverDate: SERVER_DATE,
    }));

    render(
      <EditOpeningDateModal
        food={openedFood}
        serverDate={SERVER_DATE}
        onClose={vi.fn()}
        correctOpeningDateFn={correctOpeningDateFn}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByLabelText(/^Data de abertura/);
    expect((input as HTMLInputElement).value).toBe('2026-10-06');

    fireEvent.change(input, { target: { value: '2026-10-09' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar correção' }));

    expect(within(dialog).getByRole('alert').textContent).toBe(
      'A data de abertura não pode ser uma data futura.',
    );
    expect(correctOpeningDateFn).not.toHaveBeenCalled();
  });

  it('Cenário 1 (US07): deve atualizar data limite e badge da situação após a confirmação', async () => {
    const correctedFood = buildFood({
      nome: 'Iogurte Natural',
      situacao: 'PROXIMO_VENCIMENTO',
      dataAbertura: '2026-10-04',
      dataLimiteEfetiva: '2026-10-11',
    });
    const correctOpeningDateFn = vi.fn(async () => ({
      food: correctedFood,
      serverDate: SERVER_DATE,
    }));

    render(
      <FoodsDashboardPage
        initialFoods={[openedFood]}
        initialCategories={[]}
        initialServerDate={SERVER_DATE}
        correctOpeningDateFn={correctOpeningDateFn}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Corrigir data de abertura de Iogurte Natural',
      }),
    );

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^Data de abertura/), {
      target: { value: '2026-10-04' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => {
      expect(correctOpeningDateFn).toHaveBeenCalledWith(openedFood.id, {
        dataAbertura: '2026-10-04',
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByText('Próximo do vencimento')).toBeDefined();
      expect(screen.getByText(/Data limite: 11\/10\/2026/)).toBeDefined();
    });
  });

  it('Cliente HTTP correctOpeningDate: deve enviar PATCH com credentials include', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ food: openedFood, serverDate: SERVER_DATE }),
    }));

    const result = await correctOpeningDate(
      openedFood.id,
      { dataAbertura: '2026-10-04' },
      fetchMock as unknown as typeof fetch,
    );

    expect(result.food.id).toBe(openedFood.id);
    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:3333/api/foods/${openedFood.id}/opening-date`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ dataAbertura: '2026-10-04' }),
      },
    );
  });
});
