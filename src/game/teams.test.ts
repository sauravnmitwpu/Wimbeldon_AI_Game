import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllPlayersFlat, getTeamPairLabel, WIMBLEDON_TEAMS } from './teams';

test('defines two distinct teams with unique named players', () => {
  const emerald = WIMBLEDON_TEAMS.emerald;
  const imperial = WIMBLEDON_TEAMS.imperial;

  assert.notEqual(emerald.id, imperial.id);
  assert.notEqual(emerald.name, imperial.name);
  assert.ok(emerald.players.length >= 2);
  assert.ok(imperial.players.length >= 2);

  const all = getAllPlayersFlat();
  const names = new Set(all.map((x) => x.player.name));
  assert.equal(names.size, all.length, 'every player must have a unique name');
});

test('formats singles and doubles team labels cleanly', () => {
  const emerald = WIMBLEDON_TEAMS.emerald;
  assert.equal(getTeamPairLabel(emerald, 0, 1, 'singles'), 'A. Sharma');
  assert.equal(getTeamPairLabel(emerald, 0, 1, 'doubles'), 'A. Sharma / C. Bennett');
});
