import Phaser from 'phaser';
import { debuggerEnabled, requestDebuggerLines } from '@/ai/debugger';
import { playSound, setMusicState, startMusic, stopMusic } from '@/core/sfx';
import { getAssist, toggleGhostEnabled } from '@/compiler/assist';
import { GHOST_INTERVAL_MS, loadGhost, sampleGhostAt, saveGhostIfBest, type GhostFrame, type GhostRecord } from '@/compiler/ghost';
import { BreakpointMeter } from '@/compiler/breakpoint';
import { Encounter } from '@/compiler/Encounter';
import { computeRank, firewallTaunt, formatDeathTrace } from '@/compiler/ranking';
import type { CoreNode } from '@/entities/compiler/CoreNode';
import { CompilerRun } from '@/compiler/CompilerRun';
import type { Checkpoint } from '@/entities/compiler/Checkpoint';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { PatchBlock } from '@/entities/compiler/PatchBlock';
import { overlaps } from '@/compiler/targeting';
import { PatchController } from '@/systems/PatchController';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coreNodes: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  patchables: Phaser.Physics.Arcade.StaticGroup;
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
  compilerRun?: CompilerRun;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  patchController?: PatchController;
  compilerRun?: CompilerRun;
  encounter?: Encounter;
  breakpoint?: BreakpointMeter;
  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  private encounterLink?: Phaser.GameObjects.Graphics;
  private ghostSprite?: Phaser.GameObjects.Sprite;
  private ghostRecord: GhostRecord | null = null;
  private ghostFrames: GhostFrame[] = [];
  private ghostSampleAcc = 0;
  private unsubAssist?: () => void;
  private breakpointTint?: Phaser.GameObjects.Rectangle;
  private wasGrounded = false;
  private trailAcc = 0;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    gameState.startLevel(def.id);
    const compiler = def.objects?.some((object) => object.type === 'patch.block');
    this.compilerRun = compiler
      ? (data.compilerRun ?? new CompilerRun(gameState.wallet()))
      : undefined;
    if (data.compilerRun && this.compilerRun) gameState.restoreWallet(this.compilerRun.respawn());
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coreNodes: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      patchables: this.physics.add.staticGroup(),
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build();
    const coreCount = this.groups.coreNodes.getLength();
    this.encounter = coreCount > 0 ? new Encounter(coreCount) : undefined;
    this.refreshEncounter();

    if (this.compilerRun) {
      const committed = this.compilerRun.committedPatches;
      for (const block of this.groups.patchables.getChildren() as PatchBlock[]) {
        const savedMode = committed[block.patchId];
        if (savedMode) block.setMode(savedMode);
      }
    }

    const spawn =
      this.compilerRun?.spawn ?? this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    this.refreshCheckpoints();

    this.setupCamera();
    this.setupCollisions();
    this.patchController =
      this.groups.patchables.getLength() > 0 ? new PatchController(this) : undefined;
    this.setupGhost();
    this.breakpoint = this.compilerRun ? new BreakpointMeter() : undefined;
    this.wasGrounded = false;
    this.trailAcc = 0;
    if (this.compilerRun) {
      startMusic(this.compilerRun.patches, this.encounter ? 235 : 265);
    }
    this.unsubAssist = bus.on('assist:changed', () => {
      for (const block of this.groups.patchables.getChildren() as PatchBlock[]) {
        block.refreshStyle();
      }
      if (this.ghostSprite) this.ghostSprite.setVisible(getAssist().ghostEnabled);
    });

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    this.startDebugger();
    if (!data.compilerRun && this.compilerRun) {
      this.showCompileIntro(def.id, def.name);
      this.emitOneTimeVerbHint(def.id);
    }
    if (data.compilerRun && this.compilerRun) {
      const rolledBack = this.compilerRun.consumeRollbackCount();
      if (rolledBack > 0) {
        const msg = `git reset --hard · rolled back ${rolledBack} uncommitted ${rolledBack === 1 ? 'patch' : 'patches'}`;
        this.time.delayedCall(200, () => {
          bus.emit('toast', { text: msg });
          bus.emit('patch:log', { line: `> rollback(${rolledBack}) ... OK`, ok: true });
        });
      }
    }

    this.events.on('resume', () => {
      if (this.compilerRun) startMusic(this.compilerRun.patches);
    });
    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.encounterLink?.destroy();
      this.encounterLink = undefined;
      this.ghostSprite?.destroy();
      this.ghostSprite = undefined;
      this.unsubAssist?.();
      this.unsubAssist = undefined;
      this.breakpointTint?.destroy();
      this.breakpointTint = undefined;
      stopMusic();
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    const frozen = this.breakpoint ? this.breakpoint.update(delta) : false;
    this.applyBreakpointFreeze(frozen);
    if (this.compilerRun) {
      this.compilerRun.elapsedMs += Math.min(delta, 100);
      const tempo = this.encounter ? Math.max(175, 245 - (this.encounter.round - 1) * 26) : 265;
      setMusicState(this.compilerRun.patches, tempo);
    }
    this.player.update(time, delta);
    this.updateMovementFeel(delta);
    this.updateGhost(delta);
    for (const block of this.groups.patchables.getChildren() as PatchBlock[]) {
      const expired = block.tickBlock(
        Math.min(delta, 100),
        overlaps(this.player.body, block.body),
        frozen,
      );
      if (expired) {
        playSound('ttl');
        bus.emit('patch:log', { line: `> ttl(${block.patchId}) -> REVERT`, ok: false });
      }
    }
    this.patchController?.update();
    if (!frozen) this.carryRiders();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer('FallError: void');
  }

  /* ------------------------------------------------------------- setup */

  canPatch(): boolean {
    return !this.finished && !this.dying && !this.scene.isPaused() && !this.player.dead;
  }

  private startDebugger(): void {
    const run = this.compilerRun;
    if (!debuggerEnabled || !run) return;
    const npc = (this.groups.npcs.getChildren() as Npc[]).find(
      (character) => character.npcName === 'Debugger',
    );
    if (!npc) return;

    const abort = new AbortController();
    this.events.once('shutdown', () => abort.abort());
    void requestDebuggerLines(this.levelDef.name, run, abort.signal).then((lines) => {
      if (abort.signal.aborted || !npc.active || !lines) return;
      npc.setLines(lines);
      bus.emit('debugger:status', { source: 'ai' });
      if (run.deaths > 0 && lines[0]) {
        bus.emit('toast', { text: `Debugger: ${lines[0]}` });
      }
    });
  }

  private applyBreakpointFreeze(frozen: boolean): void {
    for (const block of this.groups.patchables.getChildren() as PatchBlock[]) {
      block.setFrozen(frozen);
    }
    for (const enemy of this.groups.enemies.getChildren() as Enemy[]) {
      if (enemy.body) enemy.body.enable = !frozen;
    }
    if (frozen && !getAssist().reducedEffects) {
      if (!this.breakpointTint) {
        this.breakpointTint = this.add
          .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x1a5680, 0.16)
          .setOrigin(0)
          .setScrollFactor(0)
          .setDepth(DEPTH.hud - 2);
      }
      this.breakpointTint.setVisible(true);
    } else {
      this.breakpointTint?.setVisible(false);
    }
  }

  private updateMovementFeel(delta: number): void {
    const onGround = this.player.body.blocked.down;
    if (onGround && !this.wasGrounded) {
      this.burst(this.player.x, this.player.body.bottom, 0xdbe7ff, 4);
    }
    this.wasGrounded = onGround;

    if (!getAssist().reducedEffects && this.player.body.velocity.y < -320) {
      this.trailAcc += delta;
      if (this.trailAcc >= 40) {
        this.trailAcc = 0;
        const after = this.add
          .sprite(this.player.x, this.player.y, this.player.spec.texture, this.player.frame.name)
          .setFlipX(this.player.flipX)
          .setAlpha(0.32)
          .setTint(0xbbfa81)
          .setDepth(DEPTH.player - 1);
        this.tweens.add({
          targets: after,
          alpha: 0,
          duration: 160,
          onComplete: () => after.destroy(),
        });
      }
    }
  }

  private setupGhost(): void {
    this.ghostFrames = [];
    this.ghostSampleAcc = 0;
    this.ghostRecord = this.compilerRun ? loadGhost(this.levelDef.id) : null;
    if (!this.ghostRecord) return;
    const first = this.ghostRecord.frames[0];
    if (!first) return;
    this.ghostSprite = this.add
      .sprite(first[0], first[1], this.player.spec.texture, this.player.spec.anims.idle[0] ?? 0)
      .setAlpha(0.38)
      .setTint(0x68ebff)
      .setDepth(DEPTH.player - 1)
      .setVisible(getAssist().ghostEnabled);
  }

  private updateGhost(delta: number): void {
    if (!this.compilerRun) return;
    this.ghostSampleAcc += Math.min(delta, 100);
    if (this.ghostSampleAcc >= GHOST_INTERVAL_MS) {
      this.ghostSampleAcc -= GHOST_INTERVAL_MS;
      this.ghostFrames.push([
        Math.round(this.player.x),
        Math.round(this.player.y),
        this.player.flipX ? 1 : 0,
      ]);
    }
    if (this.ghostSprite && this.ghostRecord && getAssist().ghostEnabled) {
      const sample = sampleGhostAt(this.ghostRecord, this.compilerRun.elapsedMs);
      if (sample) {
        this.ghostSprite.setPosition(sample.x, sample.y).setFlipX(sample.flipX);
      }
    }
  }

  private showCompileIntro(id: string, name: string): void {
    const full = `Compiling ${id} ${name}... 0 errors`;
    const banner = this.add
      .text(GAME.WIDTH / 2, 128, '', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#7ef2d0',
        backgroundColor: '#07111bdd',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2);
    let idx = 0;
    const step = this.time.addEvent({
      delay: 22,
      repeat: full.length - 1,
      callback: () => {
        idx += 1;
        if (banner.active) banner.setText(full.slice(0, idx));
      },
    });
    this.time.delayedCall(full.length * 22 + 950, () => {
      step.remove(false);
      if (!banner.active) return;
      this.tweens.add({
        targets: banner,
        alpha: 0,
        duration: 280,
        onComplete: () => banner.destroy(),
      });
    });
  }

  private emitOneTimeVerbHint(levelId: string): void {
    const hints: Record<string, string> = {
      '1-3': '> hint: X undo · Tab diff · ? help',
      '1-5': '> hint: B breakpoint freezes beams',
      '1-6': '> hint: C copy/paste · X refunds',
      '1-7': '> hint: B freezes TTL & Bugs',
    };
    const line = hints[levelId];
    if (!line) return;
    const key = `decodify.hint.${levelId}.v1`;
    try {
      if (typeof localStorage !== 'undefined') {
        if (localStorage.getItem(key) === '1') return;
        localStorage.setItem(key, '1');
      }
    } catch {
      /* Ignore storage errors. */
    }
    this.time.delayedCall(900, () => {
      bus.emit('patch:log', { line, ok: true });
    });
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);
    const matches = (object: unknown, mode: PatchBlock['mode']) => {
      const block = object as PatchBlock;
      return block.patchAvailable && block.mode === mode;
    };
    this.physics.add.collider(this.player, this.groups.patchables, undefined, (_player, block) =>
      matches(block, 'solid'),
    );
    this.physics.add.overlap(
      this.player,
      this.groups.patchables,
      (_player, object) => {
        const block = object as PatchBlock;
        this.killPlayer(`HazardError: '${block.patchId}'`);
      },
      (_player, block) => matches(block, 'hazard'),
    );
    this.physics.add.overlap(
      this.player,
      this.groups.patchables,
      (_player, object) => {
        if (!this.canPatch()) return;
        const block = object as PatchBlock;
        this.player.launchFromPatch();
        this.burst(this.player.x, block.body.top + 4, 0xbbfa81, 8);
        if (!getAssist().reducedEffects) this.cameras.main.shake(55, 0.0025);
      },
      (_player, object) => {
        const block = object as PatchBlock;
        const body = this.player.body;
        return (
          matches(block, 'bounce') &&
          body.velocity.y >= 0 &&
          body.prev.y + body.height <= block.body.top + 6
        );
      },
    );

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      if (!this.canPatch()) return;
      const checkpoint = object as Checkpoint;
      const snapshot: Record<string, PatchBlock['mode']> = {};
      for (const block of this.groups.patchables.getChildren() as PatchBlock[]) {
        snapshot[block.patchId] = block.mode;
      }
      if (
        !this.compilerRun?.reachCheckpoint(checkpoint.x, checkpoint.y, gameState.wallet(), snapshot)
      )
        return;
      this.refreshCheckpoints();
      bus.emit('toast', { text: 'git commit · checkpoint saved' });
      bus.emit('patch:log', { line: '> git commit (checkpoint) ... OK', ok: true });
      bus.emit('checkpoint:saved', {});
    });

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer('SpikeError: lethal tile');
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    this.physics.add.overlap(this.player, this.groups.coreNodes, (_player, object) => {
      const node = object as CoreNode;
      if (!node.available || !this.canPatch() || !this.encounter?.touch(node.round)) return;
      this.refreshEncounter();
      playSound('core');
      this.burst(node.x, node.y, 0xffc96e, 18);
      if (!getAssist().reducedEffects) this.cameras.main.shake(110, 0.0055);
      bus.emit('encounter:progress', {
        round: this.encounter.round,
        total: this.encounter.total,
        complete: this.encounter.complete,
      });
      bus.emit('toast', {
        text: firewallTaunt(node.round, this.encounter.total, this.encounter.complete),
      });
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart(this.restartData());
    });
    this.input.keyboard?.on('keydown-B', (event: KeyboardEvent) => {
      if (event.repeat || !this.breakpoint || !this.canPatch()) return;
      const on = this.breakpoint.toggle();
      this.applyBreakpointFreeze(on);
      bus.emit('patch:log', {
        line: on ? '> breakpoint(PAUSE) ... ACTIVE' : '> breakpoint(RESUME) ... OK',
        ok: true,
      });
    });
    this.input.keyboard?.on('keydown-G', (event: KeyboardEvent) => {
      if (event.repeat || !this.ghostSprite) return;
      const on = toggleGhostEnabled();
      this.ghostSprite.setVisible(on);
      bus.emit('toast', { text: on ? 'Shadow ghost: ON' : 'Shadow ghost: OFF' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  restartData(): GameSceneData {
    this.compilerRun?.restart();
    return { levelId: this.levelDef.id, compilerRun: this.compilerRun };
  }

  private refreshEncounter(): void {
    const encounter = this.encounter;
    if (!encounter) return;
    for (const node of this.groups.coreNodes.getChildren() as CoreNode[]) {
      node.setAvailable(!encounter.complete && node.round === encounter.round);
    }
    for (const block of this.groups.patchables.getChildren() as PatchBlock[]) {
      if (block.round !== undefined)
        block.setAvailable(!encounter.complete && block.round === encounter.round);
    }
    this.level.goal?.setAlpha(encounter.complete ? 1 : 0.32);
    this.encounterLink?.destroy();
    this.encounterLink = undefined;
    if (!encounter.complete && this.level.goal) {
      const activeNode = (this.groups.coreNodes.getChildren() as CoreNode[]).find(
        (n) => n.available,
      );
      if (activeNode) {
        const tether = this.add.graphics().setDepth(DEPTH.effects - 1);
        tether
          .lineStyle(5, 0xffc96e, 0.22)
          .lineBetween(activeNode.x, activeNode.y, this.level.goal.x, this.level.goal.y);
        tether
          .lineStyle(2, 0xffc96e, 0.65)
          .lineBetween(activeNode.x, activeNode.y, this.level.goal.x, this.level.goal.y);
        this.tweens.add({
          targets: tether,
          alpha: 0.35,
          duration: 650,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.inOut',
        });
        this.encounterLink = tether;
      }
    }
  }

  private refreshCheckpoints(): void {
    const saved = this.compilerRun?.spawn;
    for (const checkpoint of this.groups.checkpoints.getChildren() as Checkpoint[]) {
      checkpoint.setSaved(checkpoint.x === saved?.x && checkpoint.y === saved?.y);
    }
  }

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    if (coin.levelObjectIndex !== undefined) this.compilerRun?.collect(coin.levelObjectIndex);
    gameState.addCoin();
    playSound('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(cause = 'RuntimeError: fatal'): void {
    if (this.dying || this.finished) return;
    this.dying = true;
    this.breakpoint?.setActive(false);
    this.applyBreakpointFreeze(false);

    const trace = formatDeathTrace(cause, this.levelDef.id, this.player.x, this.player.y);
    const traceBanner = this.add
      .text(GAME.WIDTH / 2, 140, trace, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffb4c2',
        backgroundColor: '#260b14ee',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 3);
    this.time.delayedCall(720, () => {
      if (traceBanner.active) traceBanner.destroy();
    });

    this.player.kill();
    playSound('death');
    if (this.compilerRun) this.compilerRun.deaths += 1;
    const alive = gameState.loseLife();
    if (!getAssist().reducedEffects) this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, compilerRun: this.compilerRun });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying || (this.encounter && !this.encounter.complete)) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });
    if (this.compilerRun && this.ghostFrames.length > 0) {
      saveGhostIfBest(this.levelDef.id, this.compilerRun.elapsedMs, this.ghostFrames);
    }

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    playSound('clear');
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    if (!getAssist().reducedEffects) this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      compilerStats: this.compilerRun && {
        patches: this.compilerRun.patches,
        deaths: this.compilerRun.deaths,
        elapsedMs: this.compilerRun.elapsedMs,
        rank:
          outcome === 'complete'
            ? computeRank(
                this.compilerRun.elapsedMs,
                this.compilerRun.deaths,
                this.compilerRun.patches,
              )
            : undefined,
      },
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    stopMusic();
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
