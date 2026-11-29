import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FoodsEmptyPlaceholderView } from '../App.tsx';
import {
  openFood,
  type FoodItemDTO,
  type OpenFoodInput,
  type OpenFoodResponse,
} from '../features/estoque/api/foods.api.ts';
import { OpenFoodModal } from '../features/estoque/components/OpenFoodModal.tsx';

afterEach(() => {
  cleanup();
});

const MOCK_SERVER_DATE = '2026-10-08';

const CLOSED_MILK_LOT: FoodItemDTO = {
  id: '22222222-2222-4222-8222-222222222222',
  contaId: '11111111-1111-4111-8111-111111111111',
  nome: 'Leite Integral',
  categoria: {
    id: '00000000-0000-4000-8000-000000000001',
    nome: 'Laticínios',
    prazoPadraoDias: 7,
  },
  quantidade: 3,
  estado: 'FECHADO',
  validadeOriginal: '2026-12-10',
  dataAbertura: null,
  prazoAberturaDias: null,
  dataLimiteEfetiva: '2026-12-10',
  situacao: 'NORMAL',
  diasRestantes: 63,
  emAlerta: false,
  criadoEm: '2026-10-08T12:00:00.000Z',
  atualizadoEm: '2026-10-08T12:00:00.000Z',
};

const CLOSED_SAUCE_LOT: FoodItemDTO = {
  ...CLOSED_MILK_LOT,
  id: '55555555-5555-4555-8555-555555555555',
  nome: 'Molho de Tomate',
  categoria: {
    id: '00000000-0000-4000-8000-000000000004',
    nome: 'Enlatados e Conservas',
    prazoPadraoDias: 7,
  },
  quantidade: 2,
  validadeOriginal: '2026-10-10', // menor que dataAbertura (2026-10-08) + 7 dias (2026-10-15)
  dataLimiteEfetiva: '2026-10-10',
};

const ALREADY_OPEN_YOGURT: FoodItemDTO = {
  ...CLOSED_MILK_LOT,
  id: '33333333-3333-4333-8333-333333333333',
  nome: 'Iogurte Aberto',
  quantidade: 1,
  estado: 'ABERTO',
  dataAbertura: '2026-10-08',
  prazoAberturaDias: 7,
  dataLimiteEfetiva: '2026-10-15',
};

