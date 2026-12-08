import { debuggerEnabled, requestAdaptiveHint } from '@/ai/debugger';
import { getAssist, patchReachMultiplier } from '@/compiler/assist';
import {
  PATCH_TOKENS,
  modeToToken,
  previewPatch,
  type PatchMode,
  type PatchToken,
  type PatchVerdict,
} from '@/compiler/patchRules';
import { chooseHint } from '@/compiler/hints';
import { overlaps, pickTarget } from '@/compiler/targeting';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { playSound } from '@/core/sfx';
import { PATCH_COLORS, type PatchBlock } from '@/entities/compiler/PatchBlock';
import type { GameScene } from '@/scenes/GameScene';

export class PatchController {
  token: PatchToken = 'SOLID';
  clipboard?: PatchToken;
  budgetLeft?: number;
  readonly budgetTotal?: number;
  private highlighted?: PatchBlock;
  private lastReadout = '';
  private undoStack: Array<{ block: PatchBlock; previous: PatchMode }> = [];
  private bindings: Array<[string, (event: KeyboardEvent) => void]> = [];
  private hintAbort?: AbortController;

  constructor(private scene: GameScene) {
    if (typeof scene.levelDef.patchBudget === 'number') {
      this.budgetTotal = scene.levelDef.patchBudget;
      this.budgetLeft = scene.levelDef.patchBudget;
    }
    this.bind('ONE', () => this.select('SOLID'));
    this.bind('TWO', () => this.select('BOUNCE'));
    this.bind('THREE', () => this.select('PHASE'));
    this.bind('Q', () =>
      this.select(PATCH_TOKENS[(PATCH_TOKENS.indexOf(this.token) + 1) % PATCH_TOKENS.length]),
    );
    this.bind('E', () => this.fire());
    this.bind('X', () => this.undo());
    this.bind('C', () => this.copyOrPaste());
    this.bind('H', () => this.triggerHint());

    const onTabDown = (event: KeyboardEvent) => {
      event.preventDefault();
      if (!event.repeat) this.setDiffView(true);
    };
    const onTabUp = () => this.setDiffView(false);
    this.bindings.push(['keydown-TAB', onTabDown], ['keyup-TAB', onTabUp]);
    scene.input.keyboard?.on('keydown-TAB', onTabDown);
    scene.input.keyboard?.on('keyup-TAB', onTabUp);

    scene.events.once('shutdown', () => {
      for (const [event, handler] of this.bindings) scene.input.keyboard?.off(event, handler);
      this.bindings = [];
      this.undoStack = [];
      this.hintAbort?.abort();
    });
  }

  private bind(key: string, action: () => void): void {
    const event = 'keydown-' + key;
    const handler = (keyEvent: KeyboardEvent) => {
      if (!keyEvent.repeat) action();
    };
    this.bindings.push([event, handler]);
    this.scene.input.keyboard?.on(event, handler);
  }

  private setDiffView(visible: boolean): void {
    for (const block of this.scene.groups.patchables.getChildren() as PatchBlock[]) {
      block.setDiffView(visible);
    }
  }

  select(token: PatchToken): void {
    if (!this.scene.canPatch()) return;
    this.token = token;
    this.update();
  }

  private inspect(overrideToken = this.token): { block?: PatchBlock; view: PatchVerdict } {
    const player = this.scene.player;
    const targets = (this.scene.groups.patchables.getChildren() as PatchBlock[])
      .filter((block) => block.patchAvailable)
      .map((block) => {
        const { left, right, top, bottom } = block.body;
        return { block, id: block.patchId, left, right, top, bottom };
      });
    const target = pickTarget(
      { x: player.body.center.x, y: player.body.center.y, facing: player.direction },
      targets,
      this.scene.level.tileSize * 5 * patchReachMultiplier(),
    );
    if (!target) return { view: { verdict: 'none' } };
    const { block } = target;
    return {
      block,
      view: previewPatch(block.base, block.mode, overrideToken, overlaps(player.body, target)),
    };
  }

