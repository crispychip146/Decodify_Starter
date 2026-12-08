# Compiler objects

Add objects to the same JSON `objects` array used by the starter. The compiler
uses top-left tile coordinates for patch rectangles. Other objects use the
center of their tile as usual.

```json
{
  "type": "patch.block",
  "id": "bridge-1",
  "x": 12,
  "y": 15,
  "w": 4,
  "h": 1,
  "base": "hazard",
  "label": "Glitch Cloud"
}
```

A `floor` accepts all three tokens, a `wall` accepts SOLID and PHASE, and a
`hazard` accepts SOLID and BOUNCE. Use unique IDs in a level. If you want a
phase-gated block for the finale, add a positive integer `round` and a matching
`core.node` with that round. Phase numbers must be contiguous, starting at 1.
A `travel` value gives a moving block horizontal travel in tiles. Its movement
stops when patched. Reserve space for its full path and authored landing zones.

Other entity types are `checkpoint`, `compiler.sign` with a text field, and
`npc.debugger` with fallback lines. Put checkpoints on stable ground outside
an encounter. Give the BOUNCE launch at least six tiles of safe clearance when
it needs to reach a high ledge, and test the landing at both walking and running
speeds. Use the live target readout to check every required launch and passage.

Patch rules are standalone TypeScript. The controller recomputes geometry for
both the displayed target and application, and Phaser process callbacks read
the entity state for supporting, damaging, and launching contacts.
