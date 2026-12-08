import Phaser from 'phaser';
import { PATCH_TOKENS, type PatchToken } from '@/compiler/patchRules';
import { getAssist } from '@/compiler/assist';
import { formatRunTime } from '@/compiler/ranking';
import type { GameEvents } from '@/types';
import type { GameScene } from '@/scenes/GameScene';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { isMuted, playSound } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private compilerTarget?: Phaser.GameObjects.Text;
  private runStatsText?: Phaser.GameObjects.Text;
  private crtOverlay?: Phaser.GameObjects.Graphics;
  private stackBar?: Phaser.GameObjects.Rectangle;
  private stackLabel?: Phaser.GameObjects.Text;
  private stackBg?: Phaser.GameObjects.Rectangle;
  private consoleFadeTimer?: Phaser.Time.TimerEvent;
  private manOverlay?: Phaser.GameObjects.Container;
  private debuggerSource = 'OFFLINE';
  private tokenBorders = new Map<PatchToken, Phaser.GameObjects.Rectangle>();

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 7, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 87, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    const game = this.scene.get(SCENES.GAME) as GameScene;
    if (game.patchController) this.createCompilerHud(game);

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('assist:changed', () => this.refreshCrt()),
    );
    this.refreshCrt();

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
      this.tokenBorders.clear();
      this.toastTimer?.remove(false);
      this.toastTimer = undefined;
      this.compilerTarget = undefined;
      this.runStatsText = undefined;
      this.crtOverlay?.destroy();
      this.crtOverlay = undefined;
      this.stackBar = undefined;
      this.stackLabel = undefined;
      this.stackBg = undefined;
      this.consoleFadeTimer?.remove(false);
      this.consoleFadeTimer = undefined;
      this.manOverlay?.destroy();
      this.manOverlay = undefined;
    });
  }

  private createCompilerHud(game: GameScene): void {
    const compact = window.matchMedia?.('(pointer: coarse)').matches;
    const y = GAME.HEIGHT - 24;
    const colors = { SOLID: 0x68ebff, BOUNCE: 0xbbfa81, PHASE: 0xffc96e };
    const icons = { SOLID: '▦', BOUNCE: '↑', PHASE: '◌' };
    this.compilerTarget = this.add
      .text(GAME.WIDTH / 2, 42, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c6e0eb',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    for (const [index, token] of PATCH_TOKENS.entries()) {
      const x = GAME.WIDTH / 2 + (index - 1) * 124 - (compact ? 54 : 0);
      const plate = this.add
        .rectangle(x, y, 115, 32, 0x0c1724, 0.96)
        .setDepth(DEPTH.hud)
        .setInteractive({ useHandCursor: true });
      plate.on('pointerdown', () => game.patchController?.select(token));
      this.add
        .text(x, y, `${index + 1} ${icons[token]} ${token}`, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#dfedf4',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud + 1);
      this.tokenBorders.set(token, plate);
    }

    if (compact) {
      const x = GAME.WIDTH / 2 + 169;
      const patch = this.add
        .rectangle(x, y, 94, 32, 0x184853, 0.96)
        .setStrokeStyle(1, 0x68ebff)
        .setDepth(DEPTH.hud)
        .setInteractive({ useHandCursor: true });
      patch.on('pointerdown', () => game.patchController?.fire());
      this.add
        .text(x, y, 'PATCH', { fontFamily: GAME.MONO, fontSize: '13px', color: '#def8ff' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud + 1);
    }

    const status = this.add
      .text(14, GAME.HEIGHT - 17, 'DEBUGGER  OFFLINE', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#a8c3d2',
      })
      .setDepth(DEPTH.hud);
    this.runStatsText = this.add
      .text(GAME.WIDTH - 14, GAME.HEIGHT - 17, '00:00.0  ·  0 PATCHES', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#c6e0eb',
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud);
    this.stackLabel = this.add
      .text(GAME.WIDTH - 14, GAME.HEIGHT - 44, 'STACK [B]', {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        color: '#88c0d0',
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud);
    this.stackBg = this.add
      .rectangle(GAME.WIDTH - 104, GAME.HEIGHT - 30, 90, 6, 0x162433, 0.9)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud)
      .setVisible(!compact);
    this.stackBar = this.add
      .rectangle(GAME.WIDTH - 104, GAME.HEIGHT - 30, 90, 6, 0x68ebff, 0.95)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud + 1);
    if (compact) {
      status.setVisible(false);
      this.runStatsText.setVisible(false);
      this.stackLabel.setVisible(false);
      this.stackBar.setVisible(false);
    }
    const draw = ({ token, label, view }: GameEvents['patch:preview']) => {
      for (const [mode, card] of this.tokenBorders)
        card.setStrokeStyle(mode === token ? 2 : 1, colors[mode], mode === token ? 1 : 0.35);
      const verdicts = {
        ok: 'E · PATCH',
        same: 'ALREADY SET',
        invalid: 'INCOMPATIBLE',
        blocked: 'STEP CLEAR',
        none: '',
      };
      this.compilerTarget?.setText(
        label
          ? `${label.toUpperCase()}  /  ${verdicts[view.verdict]}`
          : 'FACE A BRACKETED TARGET  ·  H FOR HELP',
      );
      this.compilerTarget?.setColor(view.verdict === 'blocked' ? '#ffc96e' : '#c6e0eb');
    };

    if (game.encounter) {
      const core = this.add
        .text(GAME.WIDTH - 62, 43, '', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#ffc96e',
        })
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.hud);
      const updateCore = ({ round, total, complete }: GameEvents['encounter:progress']) =>
        core.setText(complete ? 'EXIT OPEN' : `CORE ${round}/${total}`);
      updateCore(game.encounter);
      this.unsubscribers.push(bus.on('encounter:progress', updateCore));
    }

    const logLines: string[] = [`> compile(${this.levelId}) ... 0 errors`];
    const consoleText = this.add
      .text(14, GAME.HEIGHT - 30, logLines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#88e2d0',
        backgroundColor: '#07111bcc',
        padding: { x: 6, y: 4 },
        lineSpacing: 3,
      })
      .setOrigin(0, 1)
      .setDepth(DEPTH.hud);
    if (compact) consoleText.setVisible(false);

    const scheduleConsoleFade = () => {
      this.consoleFadeTimer?.remove(false);
      this.tweens.killTweensOf(consoleText);
      consoleText.setAlpha(1);
      this.consoleFadeTimer = this.time.delayedCall(3000, () => {
        if (!consoleText.active) return;
        this.tweens.add({ targets: consoleText, alpha: 0.3, duration: 400 });
      });
    };
    scheduleConsoleFade();

    const pushLog = ({ line, ok }: GameEvents['patch:log']) => {
      const clipped = line.length > 36 ? `${line.slice(0, 35)}…` : line;
      logLines.push(clipped);
      if (logLines.length > 3) logLines.shift();
      consoleText.setText(logLines.join('\n'));
      consoleText.setColor(ok ? '#88e2d0' : '#ff9eb1');
      scheduleConsoleFade();
    };

    const refreshStatus = () => {
      status.setText(
        `DEBUGGER ${this.debuggerSource}  ·  ${isMuted() ? 'SFX MUTED' : 'SFX ON'}  ·  [?] HELP`,
      );
    };
    refreshStatus();

    this.input.keyboard?.on('keydown-FORWARD_SLASH', (event: KeyboardEvent) => {
      if (!event.repeat) this.toggleManPage();
    });

    const initial = game.patchController?.readout();
    if (initial) draw(initial);
    this.unsubscribers.push(
      bus.on('patch:preview', draw),
      bus.on('patch:log', pushLog),
      bus.on('assist:changed', refreshStatus),
      bus.on('debugger:status', ({ source }) => {
        this.debuggerSource = source.toUpperCase();
        refreshStatus();
      }),
    );
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private showToast(text: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4200, () => {
          this.toastTimer = undefined;
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  override update(): void {
    if (!this.runStatsText) return;
    const game = this.scene.get(SCENES.GAME) as GameScene | undefined;
    const run = game?.compilerRun;
    if (!run) return;
    const pc = game?.patchController;
    const parts = [formatRunTime(run.elapsedMs)];
    if (pc?.budgetLeft !== undefined && pc.budgetTotal !== undefined) {
      parts.push(`BUDGET ${pc.budgetLeft}/${pc.budgetTotal}`);
    } else {
      parts.push(`${run.patches} PATCHES`);
    }
    if (pc?.clipboard) parts.push(`CLIP ${pc.clipboard}`);
    this.runStatsText.setText(parts.join('  ·  '));
    const bp = game?.breakpoint;
    const compact = window.matchMedia?.('(pointer: coarse)').matches;
    if (bp && this.stackBar && this.stackLabel && this.stackBg) {
      const relevantStage =
        this.levelId === '1-5' ||
        this.levelId === '1-6' ||
        this.levelId === '1-7' ||
        this.levelId === 'bug-report';
      const showStack = !compact && (relevantStage || bp.active || bp.ratio < 0.99);
      this.stackBar.setVisible(showStack);
      this.stackLabel.setVisible(showStack);
      this.stackBg.setVisible(showStack);
      if (showStack) {
        this.stackBar.width = Math.max(0, Math.round(90 * bp.ratio));
        this.stackBar.setFillStyle(bp.active ? 0xffc96e : 0x68ebff, 0.95);
        this.stackLabel.setText(bp.active ? 'BREAKPOINT PAUSED [B]' : 'STACK [B]');
        this.stackLabel.setColor(bp.active ? '#ffc96e' : '#88c0d0');
      }
    }
  }

  private toggleManPage(): void {
    playSound('ui');
    if (this.manOverlay) {
      this.manOverlay.setVisible(!this.manOverlay.visible);
      return;
    }
    const bg = this.add
      .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, 540, 320, 0x07111b, 0.95)
      .setStrokeStyle(2, 0x68ebff);
    const title = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 132, '> man decodify  (press ? to close)', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);
    const body = [
      'A / D or Arrows     Move left / right',
      'Space / W / Z       Jump',
      '1 / 2 / 3 or Q      Select SOLID / BOUNCE / PHASE',
      'E                   Apply patch to highlighted target',
      'X                   Undo last patch (refunds budget)',
      'C                   Copy / Paste patch mode',
      'Hold Tab            Diff view (original block states)',
      'B                   Breakpoint Mode (freeze hazards)',
      'G                   Toggle PB Shadow Ghost',
      'H / M / R / Esc     Hint / Mute / Restart / Pause',
    ].join('\n');
    const text = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 + 10, body, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#dbe7ff',
        lineSpacing: 7,
      })
      .setOrigin(0.5);
    this.manOverlay = this.add
      .container(0, 0, [bg, title, text])
      .setDepth(DEPTH.hud + 10)
      .setScrollFactor(0);
  }

  private refreshCrt(): void {
    const on = getAssist().crtScanlines;
    if (!on) {
      this.crtOverlay?.setVisible(false);
      return;
    }
    if (!this.crtOverlay) {
      const g = this.add.graphics().setScrollFactor(0).setDepth(DEPTH.hud + 5);
      g.lineStyle(1, 0x000000, 0.16);
      for (let y = 0; y < GAME.HEIGHT; y += 3) {
        g.lineBetween(0, y, GAME.WIDTH, y);
      }
      this.crtOverlay = g;
    }
    this.crtOverlay.setVisible(true);
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
