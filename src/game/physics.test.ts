import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, BALL } from './constants';
import {
  createInitialBallState,
  getNetHeightAtX,
  isInServiceBox,
  isInSinglesCourt,
  predictBounce,
  solveShotVelocity,
  stepBallPhysics,
} from './physics';

test('net height follows official ITF catenary dimensions', () => {
  assert.equal(getNetHeightAtX(0), COURT.netHeightCenter);
  assert.ok(Math.abs(getNetHeightAtX(COURT.netPostX) - COURT.netHeightPost) < 0.001);
  assert.ok(getNetHeightAtX(2.0) > COURT.netHeightCenter);
  assert.ok(getNetHeightAtX(2.0) < COURT.netHeightPost);
});

test('topspin dips faster than backspin slice under Magnus force', () => {
  const topspinBall = createInitialBallState();
  topspinBall.active = true;
  topspinBall.pos = { x: 0, y: 1.3, z: 8 };
  topspinBall.vel = { x: 0, y: 3.5, z: -20 };
  topspinBall.spin = { x: -120, y: 0, z: 0 }; // forward topspin traveling -Z

  const sliceBall = createInitialBallState();
  sliceBall.active = true;
  sliceBall.pos = { x: 0, y: 1.3, z: 8 };
  sliceBall.vel = { x: 0, y: 3.5, z: -20 };
  sliceBall.spin = { x: 120, y: 0, z: 0 }; // backspin traveling -Z

  for (let i = 0; i < 60; i++) {
    stepBallPhysics(topspinBall, 0.01);
    stepBallPhysics(sliceBall, 0.01);
  }
  assert.ok(topspinBall.pos.y < sliceBall.pos.y, 'topspin ball should dip lower than slice ball');
});

test('grass bounce reduces vertical speed and increments bounce count', () => {
  const ball = createInitialBallState();
  ball.active = true;
  ball.pos = { x: 0, y: 0.25, z: 4 };
  ball.vel = { x: 0, y: -8.0, z: -15 };
  ball.spin = { x: 0, y: 0, z: 0 };

  let bounced = false;
  for (let i = 0; i < 20; i++) {
    const ev = stepBallPhysics(ball, 0.01);
    if (ev.bounced) {
      bounced = true;
      break;
    }
  }
  assert.equal(bounced, true);
  assert.equal(ball.bouncesInCourt, 1);
  assert.ok(ball.vel.y > 0 && ball.vel.y < 8.0);
  assert.ok(ball.pos.y >= BALL.radius);
});

test('Hawk-Eye singles line call respects official court lines and ball radius', () => {
  assert.equal(isInSinglesCourt({ x: 0, y: 0, z: -10 }, 'far'), true);
  assert.equal(isInSinglesCourt({ x: COURT.halfSinglesWidth + 0.01, y: 0, z: -8 }, 'far'), true); // touching line
  assert.equal(isInSinglesCourt({ x: COURT.halfSinglesWidth + 0.25, y: 0, z: -8 }, 'far'), false); // out wide
  assert.equal(isInSinglesCourt({ x: 0, y: 0, z: -(COURT.halfLength + 0.25) }, 'far'), false); // out long
  assert.equal(isInSinglesCourt({ x: 0, y: 0, z: 5 }, 'far'), false); // wrong side
});

test('service box call validates deuce and ad sides correctly', () => {
  // Near serving deuce -> targets far left (x < 0, -6.4 <= z <= 0)
  assert.equal(isInServiceBox({ x: -2.0, y: 0, z: -4.5 }, 'far', 'deuce'), true);
  assert.equal(isInServiceBox({ x: 2.0, y: 0, z: -4.5 }, 'far', 'deuce'), false);
  assert.equal(isInServiceBox({ x: -2.0, y: 0, z: -7.0 }, 'far', 'deuce'), false);
  // Near serving ad -> targets far right (x > 0)
  assert.equal(isInServiceBox({ x: 2.0, y: 0, z: -4.5 }, 'far', 'ad'), true);
  assert.equal(isInServiceBox({ x: -2.0, y: 0, z: -4.5 }, 'far', 'ad'), false);
});

test('solveShotVelocity lands close to target across the net', () => {
  const start = { x: 1.5, y: 1.15, z: 10.5 };
  const target = { x: -2.5, y: 0, z: -8.5 };
  const { vel, spin } = solveShotVelocity(start, target, 'topspin', 1.0, 0);

  const ball = createInitialBallState();
  ball.active = true;
  ball.pos = { ...start };
  ball.vel = { ...vel };
  ball.spin = { ...spin };

  const pred = predictBounce(ball);
  assert.ok(pred !== null, 'shot should bounce cleanly across the net');
  assert.ok(Math.abs(pred!.pos.x - target.x) < 1.0, `expected x near ${target.x}, got ${pred!.pos.x}`);
  assert.ok(Math.abs(pred!.pos.z - target.z) < 1.5, `expected z near ${target.z}, got ${pred!.pos.z}`);
});
