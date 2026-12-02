export const games = {
  match: {
    title: 'みんなの答え合わせ', icon: '💬', tone: 'lilac',
    description: '同じお題にひとこと。答えがかぶった人に１点！',
    prompts: ['コンビニに寄るとつい買うものは？', '夏祭りで最初に食べたいものは？', 'お弁当に入っているとうれしいおかずは？', '雨の日に家でやりたいことは？', '朝ごはんといえば？', '映画館のお供といえば？', '動物園で最初に見たい動物は？', '旅行に絶対持っていくものは？']
  },
  meter: {
    title: 'ひらめきメーター', icon: '🎯', tone: 'peach',
    description: '出題者のたとえをヒントに、秘密の目盛りをみんなで当てよう。',
    prompts: ['休日の予定の楽しみ度', '夜中に食べると背徳感があるもの', 'もらうとびっくりするプレゼント', '家で飼うのが大変そうな生き物', '旅行先でやってみたいこと', '起きてすぐ食べるには重いもの']
  },
  rps: {
    title: 'じゃんけん', icon: '✊', tone: 'mint',
    description: 'みんなで一斉にグー・チョキ・パー。勝った人に１点！'
  }
};

export const hands = { rock: '✊ グー', scissors: '✌️ チョキ', paper: '✋ パー' };
const beats = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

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
  const target = votes[round.author];
  const guesses = players.filter(id => id !== round.author).map(id => votes[id]).sort((a, b) => a - b);
  if (typeof target !== 'number' || !guesses.length) return { winners: [], summary: 'ラウンドを集計できませんでした。' };
  const middle = Math.floor(guesses.length / 2);
  const estimate = guesses.length % 2 ? guesses[middle] : (guesses[middle - 1] + guesses[middle]) / 2;
  const success = Math.abs(estimate - target) <= 1;
  return { winners: success ? ids : [], summary: `正解は ${target}。みんなの予想の中央値は ${estimate}。 ${success ? 'チーム成功！ 全員に１点' : 'あと一歩！'}` };
}
