import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import BoardGrid from '../../src/board/BoardGrid.vue';

// Доска 800×800: клетка 100px, a8 в левом верхнем углу
function at(square: string) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square.slice(1));
  return { clientX: file * 100 + 50, clientY: (8 - rank) * 100 + 50, pointerId: 1, isPrimary: true };
}

function setup(targets: Record<string, string[]>) {
  const wrapper = mount(BoardGrid, {
    props: {
      n: 8,
      label: 'тест',
      interactive: true,
      pieces: { d1: 'wR', g1: 'wK' },
      targetsOf: (from: string) => targets[from] ?? [],
    },
    attachTo: document.body,
  });
  const grid = wrapper.get('.grid');
  (grid.element as HTMLElement).getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 800, height: 800, right: 800, bottom: 800, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  const tap = async (sq: string) => {
    await grid.trigger('pointerdown', at(sq));
    await grid.trigger('pointerup', at(sq));
  };
  return { wrapper, grid, tap };
}

describe('BoardGrid', () => {
  it('тап по фигуре, затем по клетке — ход', async () => {
    const { wrapper, tap } = setup({ d1: ['d8', 'd2'] });
    await tap('d1');
    expect(wrapper.get('[data-square="d1"]').classes()).toContain('cell--go');
    expect(wrapper.get('[data-square="d8"]').classes()).toContain('cell--go');
    await tap('d8');
    expect(wrapper.emitted('move')).toEqual([[{ from: 'd1', to: 'd8' }]]);
  });

  it('тап на недоступную клетку снимает выбор без хода', async () => {
    const { wrapper, tap } = setup({ d1: ['d8'] });
    await tap('d1');
    await tap('e2');
    expect(wrapper.emitted('move')).toBeUndefined();
    expect(wrapper.get('[data-square="d1"]').classes()).not.toContain('cell--go');
  });

  it('повторный тап по выбранной фигуре снимает выбор', async () => {
    const { wrapper, tap } = setup({ d1: ['d8'] });
    await tap('d1');
    await tap('d1');
    expect(wrapper.get('[data-square="d1"]').classes()).not.toContain('cell--go');
  });

  it('перетаскивание на доступную клетку — ход', async () => {
    const { wrapper, grid } = setup({ d1: ['d8'] });
    await grid.trigger('pointerdown', at('d1'));
    await grid.trigger('pointermove', at('d5'));
    await grid.trigger('pointerup', at('d8'));
    expect(wrapper.emitted('move')).toEqual([[{ from: 'd1', to: 'd8' }]]);
  });

  it('фигура без ходов не выбирается', async () => {
    const { wrapper, tap } = setup({ d1: ['d8'] });
    await tap('g1');
    expect(wrapper.get('[data-square="g1"]').classes()).not.toContain('cell--go');
  });

  it('без interactive доска не реагирует', async () => {
    const wrapper = mount(BoardGrid, { props: { n: 8, label: 'т', pieces: { d1: 'wR' }, targetsOf: () => ['d8'] } });
    await wrapper.get('.grid').trigger('pointerdown', at('d1'));
    expect(wrapper.get('[data-square="d1"]').classes()).not.toContain('cell--go');
  });

  it('10×10: координаты a–j и 1–10, a1 тёмная', () => {
    const wrapper = mount(BoardGrid, { props: { n: 10, label: 'т', pieces: {} } });
    expect(wrapper.findAll('.cell')).toHaveLength(100);
    expect(wrapper.get('[data-square="a1"]').classes()).toContain('cell--dark');
    expect(wrapper.get('[data-square="j1"] .tag--file').text()).toBe('j');
    expect(wrapper.get('[data-square="a10"] .tag--rank').text()).toBe('10');
  });
});
