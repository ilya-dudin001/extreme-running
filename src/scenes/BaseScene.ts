import Phaser from 'phaser';
import { App } from '../core/App';
import type { RawInput } from '../input/InputManager';
import { t } from '../localization/i18n';
import { COLORS, txt } from '../ui/widgets';
import type { TimeOfDay } from '../levels/types';

export const MENU_BG = 0x2c3540;
export const MENU_SKYLINE = 0x232a33;

/** Shared helpers for menu scenes: polled input, transitions, animated backdrop. */
export abstract class BaseScene extends Phaser.Scene {
  protected far?: Phaser.GameObjects.TileSprite;
  protected mid?: Phaser.GameObjects.TileSprite;
  private leaving = false;

  /**
   * Flat menu backdrop (the reference menus are one loud flat colour with a city
   * silhouette and switch instantly): our own slate base, a dark skyline at the
   * bottom, a thin accent line. time/theme only pick the skyline shape.
   */
  protected backdrop(time: TimeOfDay = 'sunset', theme = 'city', dim = 0.35): void {
    const W = this.scale.width, Hh = this.scale.height;
    void dim;
    this.add.rectangle(0, 0, W, Hh, MENU_BG).setOrigin(0, 0);
    const midKey = this.textures.exists(`mid_${theme}_${time}`) ? `mid_${theme}_${time}` : `mid_city_${time}`;
    this.mid = this.add.tileSprite(0, Hh - 150, W, 190, midKey).setOrigin(0, 0).setTintFill(MENU_SKYLINE);
    this.add.rectangle(0, Hh - 2, W, 2, COLORS.accent).setOrigin(0, 0);
    this.leaving = false;
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: this.scene.key };
  }

  protected title(key: string): Phaser.GameObjects.BitmapText {
    // a flat title bar across the top
    this.add.rectangle(0, 4, this.scale.width, 24, 0x1d232b).setOrigin(0, 0);
    return txt(this, this.scale.width / 2, 8, t(key), 'big', COLORS.gold).setOrigin(0.5, 0);
  }

  protected footer(s: string): Phaser.GameObjects.BitmapText {
    return txt(this, this.scale.width / 2, this.scale.height - 12, s, 'small', COLORS.dim).setOrigin(0.5, 0);
  }

  go(key: string, data?: object): void {
    if (this.leaving) return;
    this.leaving = true;
    App.input.flush();
    this.scene.start(key, data); // instant, no fades
  }

  /** Override to handle polled input each frame. */
  protected tick(_inp: RawInput, _dt: number): void { /* override */ }

  override update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    if (this.mid) this.mid.tilePositionX += dt * 4;
    const inp = App.input.poll();
    if (Object.values(inp.pressed).some(Boolean)) App.audio.unlock();
    if (!this.leaving) this.tick(inp, dt);
  }
}
