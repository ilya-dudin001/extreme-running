import Phaser from 'phaser';
import { App } from '../core/App';
import type { RawInput } from '../input/InputManager';

export const COLORS = {
  ink: 0xf2f1e9, accent: 0xe74c2c, gold: 0xf6c843, dim: 0x90979a, dark: 0x202024, green: 0x8ece6a, blue: 0x4ecdc4,
};

export type FontSize = 'small' | 'big';

export function up(s: string): string {
  return s.toLocaleUpperCase('ru-RU').replace(/Ё/g, 'Ё');
}

export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size: FontSize = 'small', tint: number = COLORS.ink): Phaser.GameObjects.BitmapText {
  const b = scene.add.bitmapText(Math.round(x), Math.round(y), size, up(s));
  b.setTint(tint);
  return b;
}

/** Word-wrapped bitmap text (width in px). */
export function para(scene: Phaser.Scene, x: number, y: number, s: string, width: number, tint: number = COLORS.ink): Phaser.GameObjects.BitmapText {
  const b = scene.add.bitmapText(Math.round(x), Math.round(y), 'small', up(s));
  b.setMaxWidth(width);
  b.setTint(tint);
  return b;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.NineSlice {
  return scene.add.nineslice(Math.round(x), Math.round(y), 'panel', undefined, Math.round(w), Math.round(h), 8, 8, 8, 8).setOrigin(0, 0);
}

export interface MenuItem {
  label: () => string;
  onSelect?: () => void;
  onLeft?: () => void;
  onRight?: () => void;
  enabled?: () => boolean;
  /** optional right-aligned value text */
  value?: () => string;
  id?: string;
}

/**
 * Keyboard / gamepad / pointer navigable vertical menu with arcade styling.
 */
export class MenuList {
  index = 0;
  private texts: Phaser.GameObjects.BitmapText[] = [];
  private values: (Phaser.GameObjects.BitmapText | null)[] = [];
  private cursor: Phaser.GameObjects.BitmapText;
  private hits: Phaser.GameObjects.Zone[] = [];
  private scrollTop = 0;
  private bar: Phaser.GameObjects.Rectangle;

  constructor(
    private scene: Phaser.Scene,
    private items: MenuItem[],
    private x: number,
    private y: number,
    private opts: { spacing?: number; width?: number; size?: FontSize; center?: boolean; visible?: number } = {},
  ) {
    this.cursor = txt(scene, x - 10, y, '>', opts.size ?? 'small', COLORS.gold).setDepth(50).setVisible(false);
    // selection = a full-width bar behind the item (reference-style menus)
    this.bar = scene.add.rectangle(0, y, scene.scale.width, this.spacing, COLORS.accent).setOrigin(0, 0).setDepth(49);
    this.build();
  }

  private get spacing(): number { return this.opts.spacing ?? 14; }
  private get visible(): number { return this.opts.visible ?? 99; }

  private build(): void {
    const size = this.opts.size ?? 'small';
    this.items.forEach((it, i) => {
      const t = txt(this.scene, this.x, this.y + i * this.spacing, it.label(), size).setDepth(50);
      if (this.opts.center) t.setOrigin(0.5, 0);
      this.texts.push(t);
      const v = it.value ? txt(this.scene, this.x + (this.opts.width ?? 200), this.y + i * this.spacing, it.value(), size, COLORS.gold).setOrigin(1, 0).setDepth(50) : null;
      this.values.push(v);
      const zw = this.opts.width ?? 200;
      const z = this.scene.add.zone(this.opts.center ? this.x - zw / 2 : this.x - 12, this.y + i * this.spacing - 2, zw + 16, this.spacing).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      z.on('pointerover', () => { if (this.index !== i) { this.index = i; App.audio.sfx('menu_move'); this.refresh(); } });
      z.on('pointerdown', (p: Phaser.Input.Pointer) => {
        App.audio.unlock();
        this.index = i;
        const item = this.items[i]!;
        if (item.onLeft && item.onRight) {
          const local = p.x - (this.x + zw / 2);
          if (local < 0) item.onLeft(); else item.onRight();
          App.audio.sfx('menu_move');
        } else this.activate();
        this.refresh();
      });
      this.hits.push(z);
    });
    while (!this.isEnabled(this.index) && this.index < this.items.length - 1) this.index++;
    this.refresh();
  }

  private isEnabled(i: number): boolean {
    const it = this.items[i];
    return !!it && (it.enabled ? it.enabled() : true);
  }

  refresh(): void {
    if (this.index < this.scrollTop) this.scrollTop = this.index;
    if (this.index >= this.scrollTop + this.visible) this.scrollTop = this.index - this.visible + 1;
    this.items.forEach((it, i) => {
      const t = this.texts[i]!;
      const row = i - this.scrollTop;
      const vis = row >= 0 && row < this.visible;
      const y = this.y + row * this.spacing;
      t.setText(up(it.label())).setY(y).setVisible(vis);
      const en = this.isEnabled(i);
      t.setTint(!en ? 0x6a707a : COLORS.ink);
      const v = this.values[i];
      if (v && it.value) v.setText(up(it.value())).setY(y).setVisible(vis).setTint(i === this.index ? COLORS.ink : COLORS.gold);
      this.hits[i]!.setY(y - 2).setVisible(vis);
      if (vis) this.hits[i]!.setInteractive(); else this.hits[i]!.disableInteractive();
    });
    const cur = this.texts[this.index];
    if (cur) {
      const left = this.opts.center ? cur.x - cur.width / 2 : cur.x;
      this.cursor.setPosition(left - 10, cur.y);
      this.bar.setY(cur.y - Math.round((this.spacing - cur.height) / 2) - 1).setSize(this.scene.scale.width, this.spacing).setVisible(cur.visible);
    }
  }

  private activate(): void {
    const it = this.items[this.index];
    if (!it || !this.isEnabled(this.index)) { App.audio.sfx('menu_back'); return; }
    if (it.onSelect) { App.audio.sfx('menu_select'); it.onSelect(); }
    else if (it.onRight) { App.audio.sfx('menu_move'); it.onRight(); }
  }

  handle(inp: RawInput): void {
    const p = inp.pressed;
    const n = this.items.length;
    if (p.up || p.down) {
      const d = p.up ? -1 : 1;
      let i = this.index;
      for (let k = 0; k < n; k++) {
        i = (i + d + n) % n;
        if (this.isEnabled(i)) break;
      }
      this.index = i;
      App.audio.sfx('menu_move');
    }
    const it = this.items[this.index];
    if (it && this.isEnabled(this.index)) {
      if (p.left && it.onLeft) { it.onLeft(); App.audio.sfx('menu_move'); }
      if (p.right && it.onRight) { it.onRight(); App.audio.sfx('menu_move'); }
    }
    if (p.confirm || p.action) this.activate();
    this.refresh();
  }

  destroy(): void {
    this.texts.forEach((t) => t.destroy());
    this.values.forEach((v) => v?.destroy());
    this.hits.forEach((h) => h.destroy());
    this.cursor.destroy();
  }
}
