import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseAgentServe,
  chooseAgentShot,
  computeAgentMoveTarget,
  createAgentMemory,
  updateAgentMemory,
} from './aiAgent';
import { createInitialBallState } from './physics';

test('AI moves toward predicted bounce when ball travels toward its side', () => {
  const ball = createInitialBallState();
  ball.active = true;
  ball.pos = { x: 0.5, y: 1.5, z: 4 };
  ball.vel = { x: -4.0, y: 4.5, z: -18 };
  ball.spin = { x: -60, y: 0, z: 0 };

  const mem = createAgentMemory();
  const target = computeAgentMoveTarget(ball, 'far', { x: 0.5, y: 0, z: 10 }, 'tour', mem);
  assert.ok(target.x < -0.5, 'AI should move left to intercept cross-court ball');
  assert.ok(target.z < -2.0, 'AI should stay on far side of the net');
});

test('AI shot selector chooses varied tactical shots and adapts weights via learning', () => {
  const mem = createAgentMemory();
  mem.lastChosenShot = 'lowGrassSlice';
  const learned = updateAgentMemory(mem, true, 3.2);
  assert.ok(learned.weights.lowGrassSlice > mem.weights.lowGrassSlice);
  assert.ok(learned.humanTendencyLeft > 0);

  const shotTypes = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const decision = chooseAgentShot(
      { x: 1.5, y: 0, z: -9.5 },
      { x: -2.2, y: 0, z: 11.2 },
      'far',
      'champion',
      learned,
      () => (i * 0.6180339887) % 1
    );
    shotTypes.add(decision.shotType);
    assert.ok(decision.target.z > 0, 'far AI must aim into near court');
  }
  assert.ok(shotTypes.size >= 3, 'AI should use at least 3 distinct shot types');
});

test('AI serve targets correct diagonal service box', () => {
  const deuceServe = chooseAgentServe('far', 'deuce', 'tour', false, () => 0.5);
  assert.ok(deuceServe.target.x > 0 && deuceServe.target.z > 0);

  const adServe = chooseAgentServe('far', 'ad', 'tour', true, () => 0.5);
  assert.ok(adServe.target.x < 0 && adServe.target.z > 0);
});

test('Team tactic positions net-rush closer than baseline grinder', () => {
  const ball = createInitialBallState();
  ball.active = false;
  const mem = createAgentMemory();

  const netRushTarget = computeAgentMoveTarget(ball, 'near', { x: 0, y: 0, z: -10 }, 'tour', mem, 'serve_volley');
  const baselineTarget = computeAgentMoveTarget(ball, 'near', { x: 0, y: 0, z: -10 }, 'tour', mem, 'baseline');
  assert.ok(netRushTarget.z < baselineTarget.z - 4, 'serve_volley should position significantly closer to the net');
});

test('Forced coach shot override executes exact requested shot type', () => {
  const mem = createAgentMemory();
  const lob = chooseAgentShot({ x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: -4 }, 'near', 'tour', mem, () => 0.5, 'aggressive', 'lob');
  assert.equal(lob.shotType, 'lob');
  assert.equal(lob.policyKey, 'defensiveLob');

  const drop = chooseAgentShot({ x: 0, y: 0, z: 9 }, { x: 0, y: 0, z: -11 }, 'near', 'tour', mem, () => 0.5, 'balanced', 'drop');
  assert.equal(drop.shotType, 'drop');
  assert.equal(drop.policyKey, 'dropShot');
});

