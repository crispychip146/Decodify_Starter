import { PATCH_BASES, type PatchBase } from '@/compiler/patchRules';
import { patchRect } from '@/compiler/targeting';
import { CoreNode } from '@/entities/compiler/CoreNode';
import { Checkpoint } from '@/entities/compiler/Checkpoint';
import { PatchBlock } from '@/entities/compiler/PatchBlock';
import { registerEntity } from '@/core/Registry';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.

registerEntity('patch.block', (scene, spec) => {
  const base = PATCH_BASES.includes(spec.base as PatchBase) ? (spec.base as PatchBase) : 'floor';
  const tile = scene.level.tileSize;
  const rect = patchRect(spec.x, spec.y, tile, Number(spec.w), Number(spec.h));
  return new PatchBlock(
    scene,
    rect,
    String(spec.id),
    base,
    String(spec.label ?? 'Patch block'),
    typeof spec.round === 'number' ? spec.round : undefined,
    typeof spec.travel === 'number' ? spec.travel * tile : 0,
    typeof spec.ttlMs === 'number' ? spec.ttlMs : undefined,
    typeof spec.link === 'string' && spec.link.trim() ? spec.link.trim() : undefined,
  );
});

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity('compiler.sign', (scene, spec) =>
  scene.add
    .text(spec.x, spec.y, String(spec.text), {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#b9ecf4',
      backgroundColor: '#122435',
      padding: { x: 9, y: 6 },
      wordWrap: { width: 220 },
    })
    .setOrigin(0, 0.5)
    .setDepth(6),
);

registerEntity(
  'npc.debugger',
  (scene, spec) =>
    new Npc(scene, spec.x, spec.y, {
      name: 'Debugger',
      lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    }),
);

registerEntity(
  'core.node',
  (scene, spec) => new CoreNode(scene, spec.x, spec.y, Number(spec.round)),
);
