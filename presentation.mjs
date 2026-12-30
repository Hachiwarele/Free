import { games } from './games.mjs?v=baba1';

const instructions = {
  match: ['お題を読んで、一言で答えを入力します。', '全員が送信したら部屋主が答えを公開します。同じ答えの人にそれぞれ1点。ひらがな・カタカナ、全角・半角、空白の違いはそろえて判定します。'],
  meter: ['お題とたとえを読んで、1〜10の目盛りを予想します。2人なら共通のヒントで全4問。3人以上では、順番に出題者が秘密の目盛りをたとえで表します。', 'ぴったり3点、1違い2点、2違い1点。出題者には、予想した人の中で最も高かった点が入ります。'],
  rps: ['グー・チョキ・パーから、出したい手をひとつ選びます。全員の手がそろうまで内容は秘密です。', '公開して2種類の手が出たら、勝った手の人に1点。全員が同じ手、または3種類すべて出たらあいこです。'],
  shiritori: ['最初に秘密のひらがな2文字を決めます。自分の手番では、30秒以内に前の言葉につながる3文字以上のひらがなを入力します。', 'NGを踏む、「ん」「を」で終わる、または時間切れで試合終了です。スペシャルでは手番ごとの制限カードも守ります。'],
  baba: ['ジョーカー1枚入りの53枚を配り、同じ数字のペアは自動で捨てます。', '順番に次の人の伏せられたカードを1枚引きます。手札がなくなればあがり。最後までジョーカーを持った人が負けで、それ以外の人に1点ずつ入ります。'],
  ranking: ['7つの選択肢から出題者が上位3つを選び、ほかの人はその順番を予想します。全員が確定したら予想を公開し、正解を3位からめくります。', '3連単6点、3連複4点、2つ一致で2点、1位だけ的中で1点。最も高い条件だけを適用します。出題者は交代し、全員が同じ回数だけ担当します。']
};

export const gameOrder = ['ranking', 'match', 'meter', 'rps', 'shiritori', 'baba'];
export const playerRange = id => id === 'shiritori' ? '2〜4人' : '2〜6人';
export const avatarImage = id => './assets/players/' + id + '.webp';

export function gameArt(id, eager = false) {
  if (id === 'baba') {
    const art = document.createElement('div');
    art.className = 'baba-art';
    art.setAttribute('aria-hidden', 'true');
    for (const [symbol, label] of [['♠','A'], ['♥','Q'], ['☾','JOKER']]) {
      const card = document.createElement('span');
      card.className = 'baba-art-card';
      const small = document.createElement('small'); small.textContent = label;
      const mark = document.createElement('b'); mark.textContent = symbol;
      card.append(small, mark);
      art.append(card);
    }
    return art;
  }
  const art = new Image(420, 420);
  art.alt = '';
  art.decoding = 'async';
  art.loading = eager ? 'eager' : 'lazy';
  art.src = './assets/' + id + '.webp';
  return art;
}

export function openRules(game) {
  const dialog = document.getElementById('help-dialog');
  if (!dialog) return;
  const content = document.getElementById('help-body');
  content.replaceChildren();
  document.getElementById('help-title').textContent = game ? games[game].title : '遊び方';
  if (!game) {
    const steps = document.createElement('ol');
    steps.className = 'help-steps';
    for (const line of [
      'ニックネームを入れて部屋をつくるか、届いた招待コードで参加します。',
      '招待リンクを友達に送ります。部屋主はロビーで4桁コードも発行できます。',
      'みんなが集まったら、部屋主がゲームを始めます。'
    ]) {
      const item = document.createElement('li');
      item.textContent = line;
      steps.append(item);
    }
    content.append(steps);
  }
  for (const id of game ? [game] : gameOrder) {
    const section = document.createElement(game ? 'section' : 'details');
    section.className = 'help-game';
    section.dataset.game = id;
    const head = document.createElement(game ? 'p' : 'summary');
    head.textContent = game ? playerRange(id) : games[id].title;
    section.append(head);
    for (const line of instructions[id]) {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      section.append(paragraph);
    }
    content.append(section);
  }
  if (!dialog.open) dialog.showModal();
}

