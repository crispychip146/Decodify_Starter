import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

export class Checkpoint extends Phaser.GameObjects.Rectangle {
  private flag: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 28, scene.level.tileSize * 1.6);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.checkpoints.add(this);
    this.flag = scene.add.graphics().setDepth(DEPTH.items);
    this.setSaved(false);
    this.once('destroy', () => this.flag.destroy());
  }

  setSaved(saved: boolean): void {
    const color = saved ? 0xbbfa81 : 0x8ba9bf;
    this.flag.clear();
    this.flag.lineStyle(2, color, 0.9).lineBetween(this.x, this.y - 24, this.x, this.y + 15);
    this.flag
      .fillStyle(color, 1)
      .fillTriangle(this.x, this.y - 24, this.x + 17, this.y - 18, this.x, this.y - 12);
    this.flag.fillRoundedRect(this.x - 7, this.y + 13, 14, 3, 1);
  }
}
