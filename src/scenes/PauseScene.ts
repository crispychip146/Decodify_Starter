import Phaser from 'phaser';
import {
  getAssist,
  toggleCrtScanlines,
  toggleExtendedReach,
  toggleHighContrast,
  toggleReducedEffects,
} from '@/compiler/assist';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import type { GameScene } from '@/scenes/GameScene';
import { Button } from '@/ui/Button';
import { input } from '@/systems/InputManager';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 84, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 164, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 220, 'Restart level', { onClick: () => this.restart() });
    new Button(this, GAME.WIDTH / 2, 276, 'Quit to level select', { onClick: () => this.quit() });

    this.createAssistToggles();

    this.add
      .text(GAME.WIDTH / 2, 488, 'ESC / P  resume      R  restart      Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private createAssistToggles(): void {
    this.add
      .text(GAME.WIDTH / 2, 334, 'ASSIST & ACCESSIBILITY', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#88c0d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const makeToggle = (
      x: number,
      y: number,
      label: string,
      active: boolean,
      onToggle: () => boolean,
    ): void => {
      const bg = this.add
        .rectangle(x, y, 214, 34, active ? 0x184853 : 0x16202e, 0.95)
        .setStrokeStyle(1, active ? 0x68ebff : 0x5c738f)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true });
      const text = this.add
        .text(x, y, `${label}: ${active ? 'ON' : 'OFF'}`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: active ? '#def8ff' : '#c9d6e8',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 1);
      bg.on('pointerdown', () => {
        const next = onToggle();
        bg.setFillStyle(next ? 0x184853 : 0x16202e, 0.95);
        bg.setStrokeStyle(1, next ? 0x68ebff : 0x5c738f);
        text.setText(`${label}: ${next ? 'ON' : 'OFF'}`);
        text.setColor(next ? '#def8ff' : '#c9d6e8');
        bus.emit('assist:changed', {});
      });
    };

    const assist = getAssist();
    makeToggle(GAME.WIDTH / 2 - 116, 374, 'Reduced Flash', assist.reducedEffects, toggleReducedEffects);
    makeToggle(GAME.WIDTH / 2 + 116, 374, 'Extended Reach', assist.extendedReach, toggleExtendedReach);
    makeToggle(GAME.WIDTH / 2 - 116, 418, 'High Contrast', assist.highContrast, toggleHighContrast);
    makeToggle(GAME.WIDTH / 2 + 116, 418, 'CRT Scanlines', assist.crtScanlines, toggleCrtScanlines);
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    const data = (manager.getScene(SCENES.GAME) as GameScene).restartData();
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, data);
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
