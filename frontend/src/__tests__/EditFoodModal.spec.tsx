import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../features/auth/api/auth.api.ts';
import type {
  CategoryDTO,
  FoodItemDTO,
  UpdateFoodInput,
  UpdateFoodResponse,
} from '../features/estoque/api/foods.api.ts';
import { EditFoodModal } from '../features/estoque/components/EditFoodModal.tsx';
import { FoodsDashboardPage } from '../pages/FoodsDashboardPage.tsx';

afterEach(() => {
  cleanup();
});

const MOCK_SERVER_DATE = '2026-10-08';

const CATEGORIES: CategoryDTO[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    nome: 'Laticínios',
    prazoPadraoDias: 7,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    nome: 'Carne',
    prazoPadraoDias: 2,
  },
];

const QUANTITY_LOCKED_MESSAGE =
  'A quantidade não pode ser alterada diretamente após o registro de movimentações. Utilize a opção de baixa.';

function buildFood(overrides: Partial<FoodItemDTO> = {}): FoodItemDTO {
  const categoria = CATEGORIES[0];
  if (!categoria) {
    throw new Error('Categoria de teste ausente.');
  }

  return {
    id: 'food-1',
    contaId: 'conta-1',
    nome: 'Iogurte Natural',
    categoria,
    quantidade: 3,
    estado: 'FECHADO',
    validadeOriginal: '2026-11-30',
    dataAbertura: null,
    prazoAberturaDias: null,
    dataLimiteEfetiva: '2026-11-30',
    situacao: 'NORMAL',
    diasRestantes: 53,
    emAlerta: false,
    possuiMovimentacoes: false,
    criadoEm: '2026-10-08T12:00:00.000Z',
    atualizadoEm: '2026-10-08T12:00:00.000Z',
    ...overrides,
  };
}

function buildResponse(input: UpdateFoodInput, food: FoodItemDTO): UpdateFoodResponse {
  return {
    food: {
      ...food,
      nome: input.nome,
      categoria: CATEGORIES.find((item) => item.id === input.categoriaId) ?? food.categoria,
      quantidade: input.quantidade,
      estado: input.estado,
      validadeOriginal: input.validadeOriginal,
      dataAbertura: input.dataAbertura,
      prazoAberturaDias: input.prazoAberturaDias,
      dataLimiteEfetiva: input.validadeOriginal,
    },
    serverDate: MOCK_SERVER_DATE,
  };
}

