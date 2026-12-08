import { expect, test, type Page } from '@playwright/test';

type CampaignScene = Phaser.Scene & {
  levelDef: { id: string };
  player: { x: number; y: number; body: { reset(x: number, y: number): void } };
  level: { goal: { x: number; y: number } };
  encounter?: { round: number; complete: boolean };
  compilerRun?: { deaths: number; spawn?: { x: number; y: number } };
  groups: { patchables: { getChildren(): Array<{ patchId: string; mode: string }> } };
};

async function openSelect(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => window.__DECODIFY__?.scene.isActive('Title'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__DECODIFY__?.scene.isActive('LevelSelect'));
}

async function activeLevel(page: Page, id: string): Promise<void> {
  await page.waitForFunction((level) => {
    const manager = window.__DECODIFY__?.scene;
    return (
      manager?.isActive('Game') && (manager.getScene('Game') as CampaignScene).levelDef.id === level
    );
  }, id);
}

async function walk(page: Page, x: number): Promise<void> {
  await page.keyboard.down('ArrowRight');
  try {
    await page.waitForFunction(
      (destination) => {
        const manager = window.__DECODIFY__!.scene;
        if (
          !manager.isActive('Result') &&
          (manager.getScene('Game') as CampaignScene).player.x < destination
        )
          return false;
        // Release in the same browser frame to avoid running off a ledge
        // while the test runner is still issuing its keyup command.
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', key: 'ArrowRight' }));
        return true;
      },
      x,
      { timeout: 6500 },
    );
  } finally {
    await page.keyboard.up('ArrowRight');
  }
  // Allow the player's discrete momentum to settle before facing and patching.
  await page.waitForTimeout(155);
}

async function patch(page: Page, key: number, id: string, mode: string): Promise<void> {
  await page.keyboard.press(String(key));
  await page.keyboard.press('e');
  const actual = await page.evaluate(
    (targetId) =>
      (window.__DECODIFY__!.scene.getScene('Game') as CampaignScene).groups.patchables
        .getChildren()
        .find((block) => block.patchId === targetId)?.mode,
    id,
  );
  expect(actual, id).toBe(mode);
}

async function result(page: Page): Promise<{ levelId: string; outcome: string }> {
  await page.waitForFunction(() => window.__DECODIFY__?.scene.isActive('Result'));
  return page.evaluate(
    () =>
      (
        window.__DECODIFY__!.scene.getScene('Result') as Phaser.Scene & {
          result: { levelId: string; outcome: string };
        }
      ).result,
  );
}

test('normal progression unlocks the full campaign and all new stages play through with keyboard input', async ({
  page,
}) => {
  test.setTimeout(85_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSelect(page);
  await page.keyboard.press('Enter');

  // Use starter goals to test normal unlock transitions in the same fresh save.
  // The new levels below use movement and patch inputs throughout.
  for (const [id, next] of [
    ['1-1', '1-2'],
    ['1-2', '1-3'],
  ]) {
    await activeLevel(page, id);
    await page.evaluate(() => {
      const scene = window.__DECODIFY__!.scene.getScene('Game') as CampaignScene;
      scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 12);
    });
    await expect(result(page)).resolves.toMatchObject({ levelId: id, outcome: 'complete' });
    const unlocked = await page.evaluate(
      () => JSON.parse(localStorage.getItem('decodify.save.v1')!).unlocked,
    );
    expect(unlocked).toContain(next);
    await page.keyboard.press('Enter');
  }

  await activeLevel(page, '1-3');
  await walk(page, 251);
  await patch(page, 1, 'intro-cloud', 'solid');
  await walk(page, 650);
  await patch(page, 2, 'intro-launch', 'bounce');
  await walk(page, 1308);
  await patch(page, 3, 'intro-gate', 'phase');
  await walk(page, 1540);
  await patch(page, 2, 'combo-cloud', 'bounce');
  await walk(page, 1905);
  await patch(page, 3, 'combo-gate', 'phase');
  await walk(page, 2150);
  await expect(result(page)).resolves.toMatchObject({ levelId: '1-3', outcome: 'complete' });
  await page.keyboard.press('Enter');

  await activeLevel(page, '1-4');
  await walk(page, 251);
  await patch(page, 1, 'lower-crossing', 'solid');
  await walk(page, 604);
  await patch(page, 2, 'lower-launch', 'bounce');
  await walk(page, 925);
  await patch(page, 3, 'mid-gate', 'phase');
  await walk(page, 1050);
  await patch(page, 1, 'mid-crossing', 'solid');
  await walk(page, 1323);
  await patch(page, 2, 'upper-launch', 'bounce');
  await walk(page, 1532);
  await patch(page, 3, 'exit-gate', 'phase');
  await walk(page, 1669);
  await expect(result(page)).resolves.toMatchObject({ levelId: '1-4', outcome: 'complete' });
  await page.keyboard.press('Enter');

  await activeLevel(page, '1-5');
  await walk(page, 310);
  await patch(page, 1, 'firewall-sweep', 'solid');
  await walk(page, 872);
  await patch(page, 2, 'firewall-lift', 'bounce');
  await walk(page, 1365);
  await page.waitForFunction(
    () => (window.__DECODIFY__!.scene.getScene('Game') as CampaignScene).player.y > 415,
    null,
    { timeout: 4000 },
  );
  await patch(page, 2, 'firewall-orb', 'bounce');
  await walk(page, 1696);
  await patch(page, 3, 'firewall-shield', 'phase');
  await walk(page, 1966);
  await expect(result(page)).resolves.toMatchObject({ levelId: '1-5', outcome: 'complete' });
  expect(errors).toEqual([]);
});

test('judge shortcut updates cards and checkpoint death differs from manual restart', async ({
  page,
}) => {
  await openSelect(page);
  await page.keyboard.press('u');
  await page.waitForFunction(() => {
    const select = window.__DECODIFY__?.scene.getScene('LevelSelect') as Phaser.Scene & {
      cards: Array<{ locked: boolean }>;
    };
    return select?.cards.length === 7 && select.cards.every((card) => !card.locked);
  });
  await page.keyboard.press('3');
  await activeLevel(page, '1-3');
  await page.evaluate(() => {
    const game = window.__DECODIFY__!.scene.getScene('Game') as CampaignScene;
    game.player.body.reset(46 * 32 + 16, 14 * 32 + 16);
  });
  await page.waitForFunction(
    () => (window.__DECODIFY__!.scene.getScene('Game') as CampaignScene).compilerRun?.spawn,
  );
  await page.evaluate(() => {
    const game = window.__DECODIFY__!.scene.getScene('Game') as CampaignScene;
    game.player.body.reset(52 * 32 + 16, 15 * 32 + 16);
  });
  await page.waitForFunction(() => {
    const game = window.__DECODIFY__!.scene.getScene('Game') as CampaignScene;
    return game.compilerRun?.deaths === 1 && Math.abs(game.player.x - (46 * 32 + 16)) < 3;
  });
  await page.keyboard.press('r');
  await page.waitForFunction(() => {
    const game = window.__DECODIFY__!.scene.getScene('Game') as CampaignScene;
    return !game.compilerRun?.spawn && game.compilerRun?.deaths === 0 && game.player.x < 100;
  });
});
