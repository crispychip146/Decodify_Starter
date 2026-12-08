import Phaser from 'phaser';
import { getAssist } from '@/compiler/assist';
import { DEPTH } from '@/config/game';
import { defaultMode, type PatchBase, type PatchMode } from '@/compiler/patchRules';
import type { GameScene } from '@/scenes/GameScene';

export const PATCH_COLORS = {
  hazard: 0xff6a87,
  solid: 0x68ebff,
  bounce: 0xbbfa81,
  phase: 0xffc96e,
};

export class PatchBlock extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;
  mode: PatchMode;
  ttlRemainingMs = 0;
  private art: Phaser.GameObjects.Graphics;
  private diffLabel?: Phaser.GameObjects.Text;
  private targeted = false;
  private diffVisible = false;
  private available = true;
  private motion?: Phaser.Tweens.Tween;
  private jitterAcc = 0;

  constructor(
    scene: GameScene,
    rect: { x: number; y: number; width: number; height: number },
    readonly patchId: string,
    readonly base: PatchBase,
    readonly label: string,
    readonly round?: number,
    travel = 0,
    readonly ttlMs?: number,
    readonly link?: string,
  ) {
    super(scene, rect.x, rect.y, rect.width, rect.height);
    this.mode = defaultMode(base);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.patchables.add(this);
    this.setDepth(DEPTH.platforms);
    this.art = scene.add.graphics().setDepth(DEPTH.platforms + 1);
    const effectiveTravel = travel !== 0 ? travel : base === 'bug' ? scene.level.tileSize * 2 : 0;
    if (effectiveTravel !== 0) {
      this.motion = scene.tweens.add({
        targets: this,
        x: rect.x + effectiveTravel,
        duration: base === 'bug' ? 1100 : 1350,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
        onUpdate: () => {
          this.body.updateFromGameObject();
          this.redraw();
        },
      });
    }
    this.once('destroy', () => {
      this.motion?.stop();
      this.art.destroy();
      this.diffLabel?.destroy();
    });
    this.redraw();
  }

  get patchAvailable(): boolean {
    return this.active && this.available;
  }

  setAvailable(available: boolean): void {
    this.available = available;
    this.setVisible(available);
    this.art.setVisible(available);
    this.diffLabel?.setVisible(available && this.diffVisible);
  }

  setFrozen(frozen: boolean): void {
    if (!this.motion) return;
    if (frozen) this.motion.pause();
    else this.motion.resume();
  }

  setMode(mode: PatchMode): void {
    if (mode !== 'phase' || this.base !== 'bug') {
      this.motion?.stop();
      this.motion = undefined;
    }
    this.mode = mode;
    const isModified = mode !== defaultMode(this.base);
    this.ttlRemainingMs = isModified && this.ttlMs ? this.ttlMs : 0;
    this.redraw();
    if (!getAssist().reducedEffects) this.chromaticFlash();
  }

  tickBlock(deltaMs: number, playerOverlaps: boolean, frozen: boolean): boolean {
    if (!this.patchAvailable || frozen) return false;

    // Subtle glitch jitter on unpatched hazards for visual identity
    if (this.mode === 'hazard' && !getAssist().reducedEffects) {
      this.jitterAcc += deltaMs;
      if (this.jitterAcc >= 140) {
        this.jitterAcc = 0;
        this.redraw((Math.random() - 0.5) * 2.2);
      }
    }

    if (!this.ttlMs || this.ttlRemainingMs <= 0) return false;
    this.ttlRemainingMs = Math.max(0, this.ttlRemainingMs - deltaMs);
    if (this.ttlRemainingMs === 0) {
      const orig = defaultMode(this.base);
      if (orig === 'solid' && playerOverlaps) {
        this.ttlRemainingMs = 80;
        this.redraw();
        return false;
      }
      this.mode = orig;
      this.redraw();
      return true;
    }
    this.redraw();
    return false;
  }

  setTargeted(targeted: boolean): void {
    if (this.targeted === targeted) return;
    this.targeted = targeted;
    this.redraw();
  }

  setDiffView(visible: boolean): void {
    this.diffVisible = visible;
    const changed = this.mode !== defaultMode(this.base);
    if (visible && changed && this.patchAvailable) {
      if (!this.diffLabel) {
        this.diffLabel = this.scene.add
          .text(this.x, this.y - this.height / 2 - 10, `ORIG:${this.base.toUpperCase()}`, {
            fontFamily: 'monospace',
            fontSize: '10px',
            color: '#ffe9a8',
            backgroundColor: '#0b1220dd',
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0.5)
          .setDepth(DEPTH.effects + 2);
      }
      this.diffLabel.setPosition(this.x, this.y - this.height / 2 - 10).setVisible(true);
    } else {
      this.diffLabel?.setVisible(false);
    }
    this.redraw();
  }

  refreshStyle(): void {
    this.redraw();
  }

  private chromaticFlash(): void {
    const cyan = this.scene.add
      .rectangle(this.x - 3, this.y, this.width, this.height, 0x68ebff, 0.35)
      .setDepth(DEPTH.effects);
    const magenta = this.scene.add
      .rectangle(this.x + 3, this.y, this.width, this.height, 0xff59a8, 0.35)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: [cyan, magenta],
      alpha: 0,
      duration: 110,
      onComplete: () => {
        cyan.destroy();
        magenta.destroy();
      },
    });
  }

  private redraw(jitterX = 0): void {
    const hc = getAssist().highContrast;
    const color = PATCH_COLORS[this.mode];
    const left = this.x - this.width / 2 + jitterX;
    const top = this.y - this.height / 2;
    const right = left + this.width;
    const bottom = top + this.height;
    this.setFillStyle(color, this.mode === 'phase' ? 0.08 : hc ? 0.34 : 0.22);
    this.art.clear();
    this.art.lineStyle(hc ? 3 : 2, color, 0.95);
    if (this.mode !== 'phase')
      this.art.strokeRect(left + 1, top + 1, this.width - 2, this.height - 2);
    if (this.mode === 'solid') {
      this.art.lineStyle(1, color, 0.3);
      for (let x = left + 12; x < right; x += 12) this.art.lineBetween(x, top, x, bottom);
      for (let y = top + 12; y < bottom; y += 12) this.art.lineBetween(left, y, right, y);
      this.art.lineStyle(3, color, 1).lineBetween(left, top + 2, right, top + 2);
    } else if (this.mode === 'bounce') {
      for (let x = left + 10; x + 12 < right; x += 19) {
        const y = this.y;
        this.art.lineBetween(x, y + 3, x + 6, y - 4).lineBetween(x + 6, y - 4, x + 12, y + 3);
      }
    } else if (this.mode === 'hazard') {
      for (let x = left; x < right - 4; x += 13) {
        const length = Math.min(15, this.height - 3, right - x - 2);
        this.art.lineBetween(x + 1, bottom - 3, x + length, bottom - 3 - length);
      }
    } else {
      for (let x = left; x < right; x += 11) {
        this.art.lineBetween(x, top, Math.min(right, x + 6), top);
        this.art.lineBetween(x, bottom, Math.min(right, x + 6), bottom);
      }
      for (let y = top; y < bottom; y += 11) {
        this.art.lineBetween(left, y, left, Math.min(bottom, y + 6));
        this.art.lineBetween(right, y, right, Math.min(bottom, y + 6));
      }
    }

    // Shrinking TTL countdown bar along top edge for unstable hot-patches
    if (this.ttlMs && this.ttlRemainingMs > 0) {
      const ratio = Math.max(0, Math.min(1, this.ttlRemainingMs / this.ttlMs));
      const barColor = ratio < 0.3 ? 0xff6a87 : 0xffe9a8;
      this.art.fillStyle(barColor, 0.95).fillRect(left + 2, top - 4, (this.width - 4) * ratio, 3);
    }

    // Linked dependency pip marker
    if (this.link) {
      this.art.fillStyle(0xffc96e, 0.95).fillCircle(right - 6, top + 6, 3);
    }

    // Bug visual: glowing eyes + antennae
    if (this.base === 'bug') {
      const eyeColor = this.mode === 'hazard' ? 0xffffff : color;
      this.art.fillStyle(eyeColor, this.mode === 'phase' ? 0.5 : 1);
      this.art.fillRect(this.x - 6 + jitterX, this.y - 4, 4, 4);
      this.art.fillRect(this.x + 2 + jitterX, this.y - 4, 4, 4);
      this.art.lineStyle(2, eyeColor, 0.9);
      this.art.lineBetween(this.x - 4 + jitterX, top, this.x - 8 + jitterX, top - 6);
      this.art.lineBetween(this.x + 4 + jitterX, top, this.x + 8 + jitterX, top - 6);
    }

    // Diff view ghost border for modified blocks
    if (this.diffVisible && this.mode !== defaultMode(this.base)) {
      this.art.lineStyle(2, 0xffe9a8, 0.95);
      this.art.strokeRect(left - 4, top - 4, this.width + 8, this.height + 8);
    }

    const pad = this.targeted ? 4 : 0;
    const size = this.targeted ? 11 : hc ? 7 : 5;
    this.art.lineStyle(this.targeted ? 3 : hc ? 2 : 1, 0xffffff, this.targeted ? 1 : 0.75);
    for (const [x, dx] of [
      [left - pad, 1],
      [right + pad, -1],
    ]) {
      for (const [y, dy] of [
        [top - pad, 1],
        [bottom + pad, -1],
      ]) {
        this.art.lineBetween(x, y, x + dx * size, y);
        this.art.lineBetween(x, y, x, y + dy * size);
      }
    }
  }
}
