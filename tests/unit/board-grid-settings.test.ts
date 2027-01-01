import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import BoardGrid from '../../src/board/BoardGrid.vue';
import ChessBoard from '../../src/chess/ChessBoard.vue';
import { ChessPosition } from '../../src/chess/position';
import { reloadSettings, updateSettings } from '../../src/lib/settings';
import DraughtsBoard from '../../src/draughts/ui/DraughtsBoard.vue';
import { startPosition } from '../../src/draughts';
import * as sound from '../../src/lib/sound';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  reloadSettings();
});

const props = { n: 8, label: 'тест', pieces: { d1: 'wR', g8: 'bK' } };

describe('доска и настройки', () => {
  it('координаты выключены — меток полей нет, включены — есть', async () => {
    const wrapper = mount(BoardGrid, { props });
    expect(wrapper.findAll('.tag').length).toBe(16);
    updateSettings({ coordinates: false });
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll('.tag').length).toBe(0);
  });

  it('доска 10×10 подписана номерами полей 1–50, без букв; 8×8 — буквами', async () => {
    const big = mount(DraughtsBoard, { props: { position: startPosition('international'), label: 'т' } });
    expect(big.findAll('.tag').length).toBe(50);
    expect(big.get('[data-square="b10"] .tag').text()).toBe('1');
    expect(big.get('[data-square="e5"] .tag').text()).toBe('28');
    expect(big.get('[data-square="i1"] .tag').text()).toBe('50');
    expect(big.find('.tag--file').exists()).toBe(false);
    updateSettings({ coordinates: false });
    await big.vm.$nextTick();
    expect(big.findAll('.tag').length).toBe(0);
    updateSettings({ coordinates: true });
    const small = mount(DraughtsBoard, { props: { position: startPosition('russian'), label: 'т' } });
    expect(small.get('[data-square="a1"] .tag--file').text()).toBe('a');
  });

  it('шахматная доска без темы в props берёт тему из настроек, явная тема важнее', async () => {
    updateSettings({ boardTheme: 'blue' });
    const position = ChessPosition.start();
    const fromSettings = mount(ChessBoard, { props: { position, label: 'т' } });
    expect(fromSettings.get('.frame').classes()).toContain('board-theme--blue');
    const explicit = mount(ChessBoard, { props: { position, label: 'т', theme: 'gray' as const } });
    expect(explicit.get('.frame').classes()).toContain('board-theme--gray');
  });

  it('звук — только когда новая позиция получилась одним ходом', async () => {
    const play = vi.spyOn(sound, 'playSound').mockImplementation(() => undefined);
    const start = ChessPosition.fromFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    const wrapper = mount(ChessBoard, { props: { position: start, label: 'т' } });
    const mate = start.play('d1', 'd8')!.position;
    await wrapper.setProps({ position: mate });
    expect(play).toHaveBeenLastCalledWith('move');
    // Сброс к началу и новая задача — не ход
    await wrapper.setProps({ position: start });
    await wrapper.setProps({ position: ChessPosition.start() });
    expect(play).toHaveBeenCalledTimes(1);
  });
});
