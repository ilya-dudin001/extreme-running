import Phaser from 'phaser';
import './style.css';
import { App } from './core/App';
import { layout, VIEW_H, VIEW_W } from './ui/Layout';
import { BootScene, PreloadScene } from './scenes/BootScene';
import { BriefingScene, CharacterScene, LocationScene, MainMenuScene, MissionScene, SplashScene } from './scenes/MenuScenes';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { CreditsScene, HowToScene, PauseScene, RecordsScene, ResultsScene } from './scenes/OverlayScenes';
import { SettingsScene } from './scenes/SettingsScene';
import { TournamentScene } from './scenes/TournamentScene';
import { LabScene, ValidatorScene } from './scenes/DevScenes';
import { registerServiceWorker } from './core/pwa';

App.init();

const scenes: Phaser.Types.Scenes.SceneType[] = [
  BootScene, PreloadScene, SplashScene, MainMenuScene, CharacterScene, LocationScene, MissionScene, BriefingScene,
  GameScene, HudScene, PauseScene, ResultsScene, RecordsScene, SettingsScene, HowToScene, CreditsScene, TournamentScene,
];
if (App.dev) scenes.push(LabScene, ValidatorScene);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#202024',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: { mode: Phaser.Scale.NONE, width: VIEW_W, height: VIEW_H },
  input: { keyboard: true, touch: true, gamepad: false, activePointers: 4 },
  fps: { target: 60, smoothStep: true },
  audio: { noAudio: true },
  render: { pixelArt: true, antialias: false, powerPreference: 'high-performance' },
  scene: scenes,
  callbacks: {
    postBoot: (g) => {
      layout.init(g);
      // WebGL context loss: Phaser restores textures; we pause the run meanwhile
      g.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); App.audio.suspend(); });
      g.canvas.addEventListener('webglcontextrestored', () => App.audio.resume());
    },
  },
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) App.audio.suspend();
  else App.audio.resume();
});
window.addEventListener('pointerdown', () => App.audio.unlock(), { capture: true });
window.addEventListener('keydown', (e) => {
  App.audio.unlock();
  if (e.code === 'F11') { e.preventDefault(); if (game.scale.isFullscreen) game.scale.stopFullscreen(); else game.scale.startFullscreen(); }
}, { capture: true });

(window as unknown as { __URBAN_FLOW_GAME__?: Phaser.Game }).__URBAN_FLOW_GAME__ = game;
if (!App.dev && !App.testMode) registerServiceWorker();
