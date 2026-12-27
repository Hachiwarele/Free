export const games = {
  match: {
    title: 'みんなの答え合わせ', icon: '💬', tone: 'lilac',
    description: '同じお題にひとこと。答えがかぶった人に１点！',
    prompts: ['コンビニに寄るとつい買うものは？', '夏祭りで最初に食べたいものは？', 'お弁当に入っているとうれしいおかずは？', '雨の日に家でやりたいことは？', '朝ごはんといえば？', '映画館のお供といえば？', '動物園で最初に見たい動物は？', '旅行に絶対持っていくものは？']
  },
  meter: {
    title: 'ひらめきメーター', icon: '🎯', tone: 'peach',
    description: 'ヒントから秘密の目盛りを予想。近いほど得点が入る個人戦。',
    prompts: ['休日の予定の楽しみ度', '夜中に食べると背徳感があるもの', 'もらうとびっくりするプレゼント', '家で飼うのが大変そうな生き物', '旅行先でやってみたいこと', '起きてすぐ食べるには重いもの']
  },
  rps: {
    title: 'じゃんけん', icon: '✊', tone: 'mint',
    description: 'みんなで一斉にグー・チョキ・パー。勝った人に１点！'
  },
  shiritori: {
    title: 'NGしりとり', icon: 'あ', tone: 'coral',
    description: '秘密の2文字を仕掛ける、2〜4人のしりとり。'
  },
  ranking: {
    title: '以心伝心ランキング', icon: '♛', tone: 'ranking-icon',
    description: 'あの人なら何を選ぶ？ 秘密のベスト3を当てよう。'
  }
};

export const hands = { rock: '✊ グー', scissors: '✌️ チョキ', paper: '✋ パー' };
const beats = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

const preparedHints = [
  ['休日の予定の楽しみ度', '友達と日帰りで遊園地へ行く', 9],
  ['休日の予定の楽しみ度', '積んでいた本を読みながらゆっくり過ごす', 6],
  ['休日の予定の楽しみ度', '期限の迫った書類を一日中整理する', 2],
  ['もらうとびっくりするプレゼント', '普段よく飲むお茶のティーバッグ', 2],
  ['もらうとびっくりするプレゼント', 'あなたを主人公にした手描きの漫画', 8],
  ['もらうとびっくりするプレゼント', '手作りクッキーと短い手紙', 5],
  ['家で飼うのが大変そうな生き物', '小さな水槽のメダカ', 3],
  ['家で飼うのが大変そうな生き物', '広い屋外の柵が必要なヤギ', 8],
  ['家で飼うのが大変そうな生き物', 'シロナガスクジラ', 10],
  ['起きてすぐ食べるには重いもの', '白湯をひと口', 1],
  ['起きてすぐ食べるには重いもの', '焼きチーズをのせたトースト', 5],
  ['起きてすぐ食べるには重いもの', '大盛りの唐揚げ定食', 9],
  ['夜中に食べると背徳感があるもの', 'カットしたりんごを少し', 3],
  ['夜中に食べると背徳感があるもの', '濃厚なチーズケーキ', 7],
  ['夜中に食べると背徳感があるもの', '大盛りラーメンにチャーシューと背脂を追加', 10],
  ['旅行先でやってみたいこと', '地元のお店でお気に入りのお菓子を探す', 6],
  ['旅行先でやってみたいこと', '夜の砂漠で満天の星を見る', 9],
  ['旅行先でやってみたいこと', '宿の部屋で洗濯物をたたむ', 2],
  ['雨に濡れたときの困り度', '軒下で待っていたら袖先に数滴かかった', 2],
  ['雨に濡れたときの困り度', '駅まで歩いて靴下までびしょ濡れになった', 8]
];

export const preparedHintCount = preparedHints.length;
export function preparedHint(round) {
  const hint = preparedHints[round.meter?.hint];
  if (!hint) return undefined;
  const [prompt, clue, target] = hint;
  return { prompt, clue, target };
}

export function roundPoints(result) {
  return result.points ?? Object.fromEntries(result.winners.map(id => [id, 1]));
}

export function meterSeriesScores(round, result) {
  const gained = roundPoints(result);
  return Object.fromEntries(Object.keys(round.roster).map(id => [id, (round.meter.scores?.[id] ?? 0) + (gained[id] ?? 0)]));
}

export function normalizeAnswer(answer) {
  return answer.normalize('NFKC').toLowerCase().replace(/\s+/gu, '').replace(/[ァ-ヶ]/gu, letter =>
    String.fromCharCode(letter.charCodeAt(0) - 0x60));
}

export function scoreRound(round, votes) {
  const ids = Object.keys(round.roster);
  const players = ids.filter(id => Object.hasOwn(votes, id));
  if (round.game === 'match') {
    const answers = players.map(id => normalizeAnswer(votes[id]));
    return {
      winners: players.filter((id, index) => answers.filter(answer => answer === answers[index]).length > 1),
      summary: '同じ答えを書いた人に１点'
    };
  }
  if (round.game === 'rps') {
    const present = new Set(players.map(id => votes[id]));
    const winners = present.size === 2 ? players.filter(id => present.has(beats[votes[id]])) : [];
    return { winners, summary: winners.length ? '勝った人に１点' : 'あいこ！' };
  }
  if (round.meter) {
    const target = preparedHint(round)?.target ?? votes[round.author];
    if (!Number.isInteger(target) || target < 1 || target > 10) {
      return { winners: [], points: {}, summary: 'ラウンドを集計できませんでした。' };
    }
    const guesses = players.filter(id => id !== round.author && Number.isInteger(votes[id]));
    const points = Object.fromEntries(guesses.map(id => [id, Math.max(0, 3 - Math.abs(votes[id] - target))]));
    if (round.author) points[round.author] = Math.max(0, ...Object.values(points));
    return { target, winners: guesses.filter(id => votes[id] === target), points, summary: `正解は ${target}！` };
  }
  const target = votes[round.author];
  const guesses = players.filter(id => id !== round.author).map(id => votes[id]).sort((a, b) => a - b);
  if (typeof target !== 'number' || !guesses.length) return { winners: [], summary: 'ラウンドを集計できませんでした。' };
  const middle = Math.floor(guesses.length / 2);
  const estimate = guesses.length % 2 ? guesses[middle] : (guesses[middle - 1] + guesses[middle]) / 2;
  const success = Math.abs(estimate - target) <= 1;
  return { winners: success ? ids : [], summary: `正解は ${target}。みんなの予想の中央値は ${estimate}。 ${success ? 'チーム成功！ 全員に１点' : 'あと一歩！'}` };
}