describe('EditFoodModal — US08 Edição de alimento (Issue #49)', () => {
  it('Cenário 1 (US08): edita nome, categoria, validade e quantidade de item sem histórico', async () => {
    const food = buildFood({ quantidade: 3 });
    const updateFoodMock = vi.fn(async (foodId: string, input: UpdateFoodInput) =>
      buildResponse(input, { ...food, id: foodId }),
    );
    const onSuccessMock = vi.fn();
    const onCloseMock = vi.fn();

    render(
      <EditFoodModal
        food={food}
        serverDate={MOCK_SERVER_DATE}
        categories={CATEGORIES}
        onClose={onCloseMock}
        onSuccess={onSuccessMock}
        updateFoodFn={updateFoodMock}
      />,
    );

    const quantityInput = screen.getByLabelText(/quantidade/i) as HTMLInputElement;
    expect(quantityInput.disabled).toBe(false);
    expect(screen.queryByText(QUANTITY_LOCKED_MESSAGE)).toBeNull();

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: '  Iogurte Integral  ' },
    });
    fireEvent.change(screen.getByLabelText(/categoria/i), {
      target: { value: CATEGORIES[1]?.id ?? '' },
    });
    fireEvent.change(screen.getByLabelText(/validade original/i), {
      target: { value: '2026-11-15' },
    });
    fireEvent.change(quantityInput, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => {
      expect(updateFoodMock).toHaveBeenCalledWith(food.id, {
        nome: 'Iogurte Integral',
        categoriaId: CATEGORIES[1]?.id,
        validadeOriginal: '2026-11-15',
        quantidade: 5,
        estado: 'FECHADO',
        dataAbertura: null,
        prazoAberturaDias: null,
      });
    });
    expect(onSuccessMock).toHaveBeenCalledTimes(1);
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it('Cenário 2 (US08/RN15/RNF03): desabilita quantidade com descrição acessível quando há movimentação', async () => {
    const food = buildFood({
      estado: 'ABERTO',
      quantidade: 2,
      dataAbertura: '2026-10-06',
      prazoAberturaDias: 7,
      dataLimiteEfetiva: '2026-10-13',
      possuiMovimentacoes: true,
    });
    const updateFoodMock = vi.fn(async (foodId: string, input: UpdateFoodInput) =>
      buildResponse(input, { ...food, id: foodId }),
    );

    render(
      <EditFoodModal
        food={food}
        serverDate={MOCK_SERVER_DATE}
        categories={CATEGORIES}
        onClose={vi.fn()}
        updateFoodFn={updateFoodMock}
      />,
    );

    const quantityInput = screen.getByLabelText(/quantidade/i) as HTMLInputElement;
    expect(quantityInput.disabled).toBe(true);
    expect(quantityInput.getAttribute('aria-describedby')).toBe('edit-food-quantidade-help');
    expect(screen.getByText(QUANTITY_LOCKED_MESSAGE)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: 'Iogurte Integral' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => {
      expect(updateFoodMock).toHaveBeenCalledWith(food.id, {
        nome: 'Iogurte Integral',
        categoriaId: CATEGORIES[0]?.id,
        validadeOriginal: '2026-11-30',
        quantidade: 2,
        estado: 'ABERTO',
        dataAbertura: '2026-10-06',
        prazoAberturaDias: 7,
      });
    });
  });

  it('Cenário 3 e 4 (US08/RN05/RN10/RN16): não oferece Fechado para item Aberto e bloqueia data futura', async () => {
    const food = buildFood({
      estado: 'ABERTO',
      dataAbertura: '2026-10-06',
      prazoAberturaDias: 7,
      dataLimiteEfetiva: '2026-10-13',
    });
    const updateFoodMock = vi.fn();

    render(
      <EditFoodModal
        food={food}
        serverDate={MOCK_SERVER_DATE}
        categories={CATEGORIES}
        onClose={vi.fn()}
        updateFoodFn={updateFoodMock}
      />,
    );

    const stateSelect = screen.getByLabelText(/estado do alimento/i) as HTMLSelectElement;
    expect(Array.from(stateSelect.options).map((option) => option.textContent)).toEqual(['Aberto']);

    fireEvent.change(screen.getByLabelText(/data de abertura/i), {
      target: { value: '2026-10-09' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(screen.getByRole('alert').textContent).toContain(
      'A data de abertura não pode ser uma data futura.',
    );
    expect(updateFoodMock).not.toHaveBeenCalled();
  });

  it('Cenário 5 (US08/RI01-RI04): rejeita campos obrigatórios vazios e quantidade decimal', async () => {
    const food = buildFood();
    const updateFoodMock = vi.fn();

    render(
      <EditFoodModal
        food={food}
        serverDate={MOCK_SERVER_DATE}
        categories={CATEGORIES}
        onClose={vi.fn()}
        updateFoodFn={updateFoodMock}
      />,
    );

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByRole('alert').textContent).toContain('O nome do alimento é obrigatório.');

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: 'Iogurte Natural' },
    });
    fireEvent.change(screen.getByLabelText(/validade original/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByRole('alert').textContent).toContain(
      'A data de validade original é obrigatória.',
    );

    fireEvent.change(screen.getByLabelText(/validade original/i), {
      target: { value: '2026-11-30' },
    });
    fireEvent.change(screen.getByLabelText(/quantidade/i), { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByRole('alert').textContent).toContain(
      'A quantidade deve ser um número inteiro igual ou superior a 1.',
    );
    expect(updateFoodMock).not.toHaveBeenCalled();
  });

  it('exibe mensagem de erro da API quando a edição é rejeitada', async () => {
    const food = buildFood();
    const updateFoodMock = vi.fn(async () => {
      throw new ApiError(QUANTITY_LOCKED_MESSAGE, 422, 'QUANTITY_LOCKED_BY_MOVEMENTS');
    });

    render(
      <EditFoodModal
        food={food}
        serverDate={MOCK_SERVER_DATE}
        categories={CATEGORIES}
        onClose={vi.fn()}
        updateFoodFn={updateFoodMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(QUANTITY_LOCKED_MESSAGE);
    });
  });

  it('Integração: abre o modal a partir do cartão e substitui o alimento na listagem', async () => {
    const food = buildFood();
    const updateFoodMock = vi.fn(async (foodId: string, input: UpdateFoodInput) =>
      buildResponse(input, { ...food, id: foodId }),
    );

    render(
      <FoodsDashboardPage
        initialFoods={[food]}
        initialCategories={CATEGORIES}
        initialServerDate={MOCK_SERVER_DATE}
        updateFoodFn={updateFoodMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /editar iogurte natural/i }));
    expect(screen.getByRole('dialog', { name: /editar alimento/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: 'Iogurte Integral' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /editar alimento/i })).toBeNull();
    });
    expect(updateFoodMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Iogurte Integral')).toBeTruthy();
    expect(screen.queryByText('Iogurte Natural')).toBeNull();
  });
});
