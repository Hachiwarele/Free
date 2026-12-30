import test from 'node:test';
import assert from 'node:assert/strict';
import { newBaba, applyDraw, handCards, removePairs, rank, JOKER, babaPoints } from '../baba-game.mjs';
const rng = seed => max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) % max; };
test('pairs disappear while the joker remains', () => {
  assert.deepEqual(removePairs([0,13,1,14,JOKER]), {remaining:[JOKER],pairs:2});
});
test('valid games finish with one joker, complete rankings and 26 discarded pairs', () => {
  for (let size = 2; size <= 6; size++) {
    for (let seed = 1; seed <= 200; seed++) {
      const random = rng(seed), ids = Array.from({length:size}, (_,i) => 'u'+i);
      let state = newBaba(ids,random), steps = 0;
      while (!state.board.finished) {
        const b = state.board, all = Object.values(state.hands).flatMap(handCards);
        assert.equal(all.length + b.pairs * 2, 53);
        assert.equal(new Set(all).size, all.length);
        assert.ok(all.includes(JOKER));
        assert.notEqual(b.target, b.turn);
        for (const [id,hand] of Object.entries(state.hands)) {
          const cards = handCards(hand);
          assert.equal(cards.length,b.counts[id]);
          assert.equal(new Set(cards.map(rank)).size,cards.length);
          assert.equal(hand.version,b.version);
        }
        assert.equal(applyDraw(state, b.target, {version:b.version,index:0}), undefined);
        assert.equal(applyDraw(state, b.turn, {version:b.version-1,index:0}), undefined);
        assert.equal(applyDraw(state, b.turn, {version:b.version,index:b.counts[b.target]}), undefined);
        const next = applyDraw(state,b.turn,{version:b.version,index:random(b.counts[b.target])});
        assert.ok(next);
        state = next;
        assert.ok(++steps < 10000);
      }
      assert.equal(state.board.pairs,26);
      assert.deepEqual(handCards(state.hands[state.board.loser]),[JOKER]);
      assert.deepEqual(Object.values(state.board.ranks).sort((a,b)=>a-b), Array.from({length:size},(_,i)=>i+1));
      assert.equal(Object.values(babaPoints(state.board)).reduce((a,b)=>a+b,0), size-1);
    }
  }
});
test('Firebase removes empty objects; a game still advances', () => {
 const state = newBaba(['a','b','c'],rng(1)); delete state.board.ranks;
 if (!state.board.finished) assert.ok(applyDraw(state,state.board.turn,{version:0,index:0}));
});
