import { categories, rankingCards } from './ranking-cards.mjs?v=ranking';

export { categories };
export const outcomeLabels = { 6: '3連単', 4: '3連複', 2: '選択肢が2つ的中', 1: '1位的中', 0: 'はずれ' };
export const limits = { custom: 8, title: 80, option: 32 };
const stock = new Map(rankingCards.map(card => [card.id, card]));
export const promptKey = title => title.normalize('NFKC').replace(/\s+/gu, '');

export function makeCustomCard(title, options) {
  title = title.trim();
  options = options.map(option => option.trim());
  if (!title || title.length > limits.title || options.length !== 7 ||
      options.some(option => !option || option.length > limits.option) ||
      new Set(options.map(option => option.normalize('NFKC'))).size !== 7) {
    throw new Error('お題と、重複しない7つの選択肢を入力してください。');
  }
  return { title, options };
}

export function newRanking(players, settings, randomIndex) {
  const order = players.map(player => player.uid);
  if (order.length < 2 || order.length > 6) throw new Error('2〜6人で遊べます。');
  const seats = Object.fromEntries(players.map(player => [player.uid, player.seat]));
  const custom = Object.fromEntries(settings.custom.map((card, index) => ['c' + index, card]));
  const customTitles = new Set(settings.custom.map(card => promptKey(card.title)));
  if (customTitles.size !== settings.custom.length) throw new Error('同じオリジナルお題が登録されています。');
  const deck = rankingCards.filter(card =>
    settings.categories.includes(card.category) && !customTitles.has(promptKey(card.title))).map(card => card.id);
  const total = order.length * settings.times;
  if (deck.length + settings.custom.length < total) throw new Error(`お題を${total}枚以上用意してください。`);
  for (let index = deck.length - 1; index > 0; index--) {
    const other = randomIndex(index + 1);
    [deck[index], deck[other]] = [deck[other], deck[index]];
  }
  return {
    setup: { order, seats, size: order.length, times: settings.times, categories: settings.categories, custom, deck: [...Object.keys(custom), ...deck] },
    current: 0,
    rounds: { 0: { board: { author: order[0], step: 0, draw: 0 } } }
  };
}

export function rankingCard(setup, draw) {
  const id = setup.deck[draw];
  const custom = setup.custom?.[id];
  return custom ? { ...custom, category: 'オリジナル' } : stock.get(id);
}

export const turnCount = setup => setup.size * setup.times;
export const turnAuthor = (setup, index) => setup.order[index % setup.size];

export function packRanking([a, b, c], draw) {
  return { a, b, c, draw };
}

export function unpackRanking(ballot) {
  return [ballot.a, ballot.b, ballot.c];
}

export function rankingPoints(guess, answer) {
  if (guess.every((choice, index) => choice === answer[index])) return 6;
  const matches = guess.filter(choice => answer.includes(choice)).length;
  if (matches === 3) return 4;
  if (matches === 2) return 2;
  return guess[0] === answer[0] ? 1 : 0;
}

export function roundRanking(setup, board, guesses, answer) {
  const { author } = board;
  return {
    author, card: rankingCard(setup, board.draw),
    scores: Object.fromEntries(Object.entries(guesses).map(([id, ballot]) =>
      [id, rankingPoints(unpackRanking(ballot), answer)]))
  };
}

export function rankingStandings(order, history) {
  const standings = order.map(id => {
    const points = history.map(round => round.scores[id] ?? 0);
    return {
      id, points, total: points.reduce((sum, score) => sum + score, 0),
      exact: points.filter(score => score === 6).length,
      unordered: points.filter(score => score === 4).length
    };
  }).sort((first, second) => second.total - first.total);
  let place;
  return standings.map((player, index) => {
    if (index === 0 || player.total !== standings[index - 1].total) place = index + 1;
    return { ...player, place };
  });
}
