import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../features/auth/api/auth.api.ts';
import {
  createFood,
  fetchCategories,
  type CategoryDTO,
  type CreateFoodInput,
  type CreateFoodResponse,
  type FoodItemDTO,
} from '../features/estoque/api/foods.api.ts';
import { CreateFoodModal } from '../features/estoque/components/CreateFoodModal.tsx';

afterEach(() => {
  cleanup();
});

const MOCK_SERVER_DATE = '2026-10-08';

const DEFAULT_CATEGORY: CategoryDTO = {
  id: '00000000-0000-4000-8000-000000000001',
  nome: 'Laticínios',
  prazoPadraoDias: 7,
};

const MOCK_CATEGORIES: CategoryDTO[] = [
  DEFAULT_CATEGORY,
  {
    id: '00000000-0000-4000-8000-000000000002',
    nome: 'Carne',
    prazoPadraoDias: 2,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    nome: 'Grãos e Cereais',
    prazoPadraoDias: 60,
  },
];

function buildMockFoodItem(input: CreateFoodInput): FoodItemDTO {
  const category = MOCK_CATEGORIES.find((c) => c.id === input.categoriaId) ?? DEFAULT_CATEGORY;
  return {
    id: '99999999-9999-4999-8999-999999999999',
    contaId: '11111111-1111-4111-8111-111111111111',
    nome: input.nome,
    categoria: category,
    quantidade: input.quantidade ?? 1,
    estado: input.estado ?? 'FECHADO',
    validadeOriginal: input.validadeOriginal,
    dataAbertura: input.dataAbertura ?? null,
    prazoAberturaDias: input.prazoAberturaDias ?? null,
    dataLimiteEfetiva: input.validadeOriginal,
    situacao: 'NORMAL',
    diasRestantes: 10,
    emAlerta: false,
    criadoEm: '2026-10-08T12:00:00.000Z',
    atualizadoEm: '2026-10-08T12:00:00.000Z',
  };
}

