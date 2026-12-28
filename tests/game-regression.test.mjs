import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeAnswer, roundPoints, scoreRound } from '../games.mjs';
import { checkWord, endingKana, nextWordSeat, wordPoints } from '../shiritori.mjs';

const roster = { a: 'あ', b: 'い', c: 'う' };

test('同じ回答を表記ゆれ込みで集計する', () => {
  assert.equal(normalizeAnswer('　Ａ リンゴ　'), 'aりんご');
  const result = scoreRound({ game: 'match', roster }, { a: 'リンゴ', b: 'りんご　', c: 'みかん' });
  assert.deepEqual(roundPoints(result), { a: 1, b: 1 });
});

test('じゃんけんは手が2種類のときだけ勝ち手に得点', () => {
  const round = { game: 'rps', roster };
  assert.deepEqual(roundPoints(scoreRound(round, { a: 'rock', b: 'scissors', c: 'rock' })), { a: 1, c: 1 });
  for (const votes of [{ a: 'rock', b: 'scissors', c: 'paper' }, { a: 'rock', b: 'rock', c: 'rock' }]) {
    assert.deepEqual(roundPoints(scoreRound(round, votes)), {});
  }
});

test('メーターの得点と旧形式の中央値判定', () => {
  const active = { game: 'meter', roster, author: 'a', meter: { number: 1, length: 3 } };
  assert.deepEqual(scoreRound(active, { a: 5, b: 5, c: 7 }).points, { a: 3, b: 3, c: 1 });
  assert.deepEqual(scoreRound(active, { a: 5, b: 11, c: 6 }).points, { a: 2, b: 0, c: 2 });
  const legacy = { game: 'meter', roster, author: 'a' };
  assert.deepEqual(roundPoints(scoreRound(legacy, { a: 5, b: 4, c: 6 })), { a: 1, b: 1, c: 1 });
});

test('しりとりの末尾・制限・得点の条件', () => {
  assert.equal(endingKana('しょうしゃー').letter, 'や');
  assert.equal(checkWord('あんこ', { letter: 'あ', card: 'only3' }), '');
  assert.match(checkWord('あんこ', { letter: 'あ', used: { あんこ: true } }), /使われています/);
  assert.match(checkWord('あんこ', { letter: 'あ', card: 'min4' }), /4文字以上/);
  assert.equal(nextWordSeat({ actor: '0', seats: { 0: 'a', 1: 'b' } }), '1');
  const ended = { stage: 'result', seats: { 0: 'a', 1: 'b', 2: 'c' }, actor: '0' };
  assert.deepEqual(wordPoints({ ...ended, hits: { 1: 'あん' } }), { a: 0, b: 2, c: 1 });
  assert.deepEqual(wordPoints({ ...ended, hits: { 0: 'あん' } }), { a: 0, b: 2, c: 2 });
});
