import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { generateBugChamber } from '@/ai/bugChamber';
import { loadGhost } from '@/compiler/ghost';
import { playSound } from '@/core/sfx';
import { WORLDS, registerLevel, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every level in the world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private loadingChamber = false;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.cameras.main.fadeIn(180, 0, 0, 0);
    const theme = resolveTheme('terminal');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 52, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 92, 'Beat a level to unlock the next one', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#e6f0ff',
      })
      .setOrigin(0.5);

    let worldIndex = 0;
    for (const world of WORLDS) {
      this.add
        .text(GAME.WIDTH / 2, 134 + worldIndex * 210, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#ffe9a8',
        })
        .setOrigin(0.5);

      world.levels.forEach((level, localIndex) => {
        this.createCard(world, level, localIndex, 168 + worldIndex * 210 + 108);
      });
      worldIndex += 1;
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        '← → select   ENTER play   1-9 quick   G AI Bug Chamber   U unlock all   ESC back',
        { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.createBugChamberButton();

    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-G', () => void this.launchBugChamber());
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(world: World, level: LevelDef, localIndex: number, baseY: number): void {
    const unlocked = save.isUnlocked(level.id);
    const count = world.levels.length;
    const twoRow = count > 5;
    const colsTop = twoRow ? Math.ceil(count / 2) : count;
    const row = twoRow && localIndex >= colsTop ? 1 : 0;
    const rowCount = twoRow ? (row === 0 ? colsTop : count - colsTop) : count;
    const col = row === 0 ? localIndex : localIndex - colsTop;
    const gap = 16;
    const width = Math.min(
      twoRow ? 204 : 230,
      Math.floor((GAME.WIDTH - 48 - gap * (rowCount - 1)) / rowCount),
    );
    const height = twoRow ? 116 : 168;
    const total = rowCount * width + (rowCount - 1) * gap;
    const x = GAME.WIDTH / 2 - total / 2 + width / 2 + col * (width + gap);
    const y = twoRow ? 214 + row * 130 : baseY;

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, twoRow ? -12 : -22, level.name, {
        fontFamily: GAME.FONT,
        fontSize: twoRow ? '15px' : '22px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 18 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const statsLabel = best
      ? width < 160
        ? `${best.coins}c · ${best.score}`
        : `${best.coins} coins  ·  ${best.score} pts`
      : 'not played';
    const hasGhost = loadGhost(level.id) !== null;
    const badgeLabel = unlocked ? (hasGhost ? 'PLAY  ·  GHOST' : 'PLAY') : 'LOCKED';
    const stats = this.add
      .text(0, twoRow ? 18 : 34, statsLabel, {
        fontFamily: GAME.MONO,
        fontSize: twoRow ? '11px' : '12px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, twoRow ? height / 2 - 14 : height / 2 - 26, badgeLabel, {
        fontFamily: GAME.FONT,
        fontSize: twoRow ? '11px' : '14px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  private move(delta: number): void {
    playSound('ui');
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private createBugChamberButton(): void {
    const bg = this.add
      .rectangle(GAME.WIDTH / 2, 456, 290, 34, 0x132b38, 0.95)
      .setStrokeStyle(1.5, 0x68ebff)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(GAME.WIDTH / 2, 456, '[G]  AI BUG REPORT CHAMBER', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#bff5ff',
      })
      .setOrigin(0.5);
    bg.on('pointerdown', () => void this.launchBugChamber());
  }

  private async launchBugChamber(): Promise<void> {
    if (this.loadingChamber) return;
    this.loadingChamber = true;
    const { level, source } = await generateBugChamber();
    this.loadingChamber = false;
    if (!this.scene.isActive()) return;
    registerLevel(level);
    gameState.startRun(level.id);
    this.scene.start(SCENES.GAME, { levelId: level.id });
    this.time.delayedCall(250, () => {
      // Inform player whether chamber came from live AI or validated offline preset.
      void source;
    });
  }
}
