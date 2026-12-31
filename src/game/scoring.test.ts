import test from 'node:test';
import assert from 'node:assert/strict';
import {
  awardPoint,
  createMatchScore,
  formatPointLabel,
  formatUmpireScoreCall,
  getServeSide,
  isBreakPointState,
  recordServeFault,
} from './scoring';

test('standard game scoring progresses 0 -> 15 -> 30 -> 40 -> Deuce -> AD -> Game', () => {
  let score = createMatchScore(3, 'near');
  assert.equal(formatPointLabel(score, 'near'), '0');
  assert.equal(getServeSide(score), 'deuce');

  score = awardPoint(score, 'near').score;
  assert.equal(formatPointLabel(score, 'near'), '15');
  assert.equal(getServeSide(score), 'ad');

  score = awardPoint(score, 'near').score;
  score = awardPoint(score, 'near').score;
  assert.equal(formatPointLabel(score, 'near'), '40');

  score = awardPoint(score, 'far').score;
  score = awardPoint(score, 'far').score;
  score = awardPoint(score, 'far').score;
  assert.equal(formatUmpireScoreCall(score, 'Player', 'Rival'), 'Deuce');

  score = awardPoint(score, 'far').score;
  assert.equal(formatPointLabel(score, 'far'), 'AD');
  assert.equal(isBreakPointState(score), 'far');

  const wonGame = awardPoint(score, 'far');
  assert.equal(wonGame.events.gameWonBy, 'far');
  assert.equal(wonGame.score.games.far, 1);
  assert.equal(wonGame.score.server, 'far');
  assert.equal(wonGame.events.swappedEnds, true);
});

test('serve fault followed by second fault awards double fault', () => {
  const s0 = createMatchScore(3, 'near');
  const f1 = recordServeFault(s0);
  assert.equal(f1.isDoubleFault, false);
  assert.equal(f1.score.serveFaults, 1);

  const f2 = recordServeFault(f1.score);
  assert.equal(f2.isDoubleFault, true);
});

test('6-6 triggers Wimbledon tie-break and alternates server correctly', () => {
  let score = createMatchScore(3, 'near');
  score.games = { near: 6, far: 5 };
  score.points = { near: 0, far: 3 };
  score.server = 'far';

  const res = awardPoint(score, 'far');
  assert.equal(res.events.isTiebreakStart, true);
  assert.equal(res.score.isTiebreak, true);
  assert.equal(res.score.tiebreakTarget, 7);
  assert.equal(res.score.server, 'near');

  // Point 1 served by near -> after point 1, server switches to far for 2 points
  let tb = awardPoint(res.score, 'near').score;
  assert.equal(tb.server, 'far');
  tb = awardPoint(tb, 'far').score;
  assert.equal(tb.server, 'far');
  tb = awardPoint(tb, 'far').score;
  assert.equal(tb.server, 'near');
});

test('winning tie-break wins the set and increments sets count', () => {
  let score = createMatchScore(1, 'near');
  score.games = { near: 6, far: 6 };
  score.isTiebreak = true;
  score.tiebreakTarget = 7;
  score.tiebreakFirstServer = 'near';
  score.points = { near: 6, far: 4 };

  const res = awardPoint(score, 'near');
  assert.equal(res.events.setWonBy, 'near');
  assert.equal(res.events.matchWonBy, 'near');
  assert.equal(res.score.sets.near, 1);
  assert.equal(res.score.setHistory.length, 1);
  assert.deepEqual(res.score.setHistory[0].tiebreak, { near: 7, far: 4 });
});
