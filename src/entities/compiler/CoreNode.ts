import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

export class CoreNode extends Phaser.GameObjects.Rectangle {
  private display: Phaser.GameObjects.Container;
  available = false;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly round: number,
  ) {
    super(scene, x, y, 26, 28);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.coreNodes.add(this);
    const diamond = scene.add
      .rectangle(0, 0, 20, 20, 0x21394f, 1)
      .setStrokeStyle(2, 0xffc96e)
      .setAngle(45);
    const index = scene.add
      .text(0, 0, String(round), { fontFamily: 'monospace', fontSize: '12px', color: '#fff4d9' })
      .setOrigin(0.5);
    this.display = scene.add.container(x, y, [diamond, index]).setDepth(DEPTH.effects);
    this.setAvailable(false);
    this.once('destroy', () => this.display.destroy());
  }

  setAvailable(available: boolean): void {
    this.available = available;
    this.display.setVisible(available);
  }
}
