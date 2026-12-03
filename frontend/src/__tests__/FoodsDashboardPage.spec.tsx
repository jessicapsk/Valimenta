import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../features/auth/api/auth.api.ts';
import {
  fetchFoods,
  type CategoryDTO,
  type EstadoAlimento,
  type FoodItemDTO,
  type SituacaoValidade,
} from '../features/estoque/api/foods.api.ts';
import { ValidityStatusBadge } from '../features/estoque/components/ValidityStatusBadge.tsx';
import { FoodsDashboardPage, type FoodFilters } from '../pages/FoodsDashboardPage.tsx';

afterEach(() => {
  cleanup();
});

const SERVER_DATE = '2026-10-08';

const CATEGORIAS_FIXAS: CategoryDTO[] = [
  { id: '00000000-0000-4000-8000-000000000001', nome: 'Carne', prazoPadraoDias: 2 },
  { id: '00000000-0000-4000-8000-000000000002', nome: 'Hortifruti', prazoPadraoDias: 3 },
  {
    id: '00000000-0000-4000-8000-000000000003',
    nome: 'Enlatados e Conservas',
    prazoPadraoDias: 3,
  },
  { id: '00000000-0000-4000-8000-000000000004', nome: 'Bebidas', prazoPadraoDias: 5 },
  { id: '00000000-0000-4000-8000-000000000005', nome: 'Padaria', prazoPadraoDias: 5 },
  { id: '00000000-0000-4000-8000-000000000006', nome: 'Laticínios', prazoPadraoDias: 7 },
  { id: '00000000-0000-4000-8000-000000000007', nome: 'Outros', prazoPadraoDias: 7 },
  { id: '00000000-0000-4000-8000-000000000008', nome: 'Congelados', prazoPadraoDias: 30 },
  {
    id: '00000000-0000-4000-8000-000000000009',
    nome: 'Grãos e Cereais',
    prazoPadraoDias: 60,
  },
];

function getCategoriaAt(index: number): CategoryDTO {
  const categoria = CATEGORIAS_FIXAS[index];
  if (!categoria) {
    throw new Error(`Categoria de índice ${index} não encontrada.`);
  }
  return categoria;
}

const CATEGORIA_LATICINIOS = getCategoriaAt(5);
const CATEGORIA_CONGELADOS = getCategoriaAt(7);
const CATEGORIA_GRAOS = getCategoriaAt(8);

let foodIdCounter = 0;

