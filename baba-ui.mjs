import { cardLabel, cardSuit, handCards, applyDraw, babaPoints, JOKER } from './baba-game.mjs?v=baba1';
import { playEffect } from './effects.mjs?v=clubhouse';
const el = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
function face(card) {
  const node = el('div', '', 'baba-face');
  const label = cardLabel(card), suit = cardSuit(card);
  if (card === JOKER) {
    node.classList.add('joker');
    node.append(el('small', 'JOKER'), el('strong', '☾'), el('small', 'JOKER'));
  } else {
    if (suit === '♥' || suit === '♦') node.classList.add('red');
    node.append(el('small', label + suit), el('strong', suit), el('small', label + suit));
  }
  node.setAttribute('aria-label', card === JOKER ? 'ジョーカー' : label + suit);
  return node;
}
export function mountBaba({ panel, names, uid, path, subscribe, write, transact, isHost, online, missing, lobby, replay, changed, avatarFor }) {
  let board, hand, pending = false, processing = false, closed = false, error = '', seen = -1, hostState;
  const stops = [];
  panel.dataset.game = 'baba';
  function button(label, callback, primary = false, disabled = false) {
    const btn = el('button', label, primary ? 'primary' : '');
    btn.type = 'button';
    btn.disabled = disabled || pending || !online();
    btn.addEventListener('click', callback);
    return btn;
  }
  function fail() {
    if (closed) return;
    error = 'データを読み込めませんでした。Firebaseのルールと接続を確認してください。';
    render();
  }
  async function perform(task) {
    if (pending || closed || !online()) return;
    pending = true; error = ''; render();
    try { await task(); }
    catch (err) { error = err?.message && !err.code ? err.message : '操作を反映できませんでした。もう一度お試しください。'; }
    finally { pending = false; if (!closed) render(); }
  }
  function process() {
    if (closed || processing || !online() || !isHost() || !hostState || hostState.board?.finished || missing()) return;
    const { board: current, requests } = hostState;
    const request = requests?.[current?.turn];
    if (!current || !request || request.version !== current.version) return;
    processing = true;
    const turn = current.turn, version = current.version;
    transact(path, value => {
      if (!value || value.board?.version !== version || value.board.turn !== turn) return;
      return applyDraw(value, turn, value.requests?.[turn]);
    }).catch(fail).finally(() => {
      processing = false;
      if (!closed) {
        render();
        if (hostState?.board?.version > version) process();
      }
    });
  }
  function submit(index) {
    const version = board.version;
    return perform(async () => {
      await write(path + '/requests/' + uid, { version, index });
      if (closed || board?.version !== version) return;
      // The host processes the request; prevent a second selection until the version changes.
      waitingVersion = version;
    });
  }
  let waitingVersion = -1;
  function render() {
    if (closed) return;
    const root = el('div', '', 'baba-content');
    const name = id => names[id] ?? 'プレイヤー';
    const heading = el('div', '', 'baba-heading');
    heading.append(el('h2', 'ババ抜き'), el('span', board ? `${board.pairs} / 26 ペア` : 'カードを配っています', 'baba-counter'));
    root.append(heading);
    const ready = !!board && hand?.version === board.version;
    const interrupted = missing() && !board?.finished;
    if (!board || !ready) root.append(el('p', 'カードを準備しています…', 'baba-status'));
    if (interrupted) root.append(el('p', '参加者が退出しました。部屋主がロビーへ戻せます。', 'baba-status'));
    if (!online()) root.append(el('p', '再接続を待っています。', 'baba-status'));
    if (error) root.append(el('p', error, 'baba-error'));
    if (ready) {
      const table = el('div', '', 'baba-table');
      const seats = el('div', '', 'baba-seats');
      for (const id of board.order) {
        const seat = el('div', '', 'baba-seat');
        if (id === board.turn) seat.classList.add('current');
        if (id === board.target) seat.classList.add('target');
        const img = el('img'); img.src = avatarFor(id); img.alt = '';
        const text = el('div');
        text.append(el('strong', name(id) + (id === uid ? '（自分）' : '')),
          el('small', board.ranks?.[id] ? (id === board.loser ? 'ババ！' : board.ranks[id] + '位 あがり') : board.counts[id] + '枚'));
        seat.append(img, text);
        seats.append(seat);
      }
      table.append(seats);
      if (board.finished) {
        table.append(el('p', board.loser === uid ? 'ババが残ってしまった！' : name(board.loser) + 'さんにババが残りました', 'baba-result'));
        const list = el('ol', '', 'baba-standings');
        for (const id of [...board.order].sort((a,b) => board.ranks[a] - board.ranks[b])) {
          const row = el('li');
          row.append(el('span', board.ranks[id] + '位'), el('strong', name(id)), el('span', id === board.loser ? 'ジョーカー' : '+1点'));
          list.append(row);
        }
        table.append(list);
      } else {
        const mine = board.turn === uid;
        const picking = mine && !interrupted && waitingVersion !== board.version && !pending && online();
        const status = el('p', mine ? name(board.target) + 'さんから1枚引いてください' : name(board.turn) + 'さんの番', 'baba-status');
        status.setAttribute('role', 'status');
        table.append(status);
        if (mine) {
          const cards = el('div', '', 'baba-draw');
          for (let index = 0; index < board.counts[board.target]; index++) {
            const back = button('', () => submit(index), false, !picking);
            back.className = 'baba-back';
            back.setAttribute('aria-label', `${index + 1}枚目のカードを引く`);
            back.append(el('span', '☾'), el('small', String(index + 1)));
            cards.append(back);
          }
          table.append(cards);
          if (waitingVersion === board.version) table.append(el('p', 'カードを引いています…（部屋主の接続が必要です）', 'muted'));
        }
        if (board.last) {
          const message = board.last.actor === uid && hand.drawn >= 0
            ? '引いたカード：' + cardLabel(hand.drawn) + cardSuit(hand.drawn) + (board.last.pair ? '　ペア成立！' : '')
            : name(board.last.actor) + 'さんがカードを引きました' + (board.last.pair ? ' · ペア成立！' : '');
          table.append(el('p', message, 'baba-last'));
        }
      }
      root.append(table);
      const mine = el('section', '', 'baba-hand');
      mine.append(el('h3', `あなたの手札 · ${board.counts[uid]}枚`));
      const cards = el('div', '', 'baba-faces');
      for (const card of handCards(hand)) cards.append(face(card));
      if (!cards.childElementCount) cards.append(el('p', 'あがり！', 'baba-empty'));
      mine.append(cards);
      root.append(mine);
      if (seen !== board.version) {
        if (seen >= 0) playEffect(board.finished ? 'result' : board.last?.pair ? 'lock' : 'flip');
        seen = board.version;
        changed(board.finished);
      }
    }
    const actions = el('div', '', 'actions baba-actions');
    if (isHost()) {
      if (board?.finished) actions.append(button('もう一度遊ぶ', () => perform(replay), true));
      actions.append(button(board?.finished || interrupted ? 'ゲームを選び直す' : 'ゲームを中止', () => {
        if (!board?.finished && !interrupted && !window.confirm('ババ抜きを中止してロビーへ戻りますか？')) return;
        perform(lobby);
      }));
    } else if (board?.finished || interrupted) actions.append(el('p', '部屋主がゲームを選ぶまでお待ちください。', 'muted'));
    root.append(actions);
    panel.replaceChildren(root);
  }
  stops.push(subscribe(path + '/board', value => {
    if (closed) return;
    board = value; render();
  }, fail));
  stops.push(subscribe(path + '/hands/' + uid, value => {
    if (closed) return;
    hand = value; render();
  }, fail));
  stops.push(subscribe(path + '/requests/' + uid, value => {
    if (closed) return;
    waitingVersion = value?.version ?? -1;
    render();
  }, fail));
  if (isHost()) stops.push(subscribe(path, value => {
    if (closed) return;
    hostState = value; process();
  }, fail));
  render();
  return { refresh() { render(); process(); }, atResults: () => Boolean(board?.finished), points: () => babaPoints(board),
    close() { closed = true; stops.forEach(stop => stop()); } };
}
