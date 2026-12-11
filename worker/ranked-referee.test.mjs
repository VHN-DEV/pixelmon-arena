import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pairQueuedPlayers, decideMatchOutcome, findDeadlineAfterReport, resolveDispute, carryIntoSeason,
  BOT_AFTER_MS, MIN_BOT_MATCH_MS, REPORT_GRACE_MS, LONGEST_BATTLE_MS,
} from './ranked-referee.js';

const NOW = 1_000_000;
const player = (uid, points, waitedMs) => ({ uid, points, queuedAt: NOW - waitedMs });

test('pairs the closest players first and leaves far-apart ones waiting', () => {
  const a = player('a', 1000, 5000), b = player('b', 1400, 4000), c = player('c', 1050, 1000), d = player('d', 1350, 0);
  const { pairs, bots } = pairQueuedPlayers([d, c, b, a], NOW);
  assert.deepEqual(pairs.map(([host, guest]) => host.uid + guest.uid), ['ac', 'bd']);
  assert.equal(bots.length, 0);
  // vừa vào hàng chờ thì 400 điểm là quá xa
  assert.deepEqual(pairQueuedPlayers([player('x', 1000, 0), player('y', 1400, 0)], NOW).pairs, []);
});

test('widens the allowed gap the longer someone waits, up to a limit', () => {
  const { pairs } = pairQueuedPlayers([player('x', 1000, 25_000), player('y', 1300, 0)], NOW);
  assert.equal(pairs.length, 1);
  // chờ bao lâu cũng không ghép người cách 400 điểm: người chờ lâu đấu bot
  const far = pairQueuedPlayers([player('x', 1000, 120_000), player('y', 1400, 0)], NOW);
  assert.equal(far.pairs.length, 0);
  assert.deepEqual(far.bots.map((entry) => entry.uid), ['x']);
});

test('gives a bot after the wait limit, never pairs an account with itself', () => {
  const { pairs, bots } = pairQueuedPlayers([player('a', 1000, BOT_AFTER_MS), player('a', 1000, 1000)], NOW);
  assert.equal(pairs.length, 0);
  assert.deepEqual(bots.map((entry) => entry.queuedAt), [NOW - BOT_AFTER_MS]);
});

test('pairs only players on the same game build', () => {
  const onBuild = (uid, build) => ({ ...player(uid, 1000, BOT_AFTER_MS), build });
  const { pairs, bots } = pairQueuedPlayers([onBuild('a', '/assets/index-1.js'), onBuild('b', '/assets/index-2.js'), onBuild('c', '/assets/index-1.js')], NOW);
  assert.deepEqual(pairs.map(([host, guest]) => host.uid + guest.uid), ['ac']);
  assert.deepEqual(bots.map((entry) => entry.uid), ['b']);
});

const humanMatch = (hostReport, guestReport, deadline = NOW + 1) => ({ isBot: false, hostReport, guestReport, deadline });

test('settles a human match when both devices agree, trusts an admitted loss, flags conflicting wins', () => {
  assert.equal(decideMatchOutcome(humanMatch('win', 'loss'), NOW), 'host');
  assert.equal(decideMatchOutcome(humanMatch('loss', 'win'), NOW), 'guest');
  assert.equal(decideMatchOutcome(humanMatch('draw', 'draw'), NOW), 'void');
  assert.equal(decideMatchOutcome(humanMatch('loss', 'loss'), NOW), 'void');
  // bên kia báo trận không đánh xong (lệch nhau, đối thủ không vào phòng) mà mình nhận thua: tin lời nhận thua
  assert.equal(decideMatchOutcome(humanMatch('loss', 'draw'), NOW), 'guest');
  assert.equal(decideMatchOutcome(humanMatch('win', 'win'), NOW), 'dispute');
  assert.equal(decideMatchOutcome(humanMatch('draw', 'win'), NOW), 'dispute');
});

test('waits for the second report, then trusts the one that came', () => {
  assert.equal(decideMatchOutcome(humanMatch('win', null), NOW), null);
  assert.equal(decideMatchOutcome(humanMatch('win', null, NOW), NOW), 'host');
  assert.equal(decideMatchOutcome(humanMatch(null, 'loss', NOW), NOW), 'host');
  assert.equal(decideMatchOutcome(humanMatch(null, 'draw', NOW), NOW), 'void');
  assert.equal(decideMatchOutcome(humanMatch(null, null, NOW), NOW), 'void');
  const longAgo = NOW - LONGEST_BATTLE_MS;
  assert.equal(findDeadlineAfterReport({ isBot: false, createdAt: longAgo, deadline: NOW + 999_999 }, NOW), NOW + REPORT_GRACE_MS);
});

test('a win reported at the start of a battle is not trusted alone before the battle could be over', () => {
  const created = NOW - 5000;
  assert.equal(findDeadlineAfterReport({ isBot: false, createdAt: created, deadline: created + 999_999 }, NOW), created + LONGEST_BATTLE_MS);
});

test('a new season starts points, best rank and win streak again but keeps the dispute record', () => {
  const lastSeason = { points: 800, bestTier: 13, streak: 3, played: 50, disputes: 2, season: 100, lastSeason: 0, lastTier: 0 };
  // 800 điểm lúc hết mùa là Ultra Ball Rank 1 (bậc 12): thưởng cuối mùa theo bậc này, không theo bậc cao nhất từng đạt
  assert.deepEqual(carryIntoSeason(lastSeason, 101),
    { points: 0, bestTier: 0, streak: 0, played: 50, disputes: 2, season: 101, lastSeason: 100, lastTier: 12 });
  assert.equal(carryIntoSeason(lastSeason, 100), lastSeason);
});

test('a dispute goes against the account that keeps disputing results', () => {
  const honest = { played: 40, disputes: 1 }, liar = { played: 12, disputes: 5 }, newcomer = { played: 0, disputes: 0 };
  assert.equal(resolveDispute(honest, liar), 'host');
  assert.equal(resolveDispute(liar, newcomer), 'guest');
  assert.equal(resolveDispute(honest, newcomer), 'void');
  assert.equal(resolveDispute(liar, liar), 'void');
});

test('a bot win counts only after the minimum length, a missing bot report is a loss', () => {
  const created = NOW - 1000;
  const reported = { isBot: true, hostReport: 'win', guestReport: null, createdAt: created };
  reported.deadline = findDeadlineAfterReport({ ...reported, deadline: created + 999_999 }, NOW);
  assert.equal(reported.deadline, created + MIN_BOT_MATCH_MS);
  assert.equal(decideMatchOutcome(reported, NOW), null);
  assert.equal(decideMatchOutcome(reported, created + MIN_BOT_MATCH_MS), 'host');
  assert.equal(decideMatchOutcome({ isBot: true, hostReport: null, guestReport: null, deadline: NOW }, NOW), 'guest');
  assert.equal(decideMatchOutcome({ isBot: true, hostReport: 'draw', guestReport: null, deadline: NOW }, NOW), 'void');
});