  readout() {
    const { block, view } = this.inspect();
    return { token: this.token, label: block?.label, view };
  }

  update(): void {
    const { block, view } = this.inspect();
    if (block !== this.highlighted) {
      if (this.highlighted?.active) this.highlighted.setTargeted(false);
      this.highlighted = block;
      block?.setTargeted(true);
    }
    const key = JSON.stringify([this.token, block?.patchId, view, this.budgetLeft, this.clipboard]);
    if (key === this.lastReadout) return;
    this.lastReadout = key;
    bus.emit('patch:preview', { token: this.token, label: block?.label, view });
  }

  private triggerHint(): void {
    if (!this.scene.canPatch()) return;
    const { block, view } = this.inspect();
    const offlineHint = chooseHint(this.scene.levelDef.id, block?.label, view);
    bus.emit('toast', { text: offlineHint });

    const run = this.scene.compilerRun;
    if (!debuggerEnabled || !run || (run.deaths < 2 && run.blockedPatches < 1)) return;
    this.hintAbort?.abort();
    const abort = new AbortController();
    this.hintAbort = abort;
    void requestAdaptiveHint(
      this.scene.levelDef.name,
      block?.label,
      this.token,
      view.verdict,
      run,
      abort.signal,
    ).then((aiHint) => {
      if (abort.signal.aborted || !aiHint) return;
      bus.emit('toast', { text: `AI Hint: ${aiHint}` });
    });
  }

  private copyOrPaste(): void {
    if (!this.scene.canPatch()) return;
    const { block } = this.inspect();
    if (!block) {
      bus.emit('toast', { text: 'Face a block to Copy/Paste its mode.' });
      return;
    }
    if (!this.clipboard) {
      const copied = modeToToken(block.mode);
      if (!copied) {
        bus.emit('toast', { text: 'Cannot copy raw hazard state. Patch it first.' });
        bus.emit('patch:rejected', { reason: 'invalid' });
        return;
      }
      this.clipboard = copied;
      bus.emit('toast', { text: `Copied ${copied} from ${block.label}` });
      bus.emit('patch:log', { line: `> copy(${block.patchId}) = ${copied}`, ok: true });
      this.update();
      return;
    }
    const tokenToPaste = this.clipboard;
    this.clipboard = undefined;
    this.fire(tokenToPaste);
  }

  private flashBlocked(block: PatchBlock): void {
    const outline = this.scene.add.graphics().setDepth(DEPTH.effects);
    outline
      .lineStyle(3, 0xff617b, 0.95)
      .strokeRect(
        block.body.left - 2,
        block.body.top - 2,
        block.body.width + 4,
        block.body.height + 4,
      );
    this.scene.tweens.add({
      targets: outline,
      alpha: 0,
      duration: 190,
      onComplete: () => outline.destroy(),
    });
  }

  undo(): void {
    if (!this.scene.canPatch()) return;
    const entry = this.undoStack.pop();
    if (!entry || !entry.block.patchAvailable) {
      bus.emit('toast', { text: 'Nothing to undo.' });
      bus.emit('patch:rejected', { reason: 'none' });
      return;
    }
    const { block, previous } = entry;
    if (previous === 'solid' && overlaps(this.scene.player.body, block.body)) {
      this.undoStack.push(entry);
      this.flashBlocked(block);
      bus.emit('toast', { text: 'Step clear before undoing back to SOLID.' });
      bus.emit('patch:rejected', { reason: 'blocked' });
      bus.emit('patch:log', { line: `> undo(${block.patchId}) ... ERR: blocked`, ok: false });
      return;
    }
    block.setMode(previous);
    if (this.budgetLeft !== undefined && this.budgetTotal !== undefined) {
      this.budgetLeft = Math.min(this.budgetTotal, this.budgetLeft + 1);
    }
    this.scene.burst(block.x, block.y, PATCH_COLORS[previous], 7);
    playSound('undo');
    bus.emit('patch:log', {
      line: `> undo(${block.patchId}) -> ${previous.toUpperCase()}`,
      ok: true,
    });
    this.update();
  }

