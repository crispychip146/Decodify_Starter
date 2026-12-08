import { describe, expect, it } from 'vitest';
import { overlaps, patchRect, pickTarget } from '../../src/compiler/targeting';

describe('targeting boundaries and geometry', () => {
  it('returns undefined when no targets exist', () => {
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [])).toBeUndefined();
  });

  it('treats the 160 px reach boundary as inclusive', () => {
    const atEdge = { id: 'edge', left: 160, right: 192, top: -16, bottom: 16 };
    const beyond = { id: 'far', left: 161, right: 193, top: -16, bottom: 16 };
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [atEdge])).toEqual(atEdge);
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [beyond])).toBeUndefined();
  });

  it('treats the 24 px vertical alignment tolerance behind player as inclusive', () => {
    const within = { id: 'under', left: -56, right: -24, top: 20, bottom: 52 };
    const outside = { id: 'behind', left: -57, right: -25, top: 20, bottom: 52 };
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [within])).toEqual(within);
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [outside])).toBeUndefined();
  });

  it('measures distance to the nearest rectangle edge for wide blocks', () => {
    const wide = { id: 'wide', left: 80, right: 400, top: -16, bottom: 16 };
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [wide])).toEqual(wide);
  });

  it('prefers level horizontal targets over equally distant overhead targets', () => {
    const level = { id: 'b-level', left: 100, right: 132, top: -16, bottom: 16 };
    const high = { id: 'a-high', left: 60, right: 92, top: -112, bottom: -80 };
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [high, level])).toEqual(level);
  });

  it('breaks identical scores deterministically by lower string id', () => {
    const a = { id: 'gap-10', left: 64, right: 96, top: -16, bottom: 16 };
    const b = { id: 'gap-2', left: 64, right: 96, top: -16, bottom: 16 };
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [b, a])).toEqual(a);
    expect(pickTarget({ x: 0, y: 0, facing: 1 }, [a, b])).toEqual(a);
  });

  it('detects strict AABB overlap and rejects touching edges', () => {
    expect(
      overlaps(
        { left: 0, top: 0, right: 32, bottom: 32 },
        { left: 31, top: 0, right: 64, bottom: 32 },
      ),
    ).toBe(true);
    expect(
      overlaps(
        { left: 0, top: 0, right: 32, bottom: 32 },
        { left: 32, top: 0, right: 64, bottom: 32 },
      ),
    ).toBe(false);
  });

  it('computes center coordinates for 6x1 bridges', () => {
    expect(patchRect(10 * 32 + 16, 15 * 32 + 16, 32, 6, 1)).toEqual({
      x: 13 * 32,
      y: 15 * 32 + 16,
      width: 192,
      height: 32,
    });
  });
});