function buildFood(
  nome: string,
  situacao: SituacaoValidade,
  dataLimiteEfetiva: string,
  diasRestantes: number,
  estado: EstadoAlimento = 'FECHADO',
  categoria: CategoryDTO = CATEGORIA_LATICINIOS,
): FoodItemDTO {
  return {
    id: `00000000-0000-4000-8000-${(foodIdCounter += 1).toString().padStart(12, '0')}`,
    contaId: '11111111-1111-4111-8111-111111111111',
    nome,
    categoria,
    quantidade: 1,
    estado,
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

    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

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

    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(screen.getByText('Iogurte')).toBeDefined();
    });
    expect(screen.getByLabelText('Situação da validade: Vencido')).toBeDefined();
  });

  it('Cenário 3 (US10): deve exibir estado vazio amigável (não é alerta de erro) com CTA de cadastro', async () => {
    const fetchFoodsMock = vi.fn(async () => ({ foods: [], serverDate: SERVER_DATE }));

    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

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

    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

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

    const result = await fetchFoods({}, fetchMock as unknown as typeof fetch);

    expect(result.serverDate).toBe(SERVER_DATE);
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3333/api/foods', {
      method: 'GET',
      credentials: 'include',
    });
  });

  it('Cliente HTTP fetchFoods: deve enviar ?estado=ABERTO quando o filtro é aplicado', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ foods: [], serverDate: SERVER_DATE }),
    }));

    await fetchFoods({ estado: 'ABERTO' }, fetchMock as unknown as typeof fetch);

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3333/api/foods?estado=ABERTO', {
      method: 'GET',
      credentials: 'include',
    });
  });

  it('Cliente HTTP fetchFoods: deve enviar ?search= com o termo normalizado por trim', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ foods: [], serverDate: SERVER_DATE }),
    }));

    await fetchFoods({ search: '  lei  ' }, fetchMock as unknown as typeof fetch);

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3333/api/foods?search=lei', {
      method: 'GET',
      credentials: 'include',
    });
  });

  it('Cliente HTTP fetchFoods: deve enviar estado e search cumulativamente', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ foods: [], serverDate: SERVER_DATE }),
    }));

    await fetchFoods({ estado: 'ABERTO', search: 'LEITE' }, fetchMock as unknown as typeof fetch);

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3333/api/foods?estado=ABERTO&search=LEITE',
      { method: 'GET', credentials: 'include' },
    );
  });

  it('Cliente HTTP fetchFoods: deve enviar categoriaId cumulativamente com estado e search', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ foods: [], serverDate: SERVER_DATE }),
    }));

    await fetchFoods(
      {
        estado: 'ABERTO',
        categoriaId: CATEGORIA_LATICINIOS.id,
        search: 'LEITE',
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:3333/api/foods?estado=ABERTO&categoriaId=${CATEGORIA_LATICINIOS.id}&search=LEITE`,
      { method: 'GET', credentials: 'include' },
    );
  });
});

describe('Seletor de filtro por estado — US11 (Issue #41)', () => {
  afterEach(() => {
    cleanup();
  });

  const openedFood = buildFood('Iogurte Aberto', 'NORMAL', '2026-10-10', 2, 'ABERTO');
  const closedFood = buildFood('Arroz Fechado', 'NORMAL', '2026-10-20', 12, 'FECHADO');

  function buildFetchFoodsMock(): ReturnType<typeof vi.fn> {
    return vi.fn(async (filters: FoodFilters) => ({
      foods:
        filters.estado === 'ABERTO'
          ? [openedFood]
          : filters.estado === 'FECHADO'
            ? [closedFood]
            : [closedFood, openedFood],
      serverDate: SERVER_DATE,
    }));
  }

  function getFoodNames(): string[] {
    return screen
      .getAllByRole('listitem')
      .map((item) => within(item).getByText(/^(Arroz Fechado|Iogurte Aberto)$/).textContent);
  }

  it('Cenário 1 (US11 / RN05): deve filtrar ABERTO, atualizar aria-pressed e manter a ordenação do servidor', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    const openedButton = screen.getByRole('button', { name: 'Aberto' });
    fireEvent.click(openedButton);

    await waitFor(() => {
      expect(fetchFoodsMock).toHaveBeenLastCalledWith({
        estado: 'ABERTO',
        categoriaId: '',
        search: '',
      });
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
    expect(getFoodNames()).toEqual(['Iogurte Aberto']);
    expect(openedButton.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(screen.getByRole('button', { name: 'Fechado' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('Cenário 2 (US11 / RN05): deve filtrar FECHADO preservando a ordenação por validade', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Fechado' }));

    await waitFor(() => {
      expect(fetchFoodsMock).toHaveBeenLastCalledWith({
        estado: 'FECHADO',
        categoriaId: '',
        search: '',
      });
      expect(getFoodNames()).toEqual(['Arroz Fechado']);
    });
  });

  it('Cenário 3 (US11): deve restaurar o conjunto completo ao selecionar Todos', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Aberto' }));
    await waitFor(() => {
      expect(fetchFoodsMock).toHaveBeenLastCalledWith({
        estado: 'ABERTO',
        categoriaId: '',
        search: '',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    await waitFor(() => {
      expect(fetchFoodsMock).toHaveBeenLastCalledWith({
        estado: 'TODOS',
        categoriaId: '',
        search: '',
      });
      expect(getFoodNames()).toEqual(['Arroz Fechado', 'Iogurte Aberto']);
    });
    expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('Cenário 4 (US11): deve exibir mensagem neutra contextual quando o filtro não possui resultados', async () => {
    const fetchFoodsMock = vi.fn(async (filters: FoodFilters) => ({
      foods: filters.estado === 'ABERTO' ? [] : [closedFood],
      serverDate: SERVER_DATE,
    }));
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Aberto' }));

    await waitFor(() => {
      expect(screen.getByText('Não há alimentos abertos no momento.')).toBeDefined();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Nenhum alimento cadastrado no momento.')).toBeNull();
  });
});

describe('Pesquisa por nome — US12 (Issue #43)', () => {
  afterEach(() => {
    cleanup();
  });

  const leiteDesnatado = buildFood('Leite Desnatado', 'NORMAL', '2026-10-12', 4);
  const leiteIntegral = buildFood('Leite Integral', 'NORMAL', '2026-10-10', 2);
  const queijoMinas = buildFood('Queijo Minas', 'NORMAL', '2026-10-09', 1);
  const leiteAberto = buildFood('Leite Aberto', 'NORMAL', '2026-10-11', 3, 'ABERTO');
  const leiteFechado = buildFood('Leite Fechado', 'NORMAL', '2026-10-13', 5, 'FECHADO');
  const queijoAberto = buildFood('Queijo Aberto', 'NORMAL', '2026-10-14', 6, 'ABERTO');

  function getFoodNames(): string[] {
    return screen
      .getAllByRole('listitem')
      .map(
        (item) =>
          within(item).getByText(
            /^(Leite Desnatado|Leite Integral|Leite Aberto|Leite Fechado|Queijo Minas|Queijo Aberto)$/,
          ).textContent ?? '',
      );
  }

  function typeSearch(term: string): void {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Pesquisar alimento por nome' }), {
      target: { value: term },
    });
  }

  it('Cenário 1 (US12 / RN06 / RN11): deve filtrar por texto parcial e case-insensitive após debounce', async () => {
    render(
      <FoodsDashboardPage
        initialFoods={[leiteIntegral, leiteDesnatado, queijoMinas]}
        initialServerDate={SERVER_DATE}
        initialCategories={CATEGORIAS_FIXAS}
      />,
    );

    expect(getFoodNames()).toEqual(['Leite Integral', 'Leite Desnatado', 'Queijo Minas']);

    typeSearch('lei');
    expect(getFoodNames()).toEqual(['Leite Integral', 'Leite Desnatado', 'Queijo Minas']);

    await waitFor(
      () => {
        expect(getFoodNames()).toEqual(['Leite Integral', 'Leite Desnatado']);
      },
      { timeout: 1000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Limpar pesquisa' }));
    expect(getFoodNames()).toEqual(['Leite Integral', 'Leite Desnatado', 'Queijo Minas']);

    typeSearch('LEITE');
    await waitFor(
      () => {
        expect(getFoodNames()).toEqual(['Leite Integral', 'Leite Desnatado']);
      },
      { timeout: 1000 },
    );
  });

  it('Cenário 2 (US12 / US11): deve aplicar busca e estado cumulativamente preservando a ordenação', async () => {
    render(
      <FoodsDashboardPage
        initialFoods={[leiteAberto, leiteFechado, queijoAberto]}
        initialServerDate={SERVER_DATE}
        initialCategories={CATEGORIAS_FIXAS}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aberto' }));
    expect(getFoodNames()).toEqual(['Leite Aberto', 'Queijo Aberto']);

    typeSearch('lei');
    await waitFor(
      () => {
        expect(getFoodNames()).toEqual(['Leite Aberto']);
      },
      { timeout: 1000 },
    );
    expect(screen.getByRole('button', { name: 'Aberto' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('Cenário 3 (US12): deve exibir mensagem exata e neutra quando o termo não corresponde', async () => {
    render(
      <FoodsDashboardPage
        initialFoods={[leiteDesnatado, queijoMinas]}
        initialServerDate={SERVER_DATE}
        initialCategories={CATEGORIAS_FIXAS}
      />,
    );

    typeSearch('Iogurte de Morango');

    await waitFor(
      () => {
        expect(
          screen.getByText('Nenhum alimento encontrado para o termo pesquisado.'),
        ).toBeDefined();
      },
      { timeout: 1000 },
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Nenhum alimento cadastrado no momento.')).toBeNull();
    expect(
      screen.queryByText('Cadastre o primeiro alimento para acompanhar a validade.'),
    ).toBeNull();
  });

  it('Cenário 4 (US12): deve limpar a pesquisa imediatamente preservando o estado ativo', async () => {
    render(
      <FoodsDashboardPage
        initialFoods={[leiteAberto, leiteFechado, queijoAberto]}
        initialServerDate={SERVER_DATE}
        initialCategories={CATEGORIAS_FIXAS}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aberto' }));
    typeSearch('lei');
    await waitFor(
      () => {
        expect(getFoodNames()).toEqual(['Leite Aberto']);
      },
      { timeout: 1000 },
    );

    const clearButton = screen.getByRole('button', { name: 'Limpar pesquisa' });
    fireEvent.click(clearButton);

    expect(
      (screen.getByRole('searchbox', { name: 'Pesquisar alimento por nome' }) as HTMLInputElement)
        .value,
    ).toBe('');
    expect(getFoodNames()).toEqual(['Leite Aberto', 'Queijo Aberto']);
    expect(screen.getByRole('button', { name: 'Aberto' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.queryByRole('button', { name: 'Limpar pesquisa' })).toBeNull();
  });
});

describe('Seletor de categoria — US13 (Issue #45)', () => {
  const leiteFechado = buildFood(
    'Leite Fechado',
    'NORMAL',
    '2026-10-09',
    1,
    'FECHADO',
    CATEGORIA_LATICINIOS,
  );
  const queijoMinas = buildFood(
    'Queijo Minas',
    'NORMAL',
    '2026-10-10',
    2,
    'FECHADO',
    CATEGORIA_LATICINIOS,
  );
  const leiteAberto = buildFood(
    'Leite Aberto',
    'NORMAL',
    '2026-10-11',
    3,
    'ABERTO',
    CATEGORIA_LATICINIOS,
  );
  const leiteDesnatado = buildFood(
    'Leite Desnatado',
    'NORMAL',
    '2026-10-12',
    4,
    'FECHADO',
    CATEGORIA_LATICINIOS,
  );
  const arrozIntegral = buildFood(
    'Arroz Integral',
    'NORMAL',
    '2026-10-13',
    5,
    'FECHADO',
    CATEGORIA_GRAOS,
  );
  const arrozAberto = buildFood(
    'Arroz Aberto',
    'NORMAL',
    '2026-10-14',
    6,
    'ABERTO',
    CATEGORIA_GRAOS,
  );

  const ALL_FOODS = [
    leiteFechado,
    queijoMinas,
    leiteAberto,
    leiteDesnatado,
    arrozIntegral,
    arrozAberto,
  ];

  function buildFetchFoodsMock(): ReturnType<typeof vi.fn> {
    return vi.fn(async (filters: FoodFilters) => ({
      foods: ALL_FOODS.filter(
        (food) =>
          (!filters.categoriaId || food.categoria.id === filters.categoriaId) &&
          (filters.estado === 'TODOS' || food.estado === filters.estado) &&
          (!filters.search ||
            food.nome.toLowerCase().includes(filters.search.trim().toLowerCase())),
      ),
      serverDate: SERVER_DATE,
    }));
  }

  function getFoodNames(): string[] {
    return screen
      .getAllByRole('listitem')
      .map(
        (item) =>
          within(item).getByText(
            /^(Leite Fechado|Queijo Minas|Leite Aberto|Leite Desnatado|Arroz Integral|Arroz Aberto)$/,
          ).textContent ?? '',
      );
  }

  function selectCategoria(categoriaId: string): void {
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por categoria' }), {
      target: { value: categoriaId },
    });
  }

  it('Cenário 1 (US13 / RN13 / RN11): deve listar apenas a categoria selecionada mantendo a ordenação', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(10);
    expect(options[0]?.textContent).toBe('Todas as categorias');
    expect(options.map((option) => option.textContent)).toContain('Congelados');

    await waitFor(() => {
      expect(getFoodNames()).toHaveLength(6);
    });

    selectCategoria(CATEGORIA_LATICINIOS.id);

    await waitFor(() => {
      expect(fetchFoodsMock).toHaveBeenLastCalledWith({
        estado: 'TODOS',
        categoriaId: CATEGORIA_LATICINIOS.id,
        search: '',
      });
      expect(getFoodNames()).toEqual([
        'Leite Fechado',
        'Queijo Minas',
        'Leite Aberto',
        'Leite Desnatado',
      ]);
    });
  });

  it('Cenário 2 (US13): deve restaurar todas as categorias ao selecionar a opção padrão', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(getFoodNames()).toHaveLength(6);
    });

    selectCategoria(CATEGORIA_LATICINIOS.id);
    await waitFor(() => {
      expect(getFoodNames()).toHaveLength(4);
    });

    selectCategoria('');

    await waitFor(() => {
      expect(fetchFoodsMock).toHaveBeenLastCalledWith({
        estado: 'TODOS',
        categoriaId: '',
        search: '',
      });
      expect(getFoodNames()).toEqual([
        'Leite Fechado',
        'Queijo Minas',
        'Leite Aberto',
        'Leite Desnatado',
        'Arroz Integral',
        'Arroz Aberto',
      ]);
    });
  });

  it('Cenário 3 (US13 / US11 / US12): deve combinar categoria, estado e busca cumulativamente', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(getFoodNames()).toHaveLength(6);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Aberto' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Pesquisar alimento por nome' }), {
      target: { value: 'lei' },
    });
    selectCategoria(CATEGORIA_LATICINIOS.id);

    await waitFor(
      () => {
        expect(fetchFoodsMock).toHaveBeenLastCalledWith({
          estado: 'ABERTO',
          categoriaId: CATEGORIA_LATICINIOS.id,
          search: 'lei',
        });
        expect(getFoodNames()).toEqual(['Leite Aberto']);
      },
      { timeout: 1000 },
    );
  });

  it('Cenário 4 (US13): deve exibir mensagem neutra quando a categoria não possui itens ativos', async () => {
    const fetchFoodsMock = buildFetchFoodsMock();
    render(
      <FoodsDashboardPage fetchFoodsFn={fetchFoodsMock} initialCategories={CATEGORIAS_FIXAS} />,
    );

    await waitFor(() => {
      expect(getFoodNames()).toHaveLength(6);
    });

    selectCategoria(CATEGORIA_CONGELADOS.id);

    await waitFor(() => {
      expect(screen.getByText('Nenhum alimento cadastrado nesta categoria.')).toBeDefined();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Nenhum alimento cadastrado no momento.')).toBeNull();
    expect(
      screen.queryByText('Cadastre o primeiro alimento para acompanhar a validade.'),
    ).toBeNull();
  });
});