describe('CreateFoodModal & ExpiredFoodConfirmDialog — US05 Cadastrar Alimento (Issue #33)', () => {
  it('Cenário 1 (US05): deve submeter alimento FECHADO com quantidade em branco (assumindo padrão 1 no backend) e acionar onSuccess/onClose', async () => {
    const fetchCategoriesMock = vi.fn(async () => ({
      categories: MOCK_CATEGORIES,
      serverDate: MOCK_SERVER_DATE,
    }));
    const createFoodMock = vi.fn(async (input: CreateFoodInput): Promise<CreateFoodResponse> => ({
      food: buildMockFoodItem(input),
      serverDate: MOCK_SERVER_DATE,
    }));
    const onSuccessMock = vi.fn();
    const onCloseMock = vi.fn();

    render(
      <CreateFoodModal
        isOpen
        onClose={onCloseMock}
        onSuccess={onSuccessMock}
        fetchCategoriesFn={fetchCategoriesMock}
        createFoodFn={createFoodMock}
      />,
    );

    await waitFor(() => {
      expect(fetchCategoriesMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: '  Leite Integral  ' },
    });
    fireEvent.change(screen.getByLabelText(/validade original/i), {
      target: { value: '2026-10-25' },
    });

    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));

    await waitFor(() => {
      expect(createFoodMock).toHaveBeenCalledWith({
        nome: 'Leite Integral',
        categoriaId: MOCK_CATEGORIES[0]?.id,
        validadeOriginal: '2026-10-25',
        estado: 'FECHADO',
      });
    });

    expect(onSuccessMock).toHaveBeenCalledTimes(1);
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it('Cenário 2 (US05 / RN14): ao selecionar a categoria "Carne" e marcar "Já está aberto", deve pré-preencher a data do servidor e o prazo sugerido de 2 dias', async () => {
    const fetchCategoriesMock = vi.fn(async () => ({
      categories: MOCK_CATEGORIES,
      serverDate: MOCK_SERVER_DATE,
    }));
    const createFoodMock = vi.fn(async (input: CreateFoodInput): Promise<CreateFoodResponse> => ({
      food: buildMockFoodItem(input),
      serverDate: MOCK_SERVER_DATE,
    }));

    render(
      <CreateFoodModal
        isOpen
        onClose={vi.fn()}
        fetchCategoriesFn={fetchCategoriesMock}
        createFoodFn={createFoodMock}
      />,
    );

    await waitFor(() => {
      expect(fetchCategoriesMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: 'Patinho Moído' },
    });

    // Seleciona categoria Carne (prazoPadraoDias = 2)
    fireEvent.change(screen.getByLabelText(/categoria/i), {
      target: { value: '00000000-0000-4000-8000-000000000002' },
    });

    fireEvent.change(screen.getByLabelText(/validade original/i), {
      target: { value: '2026-10-18' },
    });

    // Marca "Já está aberto"
    fireEvent.click(screen.getByLabelText(/já está aberto/i));

    const dataAberturaInput = screen.getByLabelText(/data de abertura/i) as HTMLInputElement;
    const prazoInput = screen.getByLabelText(/prazo após abertura/i) as HTMLInputElement;

    expect(dataAberturaInput.value).toBe('2026-10-08');
    expect(prazoInput.value).toBe('2');

    // Troca categoria para Grãos e Cereais (60 dias) com checkbox aberto marcado
    fireEvent.change(screen.getByLabelText(/categoria/i), {
      target: { value: '00000000-0000-4000-8000-000000000003' },
    });
    expect(prazoInput.value).toBe('60');

    // Volta para Carne (2 dias) e submete
    fireEvent.change(screen.getByLabelText(/categoria/i), {
      target: { value: '00000000-0000-4000-8000-000000000002' },
    });
    expect(prazoInput.value).toBe('2');

    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));

    await waitFor(() => {
      expect(createFoodMock).toHaveBeenCalledWith({
        nome: 'Patinho Moído',
        categoriaId: '00000000-0000-4000-8000-000000000002',
        validadeOriginal: '2026-10-18',
        estado: 'ABERTO',
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 2,
      });
    });
  });

  it('Cenário 3, 5 e 6 (US05 / RN10 / RI01–RI04): deve bloquear campos obrigatórios vazios, quantidade inválida (0, negativa ou decimal) e data de abertura futura', async () => {
    const fetchCategoriesMock = vi.fn(async () => ({
      categories: MOCK_CATEGORIES,
      serverDate: MOCK_SERVER_DATE,
    }));
    const createFoodMock = vi.fn();

    render(
      <CreateFoodModal
        isOpen
        onClose={vi.fn()}
        fetchCategoriesFn={fetchCategoriesMock}
        createFoodFn={createFoodMock}
      />,
    );

    await waitFor(() => {
      expect(fetchCategoriesMock).toHaveBeenCalledTimes(1);
    });

    // Cenário 5: Nome vazio
    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));
    expect(screen.getByRole('alert').textContent).toContain('O nome do alimento é obrigatório.');

    // Cenário 5: Validade original vazia
    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: 'Arroz' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));
    expect(screen.getByRole('alert').textContent).toContain(
      'A data de validade original é obrigatória.',
    );

    // Cenário 6: Quantidade inválida (0 e decimal 1.5)
    fireEvent.change(screen.getByLabelText(/validade original/i), {
      target: { value: '2026-11-10' },
    });
    fireEvent.change(screen.getByLabelText(/quantidade/i), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));
    expect(screen.getByRole('alert').textContent).toContain(
      'A quantidade deve ser um número inteiro igual ou superior a 1.',
    );

    fireEvent.change(screen.getByLabelText(/quantidade/i), {
      target: { value: '1.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));
    expect(screen.getByRole('alert').textContent).toContain(
      'A quantidade deve ser um número inteiro igual ou superior a 1.',
    );

    // Cenário 3: Data de abertura futura (RN10)
    fireEvent.change(screen.getByLabelText(/quantidade/i), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByLabelText(/já está aberto/i));
    fireEvent.change(screen.getByLabelText(/data de abertura/i), {
      target: { value: '2026-10-09' }, // > MOCK_SERVER_DATE (2026-10-08)
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));
    expect(screen.getByRole('alert').textContent).toContain(
      'A data de abertura não pode ser uma data futura.',
    );

    expect(createFoodMock).not.toHaveBeenCalled();
  });

  it('Cenário 4 (US05): ao receber HTTP 422 EXPIRED_CONFIRMATION_REQUIRED, deve abrir o modal de confirmação e reenviar com confirmarVencido: true ao clicar em "Confirmar cadastro"', async () => {
    const fetchCategoriesMock = vi.fn(async () => ({
      categories: MOCK_CATEGORIES,
      serverDate: MOCK_SERVER_DATE,
    }));

    const createFoodMock = vi.fn(async (input: CreateFoodInput): Promise<CreateFoodResponse> => {
      if (!input.confirmarVencido) {
        throw new ApiError(
          'A data informada já está vencida. Deseja cadastrar este alimento mesmo assim?',
          422,
          'EXPIRED_CONFIRMATION_REQUIRED',
        );
      }
      return {
        food: buildMockFoodItem(input),
        serverDate: MOCK_SERVER_DATE,
      };
    });

    const onSuccessMock = vi.fn();
    const onCloseMock = vi.fn();

    render(
      <CreateFoodModal
        isOpen
        onClose={onCloseMock}
        onSuccess={onSuccessMock}
        fetchCategoriesFn={fetchCategoriesMock}
        createFoodFn={createFoodMock}
      />,
    );

    await waitFor(() => {
      expect(fetchCategoriesMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(screen.getByLabelText(/nome do alimento/i), {
      target: { value: 'Iogurte Natural' },
    });
    fireEvent.change(screen.getByLabelText(/validade original/i), {
      target: { value: '2026-10-01' },
    });

    fireEvent.click(screen.getByRole('button', { name: /salvar alimento/i }));

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeDefined();
    });

    expect(
      screen.getByText(
        'A data informada já está vencida. Deseja cadastrar este alimento mesmo assim?',
      ),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /confirmar cadastro/i }));

    await waitFor(() => {
      expect(createFoodMock).toHaveBeenCalledTimes(2);
      expect(createFoodMock).toHaveBeenLastCalledWith({
        nome: 'Iogurte Natural',
        categoriaId: MOCK_CATEGORIES[0]?.id,
        validadeOriginal: '2026-10-01',
        estado: 'FECHADO',
        confirmarVencido: true,
      });
    });

    expect(onSuccessMock).toHaveBeenCalledTimes(1);
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it('Cliente HTTP (fetchCategories e createFood): deve enviar credentials: "include" para manter sessão por cookie HttpOnly', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          categories: MOCK_CATEGORIES,
          serverDate: MOCK_SERVER_DATE,
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          food: buildMockFoodItem({
            nome: 'Leite',
            categoriaId: DEFAULT_CATEGORY.id,
            validadeOriginal: '2026-10-20',
          }),
          serverDate: MOCK_SERVER_DATE,
        }),
      } as Response);

    const catResult = await fetchCategories(fetchMock as unknown as typeof fetch);
    expect(catResult.serverDate).toBe(MOCK_SERVER_DATE);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'http://localhost:3333/api/categories', {
      method: 'GET',
      credentials: 'include',
    });

    await createFood(
      {
        nome: 'Leite',
        categoriaId: DEFAULT_CATEGORY.id,
        validadeOriginal: '2026-10-20',
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'http://localhost:3333/api/foods',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    );
  });
});