describe('OpenFoodModal & Listagem — US06 Registrar Abertura (Issue #35)', () => {
  it('Cenário 1 (US06): fluxo integrado de Abertura Total atualiza o lote na listagem para Aberto, remove o botão "Registrar Abertura" e respeita RN03 quando validadeOriginal < limitePosAbertura', async () => {
    const fetchCategoriesFallbackMock = vi.fn(async () => ({
      categories: [CLOSED_SAUCE_LOT.categoria],
      serverDate: MOCK_SERVER_DATE,
    }));

    const openFoodMock = vi.fn(
      async (foodId: string, input: OpenFoodInput): Promise<OpenFoodResponse> => ({
        openedFood: {
          ...CLOSED_SAUCE_LOT,
          id: foodId,
          quantidade: input.quantidade,
          estado: 'ABERTO',
          dataAbertura: input.dataAbertura,
          prazoAberturaDias: input.prazoAberturaDias,
          dataLimiteEfetiva: '2026-10-10',
        },
        remainingClosedFood: null,
        serverDate: MOCK_SERVER_DATE,
      }),
    );

    // Renderiza com initialServerDate vazio para validar o fallback RN16 de OpenFoodModal
    render(
      <FoodsEmptyPlaceholderView
        initialFoods={[CLOSED_SAUCE_LOT]}
        initialServerDate=""
        initialCategories={[CLOSED_SAUCE_LOT.categoria]}
        openFoodFn={openFoodMock}
        fetchCategoriesFn={fetchCategoriesFallbackMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /registrar abertura de molho de tomate/i }));

    await waitFor(() => {
      expect(fetchCategoriesFallbackMock).toHaveBeenCalledTimes(1);
      expect((screen.getByLabelText(/data de abertura/i) as HTMLInputElement).value).toBe(
        MOCK_SERVER_DATE,
      );
    });

    // Verifica RN03 na prévia: validadeOriginal (10/10/2026) < limitePosAbertura (15/10/2026) -> 10/10/2026
    const previewSection = screen.getByRole('region', {
      name: /resumo prévio da nova data limite efetiva/i,
    });
    expect(previewSection.textContent).toContain('Validade original: 10/10/2026');
    expect(previewSection.textContent).toContain('Limite pós-abertura: 15/10/2026');
    expect(previewSection.textContent).toContain('Nova Data Limite Efetiva: 10/10/2026');

    fireEvent.change(screen.getByLabelText(/quantidade a abrir/i), {
      target: { value: '2' },
    });

    // Na abertura total (2 de 2), não deve exibir mensagem de unidades fechadas restantes
    expect(previewSection.textContent).not.toContain('Restarão');

    fireEvent.click(screen.getByRole('button', { name: /confirmar abertura/i }));

    await waitFor(() => {
      expect(openFoodMock).toHaveBeenCalledWith(CLOSED_SAUCE_LOT.id, {
        quantidade: 2,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      });
    });

    // Verifica que na tela o grupo passou para Aberto e o botão Registrar Abertura desapareceu (RN05)
    await waitFor(() => {
      expect(screen.getByText(/• Qtd: 2 • Aberto/i)).toBeDefined();
      expect(
        screen.queryByRole('button', { name: /registrar abertura de molho de tomate/i }),
      ).toBeNull();
    });
  });

  it('Cenário 2 (US06 / RN08): fluxo integrado de Abertura Parcial mantém o lote original Fechado com 2 unidades e adiciona o novo lote Aberto com 1 unidade na listagem', async () => {
    const openFoodMock = vi.fn(
      async (foodId: string, input: OpenFoodInput): Promise<OpenFoodResponse> => ({
        openedFood: {
          ...CLOSED_MILK_LOT,
          id: '44444444-4444-4444-8444-444444444444',
          quantidade: input.quantidade,
          estado: 'ABERTO',
          dataAbertura: input.dataAbertura,
          prazoAberturaDias: input.prazoAberturaDias,
          dataLimiteEfetiva: '2026-10-15',
        },
        remainingClosedFood: {
          ...CLOSED_MILK_LOT,
          id: foodId,
          quantidade: 2,
          estado: 'FECHADO',
        },
        serverDate: MOCK_SERVER_DATE,
      }),
    );

    render(
      <FoodsEmptyPlaceholderView
        initialFoods={[CLOSED_MILK_LOT]}
        initialServerDate={MOCK_SERVER_DATE}
        openFoodFn={openFoodMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /registrar abertura de leite integral/i }));

    const previewSection = screen.getByRole('region', {
      name: /resumo prévio da nova data limite efetiva/i,
    });
    expect(previewSection.textContent).toContain('Validade original: 10/12/2026');
    expect(previewSection.textContent).toContain('Limite pós-abertura: 15/10/2026');
    expect(previewSection.textContent).toContain('Nova Data Limite Efetiva: 15/10/2026');
    expect(previewSection.textContent).toContain(
      'Restarão 2 unidade(s) fechada(s) no lote original.',
    );

    fireEvent.click(screen.getByRole('button', { name: /confirmar abertura/i }));

    await waitFor(() => {
      expect(screen.getByText(/• Qtd: 2 • Fechado/i)).toBeDefined();
      expect(screen.getByText(/• Qtd: 1 • Aberto/i)).toBeDefined();
    });
  });

  it('Cenário 3 e 4 (US06): deve validar e bloquear quantidade superior à disponível e data de abertura futura', async () => {
    const openFoodMock = vi.fn();

    render(
      <OpenFoodModal
        food={CLOSED_MILK_LOT}
        serverDate={MOCK_SERVER_DATE}
        onClose={vi.fn()}
        openFoodFn={openFoodMock}
      />,
    );

    // Cenário 3: Quantidade 4 quando há 3 disponíveis
    fireEvent.change(screen.getByLabelText(/quantidade a abrir/i), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar abertura/i }));

    expect(screen.getByRole('alert').textContent).toBe(
      'A quantidade informada não pode ser superior à quantidade disponível (3 unidades).',
    );

    // Cenário 4: Data de abertura futura (RN10)
    fireEvent.change(screen.getByLabelText(/quantidade a abrir/i), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText(/data de abertura/i), {
      target: { value: '2026-10-09' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar abertura/i }));

    expect(screen.getByRole('alert').textContent).toBe(
      'A data de abertura não pode ser uma data futura.',
    );
    expect(openFoodMock).not.toHaveBeenCalled();
  });

  it('Cenário 5 (US06 / RN05): deve exibir botão "Registrar Abertura" apenas para alimentos FECHADOS e ocultá-lo completamente para itens já ABERTOS', () => {
    render(
      <FoodsEmptyPlaceholderView
        initialFoods={[CLOSED_MILK_LOT, ALREADY_OPEN_YOGURT]}
        initialServerDate={MOCK_SERVER_DATE}
      />,
    );

    expect(
      screen.getByRole('button', { name: /registrar abertura de leite integral/i }),
    ).toBeDefined();
    expect(
      screen.queryByRole('button', { name: /registrar abertura de iogurte aberto/i }),
    ).toBeNull();

    const { container } = render(
      <OpenFoodModal food={ALREADY_OPEN_YOGURT} serverDate={MOCK_SERVER_DATE} onClose={vi.fn()} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('Cliente HTTP openFood: deve enviar POST /api/foods/:id/open com credentials: "include"', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        openedFood: {
          ...CLOSED_MILK_LOT,
          estado: 'ABERTO',
          dataAbertura: '2026-10-08',
          prazoAberturaDias: 7,
          dataLimiteEfetiva: '2026-10-15',
        },
        remainingClosedFood: null,
        serverDate: MOCK_SERVER_DATE,
      }),
    }));

    const result = await openFood(
      CLOSED_MILK_LOT.id,
      {
        quantidade: 3,
        dataAbertura: '2026-10-08',
        prazoAberturaDias: 7,
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(result.openedFood.estado).toBe('ABERTO');
    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:3333/api/foods/${CLOSED_MILK_LOT.id}/open`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    );
  });
});