  fire(token = this.token): void {
    if (!this.scene.canPatch()) return;
    if (this.budgetLeft !== undefined && this.budgetLeft <= 0) {
      bus.emit('toast', { text: 'Patch budget empty! Press X to undo or R to retry.' });
      bus.emit('patch:rejected', { reason: 'budget' });
      bus.emit('patch:log', { line: '> patch() ... ERR: budget 0', ok: false });
      return;
    }
    const { block, view } = this.inspect(token);
    if (block && view.verdict === 'ok') {
      const previous = block.mode;
      block.setMode(view.next);
      this.undoStack.push({ block, previous });
      if (this.budgetLeft !== undefined) this.budgetLeft -= 1;
      this.scene.compilerRun?.recordPatch();
      const color = PATCH_COLORS[view.next];
      const origin = this.scene.player.body.center;
      const ix = Math.min(block.body.right - 3, Math.max(block.body.left + 3, origin.x));
      const iy = Math.min(block.body.bottom - 3, Math.max(block.body.top + 3, origin.y));
      const ray = this.scene.add.graphics().setDepth(DEPTH.effects);
      ray.lineStyle(6, color, 0.55).lineBetween(origin.x, origin.y, ix, iy);
      ray.lineStyle(2, 0xffffff, 1).lineBetween(origin.x, origin.y, ix, iy);
      this.scene.tweens.add({
        targets: ray,
        alpha: 0,
        duration: 140,
        onComplete: () => ray.destroy(),
      });
      this.scene.burst(ix, iy, color, 9);
      if (!getAssist().reducedEffects) {
        this.scene.cameras.main.flash(75, (color >> 16) & 255, (color >> 8) & 255, color & 255);
      }
      bus.emit('patch:applied', { token, mode: view.next });
      bus.emit('patch:log', { line: `> patch(${block.patchId}, ${token}) ... OK`, ok: true });
      if (block.link) this.triggerLinkedBlock(block, token);
    } else {
      const text = {
        none: 'Face a bracketed object within reach.',
        invalid: 'This patch is incompatible with the target.',
        same: 'The target already has this state.',
        blocked: 'Step clear before making this surface solid.',
      };
      const verdict = view.verdict === 'ok' ? 'none' : view.verdict;
      if (verdict === 'blocked') {
        if (this.scene.compilerRun) this.scene.compilerRun.blockedPatches += 1;
        if (block) this.flashBlocked(block);
      }
      bus.emit('toast', { text: text[verdict] });
      bus.emit('patch:rejected', { reason: verdict });
      if (block) {
        bus.emit('patch:log', {
          line: `> patch(${block.patchId}, ${token}) ... ERR: ${verdict}`,
          ok: false,
        });
      }
    }
    this.update();
  }

  private triggerLinkedBlock(source: PatchBlock, token: PatchToken): void {
    const partner = (this.scene.groups.patchables.getChildren() as PatchBlock[]).find(
      (candidate) => candidate.patchAvailable && candidate.patchId === source.link,
    );
    if (!partner) return;
    const linkedToken: PatchToken =
      partner.base === 'wall' ? (partner.mode === 'phase' ? 'SOLID' : 'PHASE') : token;
    const verdict = previewPatch(
      partner.base,
      partner.mode,
      linkedToken,
      overlaps(this.scene.player.body, partner.body),
    );
    if (verdict.verdict !== 'ok') return;
    partner.setMode(verdict.next);
    const arc = this.scene.add.graphics().setDepth(DEPTH.effects);
    arc.lineStyle(3, 0xffc96e, 0.85).lineBetween(source.x, source.y, partner.x, partner.y);
    this.scene.tweens.add({
      targets: arc,
      alpha: 0,
      duration: 280,
      onComplete: () => arc.destroy(),
    });
    playSound('link');
    this.scene.burst(partner.x, partner.y, PATCH_COLORS[verdict.next], 7);
    bus.emit('patch:log', {
      line: `> link(${source.patchId} -> ${partner.patchId})`,
      ok: true,
    });
  }
}
