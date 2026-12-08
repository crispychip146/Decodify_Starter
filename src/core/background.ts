import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);
  if (theme.terminal) {
    compilerBackdrop(scene, theme, widthPx);
    return;
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}

function compilerBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  const grid = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.background);
  grid.lineStyle(1, theme.accent, 0.1);
  for (let x = 0; x <= GAME.WIDTH; x += 32) grid.lineBetween(x, 0, x, GAME.HEIGHT);
  for (let y = 0; y <= GAME.HEIGHT; y += 32) grid.lineBetween(0, y, GAME.WIDTH, y);

  const far = scene.add
    .graphics()
    .setScrollFactor(0.22, 0.11)
    .setDepth(DEPTH.background + 1);
  const near = scene.add
    .graphics()
    .setScrollFactor(0.43, 0.18)
    .setDepth(DEPTH.background + 2);
  const horizon = GAME.HEIGHT + 105;
  for (let i = -1; i < Math.ceil((widthPx * 0.5 + GAME.WIDTH) / 116); i += 1) {
    const x = i * 116;
    const top = 115 + ((i * 37 + 401) % 114);
    far.fillStyle(theme.hillFar, 1).fillRect(x, top, 89, horizon - top);
    far.fillStyle(theme.hillNear, 1).fillRect(x + 20, top - 16, 44, 16);
    far.lineStyle(1, theme.accent, 0.16).lineBetween(x + 20, top - 17, x + 65, top - 17);
    for (let y = top + 22; y < horizon - 26; y += 19) {
      far.fillStyle(theme.accent, (y + i) % 4 === 0 ? 0.24 : 0.07).fillRect(x + 12, y, 18, 2);
    }
    const shelf = 332 + ((i * 17 + 213) % 65);
    near.fillStyle(theme.hillNear, 0.64).fillRect(x + 35, shelf, 76, horizon - shelf);
    near.lineStyle(1, theme.accent, 0.16).lineBetween(x + 35, shelf, x + 110, shelf);
    near.fillStyle(theme.accent, 0.28).fillCircle(x + 45, shelf + 11, 2);
  }
}
