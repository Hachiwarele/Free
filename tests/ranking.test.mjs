import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categories, rankingCards } from '../ranking-cards.mjs';
import {
  limits, makeCustomCard, newRanking, rankingCard, rankingPoints, rankingStandings, turnAuthor, turnCount
} from '../ranking-game.mjs';

test('10 categories contain at least 200 distinct cards with seven distinct options each', () => {
  assert.equal(categories.length, 10);
  assert.ok(rankingCards.length >= 200);
  assert.equal(new Set(rankingCards.map(card => card.id)).size, rankingCards.length);
  assert.equal(new Set(rankingCards.map(card => card.title)).size, rankingCards.length);
  for (const card of rankingCards) {
    assert.equal(card.options.length, 7, card.title);
    assert.equal(new Set(card.options).size, 7, card.title);
    assert.ok(card.title.length <= limits.title);
    assert.ok(card.options.every(option => option && option.length <= limits.option), card.title);
  }
});

test('only the highest applicable scoring condition counts', () => {
  const solution = [0, 1, 2];
  for (const [guess, points] of [
    [[0, 1, 2], 6], [[0, 2, 1], 4], [[2, 0, 1], 4], [[0, 1, 6], 2],
    [[1, 3, 2], 2], [[0, 4, 5], 1], [[3, 0, 5], 0], [[3, 4, 5], 0]
  ]) {
    assert.equal(rankingPoints(guess, solution), points);
  }
});

test('every player authors exactly the configured number of rounds for 2–6 players', () => {
  for (let size = 2; size <= 6; size++) {
    const players = Array.from({ length: size }, (_, id) => ({ uid: 'player' + id, seat: '' + id }));
    for (const times of [1, 2, 3]) {
      const { setup } = newRanking(players, { times, categories: ['旅行'], custom: [] }, max => max - 1);
      assert.equal(turnCount(setup), size * times);
      const rotation = Array.from({ length: turnCount(setup) }, (_, index) => turnAuthor(setup, index));
      assert.deepEqual(rotation, Array.from({ length: times }, () => players.map(player => player.uid)).flat());
      const cards = Object.values(setup.deck).map((_, draw) => rankingCard(setup, draw));
      assert.equal(new Set(cards.map(card => card.id)).size, cards.length);
      assert.ok(cards.every(card => card.category === '旅行'));
    }
  }
});

test('custom cards lead the deck and reject duplicate options', () => {
  const options = ['1', '2', '3', '4', '5', '6', '7'];
  const card = makeCustomCard('  好きな数字は？  ', options);
  assert.equal(card.title, '好きな数字は？');
  assert.throws(() => makeCustomCard(card.title, ['1', '１', ...options.slice(2)]));
  const players = [{ uid: 'a', seat: '0' }, { uid: 'b', seat: '1' }];
  const { setup } = newRanking(players, { times: 1, categories, custom: [card] }, () => 0);
  assert.deepEqual(rankingCard(setup, 0), { ...card, category: 'オリジナル' });
  assert.throws(() => newRanking(players, { times: 1, categories: [], custom: [card] }, () => 0));
  assert.throws(() => newRanking(players, { times: 1, categories, custom: [card, card] }, () => 0));
  const { setup: withCollision } = newRanking(players, {
    times: 1, categories, custom: [{ ...card, title: rankingCards[0].title }]
  }, () => 0);
  assert.equal(withCollision.deck.includes(rankingCards[0].id), false);
});

test('standings award shared ranks and count exact and unordered hits', () => {
  const scores = rankingStandings(['a', 'b', 'c'], [
    { author: 'a', scores: { b: 4, c: 1 } },
    { author: 'b', scores: { a: 6, c: 0 } },
    { author: 'c', scores: { a: 0, b: 2 } }
  ]);
  assert.deepEqual(scores.map(({ place, total, exact, unordered }) => [place, total, exact, unordered]), [
    [1, 6, 1, 0], [1, 6, 0, 1], [3, 1, 0, 0]
  ]);
});
