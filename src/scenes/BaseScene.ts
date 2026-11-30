import Phaser from 'phaser';
import { App } from '../core/App';
import type { RawInput } from '../input/InputManager';
import { t } from '../localization/i18n';
import { COLORS, txt } from '../ui/widgets';
import type { TimeOfDay } from '../levels/types';

/** Shared helpers for menu scenes: polled input, transitions, animated backdrop. */
export abstract class BaseScene extends Phaser.Scene {
  protected far?: Phaser.GameObjects.TileSprite;
  protected mid?: Phaser.GameObjects.TileSprite;
  private leaving = false;

  protected backdrop(time: TimeOfDay = 'sunset', theme = 'city', dim = 0.35): void {
    const W = this.scale.width, Hh = this.scale.height;
    this.add.image(0, 0, `sky_${time}`).setOrigin(0, 0).setDisplaySize(W, Hh);
    const farKey = this.textures.exists(`far_${theme}_${time}`) ? `far_${theme}_${time}` : `far_city_${time}`;
    const midKey = this.textures.exists(`mid_${theme}_${time}`) ? `mid_${theme}_${time}` : `mid_city_${time}`;
    this.far = this.add.tileSprite(0, Hh - 170, W, 150, farKey).setOrigin(0, 0);
    this.mid = this.add.tileSprite(0, Hh - 180, W, 190, midKey).setOrigin(0, 0);
    this.add.rectangle(0, 0, W, Hh, COLORS.dark, dim).setOrigin(0, 0);
    this.leaving = false;
    this.cameras.main.fadeIn(180, 32, 32, 36);
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: this.scene.key };
  }

  protected title(key: string): Phaser.GameObjects.BitmapText {
    return txt(this, this.scale.width / 2, 10, t(key), 'big', COLORS.gold).setOrigin(0.5, 0);
  }

  protected footer(s: string): Phaser.GameObjects.BitmapText {
    return txt(this, this.scale.width / 2, this.scale.height - 12, s, 'small', COLORS.dim).setOrigin(0.5, 0);
  }

  go(key: string, data?: object): void {
    if (this.leaving) return;
    this.leaving = true;
    App.input.flush();
    this.cameras.main.fadeOut(140, 32, 32, 36);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(key, data));
  }

  /** Override to handle polled input each frame. */
  protected tick(_inp: RawInput, _dt: number): void { /* override */ }

  override update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    if (this.far) this.far.tilePositionX += dt * 6;
    if (this.mid) this.mid.tilePositionX += dt * 14;
    const inp = App.input.poll();
    if (Object.values(inp.pressed).some(Boolean)) App.audio.unlock();
    if (!this.leaving) this.tick(inp, dt);
  }
}
