import type Phaser from 'phaser';
import { App } from '../core/App';
import type { VKey } from '../input/InputManager';
import { t } from '../localization/i18n';

export const VIEW_W = 480;
export const VIEW_H = 270;

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

/**
 * Responsive layout: integer-ish pixel scaling of the 480x270 canvas,
 * portrait handling (canvas on top, touch pad below), safe areas,
 * and the DOM multitouch controls.
 */
export class Layout {
  private game: Phaser.Game | null = null;

  init(game: Phaser.Game): void {
    this.game = game;
    const relayout = () => this.relayout();
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', () => setTimeout(relayout, 120));
    window.visualViewport?.addEventListener('resize', relayout);
    window.addEventListener('urbanflow:settings', relayout);
    this.bindTouch();
    this.relayout();
  }

  touchEnabled(): boolean {
    const mode = App.save.data.settings.touch;
    return mode === 'on' || (mode === 'auto' && isTouchDevice());
  }

  relayout(): void {
    const body = document.body;
    const s = App.save.data.settings;
    const vw = window.innerWidth, vh = window.innerHeight;
    const portrait = vh > vw * 1.1;
    const touch = this.touchEnabled();
    body.classList.toggle('portrait', portrait);
    body.classList.toggle('touch-on', touch);
    body.classList.toggle('left-handed', s.leftHanded);
    body.style.setProperty('--touch-scale', String(s.touchSize));
    body.style.setProperty('--touch-opacity', String(s.touchOpacity));
    const hint = document.getElementById('rotate-hint');
    if (hint) hint.textContent = t('portrait.hint');
    const game = this.game;
    if (!game) return;
    const availW = vw;
    const availH = portrait ? (touch ? vh * 0.56 : vh) : vh;
    let scale = Math.min(availW / VIEW_W, availH / VIEW_H);
    const fl = Math.floor(scale);
    if (fl >= 1 && fl / scale > 0.88) scale = fl;
    const canvas = game.canvas;
    canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
    game.scale.refresh();
  }

  setInGame(v: boolean): void {
    document.body.classList.toggle('in-game', v);
  }

  private bindTouch(): void {
    const root = document.getElementById('touch');
    if (!root) return;
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.tbtn'));
    for (const b of buttons) {
      const key = b.dataset.key as VKey;
      const active = new Set<number>();
      const down = (e: PointerEvent) => {
        e.preventDefault();
        App.audio.unlock();
        try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        active.add(e.pointerId);
        App.input.lastDevice = 'touch';
        App.input.press(key, `touch:${key}:${e.pointerId}`);
        b.classList.add('down');
        if (navigator.vibrate && key !== 'pause') { try { navigator.vibrate(8); } catch { /* ignore */ } }
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        active.delete(e.pointerId);
        App.input.release(key, `touch:${key}:${e.pointerId}`);
        if (active.size === 0) b.classList.remove('down');
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    // block page gestures inside the game shell
    const stop = (e: Event) => { if ((e.target as HTMLElement)?.closest?.('#shell')) e.preventDefault(); };
    document.addEventListener('touchmove', stop, { passive: false });
    document.addEventListener('gesturestart', stop as EventListener, { passive: false } as AddEventListenerOptions);
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }
}

export const layout = new Layout();
