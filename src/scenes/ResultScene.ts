import Phaser from 'phaser';
import { debuggerEnabled, requestPrReview } from '@/ai/debugger';
import {
  buildCommitMessage,
  evaluateAchievements,
  fallbackPrReview,
  formatRunTime,
} from '@/compiler/ranking';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import type { RunResult } from '@/types';

/** End-of-level Build Report, Test-Suite Achievements, and AI PR Review screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.cameras.main.fadeIn(180, 0, 0, 0);
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const levelName = level?.name ?? data.levelId;
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const stats = data.compilerStats;
    const hasRank = Boolean(complete && stats?.rank);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(
        GAME.WIDTH / 2,
        52,
        complete ? (next ? 'LEVEL COMPLETE' : 'RELEASE BUILD v1.0.0') : 'BUILD FAILED',
        {
          fontFamily: GAME.FONT,
          fontSize: '42px',
          fontStyle: 'bold',
          color: complete ? '#b7f0c8' : '#ffb4b4',
          stroke: '#0b1220',
          strokeThickness: 8,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const warnings = stats?.deaths ?? 0;
    const subtitle =
      complete && stats
        ? `${levelName}  ·  0 errors, ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`
        : levelName;

    this.add
      .text(GAME.WIDTH / 2, 90, subtitle, {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (hasRank && stats?.rank) {
      const rankColors = { GOLD: '#ffd166', SILVER: '#dbe7ff', BRONZE: '#f4a261' };
      const rank = stats.rank;
      this.add
        .text(GAME.WIDTH / 2, 120, `RANK ${rank}`, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: rankColors[rank],
          backgroundColor: '#0b1220cc',
          padding: { x: 14, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    // Compact 2-column stats grid (max 3 rows -> guaranteed zero overlap)
    const fmt = (label: string, value: string | number) =>
      `${label.padEnd(14, ' ')}${String(value).padStart(7, ' ')}`;

    const leftLines = complete
      ? [fmt('Coins', data.coins), fmt('Score', data.score), fmt('Lives', data.lives)]
      : [fmt('Coins', data.coins), fmt('Score', data.score)];

    if (stats) {
      const rightLines = [
        fmt('Clear time', formatRunTime(stats.elapsedMs ?? 0)),
        fmt('Patches', stats.patches),
        fmt('Deaths', stats.deaths),
      ];
      this.add
        .text(GAME.WIDTH / 2 - 140, 148, leftLines.join('\n'), {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#dbe7ff',
          align: 'left',
          lineSpacing: 6,
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.overlay);
      this.add
        .text(GAME.WIDTH / 2 + 140, 148, rightLines.join('\n'), {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#dbe7ff',
          align: 'left',
          lineSpacing: 6,
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.overlay);
    } else {
      this.add
        .text(GAME.WIDTH / 2, 154, leftLines.join('\n'), {
          fontFamily: GAME.MONO,
          fontSize: '15px',
          color: '#dbe7ff',
          align: 'left',
          lineSpacing: 7,
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.overlay);
    }

    if (complete && stats) {
      // Test-suite style achievements strip
      const checks = evaluateAchievements(stats.elapsedMs ?? 0, stats.deaths, stats.patches);
      const badgeLine = checks.map((c) => `${c.passed ? '✓' : '✗'} ${c.label}`).join('     ');
      this.add
        .text(GAME.WIDTH / 2, 232, badgeLine, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#b7f0c8',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      // Generated git commit message pill
      const commit = buildCommitMessage(
        data.levelId,
        levelName,
        stats.elapsedMs ?? 0,
        stats.patches,
        stats.deaths,
      );
      this.add
        .text(GAME.WIDTH / 2, 266, `> ${commit}`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#7ef2d0',
          backgroundColor: '#08141ecc',
          padding: { x: 10, y: 5 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      // PR Code Review line (instant offline template, upgraded live if AI is online)
      const offlineReview = fallbackPrReview(
        levelName,
        stats.elapsedMs ?? 0,
        stats.patches,
        stats.deaths,
      );
      const reviewText = this.add
        .text(GAME.WIDTH / 2, 304, `PR Review [OFFLINE]: ${offlineReview}`, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#ffe9a8',
          backgroundColor: '#0b1824bb',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      if (debuggerEnabled) {
        const abort = new AbortController();
        this.events.once('shutdown', () => abort.abort());
        void requestPrReview(
          levelName,
          (stats.elapsedMs ?? 0) / 1000,
          stats.patches,
          stats.deaths,
          abort.signal,
        ).then((aiReview) => {
          if (abort.signal.aborted || !reviewText.active || !aiReview) return;
          reviewText.setText(`PR Review [AI]: ${aiReview}`);
        });
      }
    }

    if (complete && best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          340,
          `best on this level   ${best.coins} coins  ·  ${best.score} pts`,
          {
            fontFamily: GAME.MONO,
            fontSize: '12px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 388, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 446, 'Retry this level', { onClick: () => this.retry() });
    } else if (complete) {
      new Button(this, GAME.WIDTH / 2, 388, 'Back to level select', {
        primary: true,
        onClick: () => this.toSelect(),
      });
      new Button(this, GAME.WIDTH / 2, 446, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 388, 'Try again', {
        primary: true,
        onClick: () => this.retry(),
      });
      new Button(this, GAME.WIDTH / 2, 446, 'Level select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
