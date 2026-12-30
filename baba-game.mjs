// Pure Old Maid reducer. The host holds the deck; only public counts and the
// player's own versioned hand are readable by other clients.
export const JOKER = 52;
export const rank = card => card === JOKER ? -1 : card % 13;
export const cardLabel = card => card === JOKER ? 'JOKER' : ['A','2','3','4','5','6','7','8','9','10','J','Q','K'][rank(card)];
export const cardSuit = card => card === JOKER ? '★' : ['♠','♥','♣','♦'][Math.floor(card / 13)];
export const handCards = hand => hand?.cards ? hand.cards.split(',').map(Number) : [];
const pack = (cards, version, drawn = -1) => ({ cards: cards.join(','), version, drawn });
export function shuffle(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function removePairs(cards) {
  const remaining = [];
  let pairs = 0;
  for (const card of cards) {
    const index = card === JOKER ? -1 : remaining.findIndex(other => rank(other) === rank(card));
    if (index < 0) remaining.push(card);
    else { remaining.splice(index, 1); pairs++; }
  }
  return { remaining, pairs };
}
const nextActive = (order, counts, from) => {
  for (let i = 1; i <= order.length; i++) {
    const id = order[(order.indexOf(from) + i) % order.length];
    if (counts[id] > 0) return id;
  }
};
function setTurn(board, from) {
  const active = board.order.filter(id => board.counts[id] > 0);
  if (active.length === 1) {
    board.loser = active[0];
    board.turn = '';
    board.target = '';
    board.ranks[active[0]] = board.order.length;
    board.finished = true;
  } else {
    board.turn = nextActive(board.order, board.counts, from);
    board.target = nextActive(board.order, board.counts, board.turn);
    board.finished = false;
  }
}
export function newBaba(ids, random = max => crypto.getRandomValues(new Uint32Array(1))[0] % max) {
  if (ids.length < 2 || ids.length > 6 || new Set(ids).size !== ids.length) throw new Error('2〜6人で遊べます。');
  const order = shuffle(ids, random);
  const deck = shuffle(Array.from({length: 53}, (_, i) => i), random);
  const dealt = Object.fromEntries(order.map(id => [id, []]));
  deck.forEach((card, i) => dealt[order[i % order.length]].push(card));
  const board = { order, version: 0, counts: {}, ranks: {}, pairs: 0, finished: false };
  const hands = {};
  for (const id of order) {
    const { remaining, pairs } = removePairs(dealt[id]);
    board.counts[id] = remaining.length;
    board.pairs += pairs;
    if (!remaining.length) board.ranks[id] = Object.keys(board.ranks).length + 1;
    hands[id] = pack(remaining, 0);
  }
  setTurn(board, order.at(-1));
  return { board, hands };
}
export function applyDraw(state, actor, request) {
  const board = state?.board;
  if (!board || board.finished || actor !== board.turn || request?.version !== board.version ||
      !Number.isInteger(request.index) || request.index < 0 || request.index >= board.counts[board.target]) return;
  const next = structuredClone(state);
  const b = next.board;
  b.ranks ??= {};
  const target = b.target;
  const taken = handCards(next.hands[target]);
  const own = handCards(next.hands[actor]);
  if (taken.length !== b.counts[target] || own.length !== b.counts[actor]) return;
  const card = taken.splice(request.index, 1)[0];
  const { remaining, pairs } = removePairs([...own, card]);
  b.version++;
  b.counts[target] = taken.length;
  b.counts[actor] = remaining.length;
  b.pairs += pairs;
  // A player whose last card was taken finishes first; then the drawer.
  for (const id of [target, actor]) {
    if (b.counts[id] === 0 && !b.ranks[id]) b.ranks[id] = Object.keys(b.ranks).length + 1;
  }
  b.last = { actor, target, pair: Boolean(pairs) };
  for (const id of b.order) {
    next.hands[id] = pack(id === actor ? remaining : id === target ? taken : handCards(next.hands[id]),
      b.version, id === actor ? card : -1);
  }
  // The target becomes the next player, unless they just went out.
  setTurn(b, actor);
  delete next.requests;
  return next;
}
export function babaPoints(board) {
  return board?.finished ? Object.fromEntries(board.order.map(id => [id, id === board.loser ? 0 : 1])) : {};
}
