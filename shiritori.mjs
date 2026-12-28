import { playEffect } from './effects.mjs?v=clubhouse';
import { gameArt } from './presentation.mjs?v=clubhouse';
const starterLetters = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわ'];
const smallKana = Object.fromEntries([... 'ぁぃぅぇぉゃゅょっゎゕゖ'].map((character, index) => [character, 'あいうえおやゆよつわかけ'[index]]));
const voicedKana = /[がぎぐげござじずぜぞだぢづでどばびぶべぼゔ]/u;
const smallRuleKana = /[ゃゅょっ]/u;
export const wordCards = {
  only3: { label: '3文字のみ', accepts: word => word.length === 3 },
  min4: { label: '4文字以上', accepts: word => word.length >= 4 },
  min5: { label: '5文字以上', accepts: word => word.length >= 5 },
  max4: { label: '4文字まで', accepts: word => word.length <= 4 },
  clear: { label: '濁点禁止', accepts: word => !voicedKana.test(word), possible: letter => !voicedKana.test(letter) },
  noSmall: { label: 'ゃ・ゅ・ょ・っ禁止', accepts: word => !smallRuleKana.test(word), possible: letter => !smallRuleKana.test(letter) }
};

export const wordPath = (room, round) => `partyWords/${room}/${round.id}`;
export const secretPath = (room, round) => `partyWordSecrets/${room}/${round.id}`;
const choose = values => values[crypto.getRandomValues(new Uint32Array(1))[0] % values.length];
const cleaned = input => input.trim().normalize('NFC');

export function newWordGame(players) {
  const remaining = [...players];
  const seats = {};
  for (let slot = 0; remaining.length; slot++) {
    const chosen = choose(remaining);
    seats[slot] = chosen;
    remaining.splice(remaining.indexOf(chosen), 1);
  }
  return { stage: 'setup', turn: 0, seats };
}

export function endingKana(word) {
  const index = word.replace(/ー+$/u, '').length - 1;
  const kana = word[index];
  return { index, letter: smallKana[kana] ?? kana };
}

export function nextWordSeat(state, picker = choose) {
  const slots = Object.keys(state.seats);
  if (slots.length < 4) return slots[(slots.indexOf(state.actor) + 1) % slots.length];
  const candidates = slots.filter(slot => slot !== state.actor && slot !== state.previous);
  const waiting = slot => state.turn - (state.lastSeen?.[slot] ?? -1);
  const longest = Math.max(...candidates.map(waiting));
  return picker(longest >= 5 ? candidates.filter(slot => waiting(slot) === longest) : candidates);
}

export function checkWord(input, state) {
  const word = cleaned(input);
  if (!/^[ぁ-ゖ][ぁ-ゖー]*$/u.test(word)) return 'ひらがなで入力してください。伸ばし棒「ー」も使えます。';
  if (word.length < 3) return 'ひらがな3文字以上で入力してください。';
  if (word.length > 40) return '40文字以内で入力してください。';
  if (!word.startsWith(state.letter)) return `「${state.letter}」から始まる言葉を入力してください。`;
  if (Object.hasOwn(state.used ?? {}, word)) return 'その言葉はもう使われています。';
  const card = wordCards[state.card];
  if (card && !card.accepts(word)) {
    const detail = state.card === 'clear' ? `「${word.match(voicedKana)[0]}」に濁点があります。`
      : state.card === 'noSmall' ? `「${word.match(smallRuleKana)[0]}」が含まれています。`
        : `入力は${word.length}文字です。`;
    return `「${card.label}」を満たしていません。${detail}`;
  }
  return '';
}

export function wordPoints(state) {
  if (state?.stage !== 'result') return {};
  const hits = state.hits ?? {};
  const self = Object.hasOwn(hits, state.actor);
  return Object.fromEntries(Object.entries(state.seats).map(([slot, uid]) =>
    [uid, slot === state.actor ? 0 : self || Object.hasOwn(hits, slot) ? 2 : 1]));
}

const el = (tag, text = '', classes = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = classes;
  return node;
};
function control(text, action, classes) {
  const node = el('button', text, classes);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

const instructions = {
  normal: [
    'ひらがな2文字のNGワードを決めよう。決めた2文字は自分だけに見えます。自分で踏んでも負けです。',
    '席が光ったら自分の番。30秒以内に、前の言葉につながるひらがな3文字以上の言葉を送ります。同じ言葉は使えません。',
    '誰かのNGが連続して入った、「ん」「を」で終わった、または時間切れで試合終了。負けた人は0点、踏ませた人は2点、ほかの人は1点。自分のNGならほかの全員が2点です。'
  ],
  special: [
    'ひらがな2文字のNGワードを決めよう。決めた2文字は自分だけに見えます。自分で踏んでも負けです。',
    '席が光ると、その手番だけの制限カードがめくれます。カードが見えたら30秒。ひらがな3文字以上で前の言葉につなぎ、カードの条件を守ります。同じ言葉は使えません。送れない理由は入力欄に出ます。',
    'NGを踏んだ、「ん」「を」で終わった、または時間切れで試合終了。負けた人は0点、踏ませた人は2点、ほかの人は1点。自分のNGならほかの全員が2点です。'
  ]
};
export const wordModes = { normal: 'ノーマル', special: 'スペシャル' };

export function decorateWord(node, word, letterIndex, hits = []) {
  node.replaceChildren(...[...word].map((character, index) => {
    const marked = hits.some(match => {
      const start = Math.max(0, index - match.length + 1);
      return word.slice(start, index + match.length).includes(match);
    });
    return el(marked ? 'mark' : 'span', character, index === letterIndex && !marked ? 'word-tail' : '');
  }));
}

export function createWordRound({ panel, round, uid, paths, subscribe, read, write, update, transact, now, host, goLobby, replay, changed, denied }) {
  const game = paths.game;
  const secrets = paths.secrets;
  let data = null, ownNg = '', ownLoad = false, closed = false, sending = false, deciding = false;
  let roundTimer, clock, retryAfter = 0;
  let input, send, errorText, timerText, actionKey, draft = '';
  const name = slot => round.roster[data?.state?.seats?.[slot]];
  const me = () => Object.keys(data?.state?.seats ?? {}).find(slot => data.state.seats[slot] === uid);
  const ownTurn = state => state.stage === 'play' && state.seats[state.actor] === uid;
  const answerFor = state => data?.answers?.[state.turn];
  const special = round.wordMode === 'special';

  function timedFields(letter) {
    const startsAt = Math.floor(now() + 720);
    const allowed = Object.keys(wordCards).filter(key => wordCards[key].possible?.(letter) !== false);
    const fields = { letter, startsAt, deadline: startsAt + 30000 };
    if (special) fields.card = choose(allowed);
    return fields;
  }

  function saveState(expected, next) {
    return transact(`${game}/state`, current => current?.stage === expected.stage && current.turn === expected.turn ? next : undefined);
  }

  async function matchingWords(state, word) {
    const matches = await Promise.all(Object.keys(state.seats).map(async slot => {
      try {
        const secret = await read(`${secrets}/${slot}`);
        return secret && word.includes(secret.word) ? [slot, secret.word] : null;
      } catch (error) {
        if (!denied(error)) throw error;
        return null;
      }
    }));
    return Object.fromEntries(matches.filter(Boolean));
  }

  async function resolve(state, word) {
    if (state.stage === 'setup') {
      const letter = choose(starterLetters);
      await saveState(state, { ...state, stage: 'play', actor: '0', ...timedFields(letter) });
      return;
    }
    if (!word) {
      const result = { ...state, stage: 'result', reason: 'timeout' };
      delete result.word;
      await saveState(state, result);
      return;
    }

    const { letter } = endingKana(word);
    const terminal = letter === 'ん' || letter === 'を';
    if (!terminal) {
      const advance = {
        ...state, ...timedFields(letter), word, turn: state.turn + 1,
        actor: nextWordSeat(state), previous: state.actor,
        lastSeen: { ...state.lastSeen, [state.actor]: state.turn },
        used: { ...state.used, [word]: true }
      };
      try {
        await saveState(state, advance);
        return;
      } catch (error) {
        if (!denied(error)) throw error;
      }
    }
    const hits = await matchingWords(state, word);
    if (!terminal && !Object.keys(hits).length) {
      throw new Error('回答を確認しています。');
    }
    await saveState(state, {
      ...state, stage: 'result', word, reason: Object.keys(hits).length ? 'ng' : 'ending', hits
    });
  }

  function schedule() {
    clearTimeout(roundTimer);
    const state = data?.state;
    if (closed || !state || !host() || deciding || state.stage === 'result') return;
    const word = answerFor(state);
    const ready = Object.keys(state.seats).every(slot => data.ready?.[slot]);
    if (state.stage === 'setup' && !ready) return;
    const at = state.stage === 'play' && !word ? state.deadline + 65 : now();
    roundTimer = setTimeout(async () => {
      if (closed || data?.state !== state) return;
      deciding = true;
      try {
        await resolve(state, word);
        retryAfter = 0;
      } catch {
        retryAfter = now() + 650;
      } finally {
        deciding = false;
        schedule();
      }
    }, Math.max(0, Math.max(at, retryAfter) - now()));
  }

  function showError(message) {
    errorText.textContent = message;
    input.setAttribute('aria-invalid', String(Boolean(message)));
  }

  function makeForm(ng) {
    const form = el('form', '', 'word-form');
    const label = el('label', ng ? '自分のNGワード' : 'しりとりの回答');
    input = el('input');
    input.id = ng ? 'word-ng' : 'word-answer';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = ng ? 2 : 40;
    input.setAttribute('aria-describedby', 'word-error');
    label.htmlFor = input.id;
    input.value = draft;
    input.addEventListener('input', () => { draft = input.value; if (errorText.textContent) showError(''); });
    send = el('button', ng ? 'NGワードを決定' : '回答を送信', 'primary');
    errorText = el('p', '', 'word-error');
    errorText.id = 'word-error';
    errorText.setAttribute('role', 'alert');
    form.append(label, input, send, errorText);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const state = data?.state;
      if (closed || !state || sending || send.disabled) return;
      const word = cleaned(input.value);
      const message = ng ? (/^[ぁ-ゖ]{2}$/u.test(word) ? '' : 'ひらがな2文字を入力してください。') : checkWord(word, state);
      if (message) {
        showError(message);
        input.focus();
        return;
      }
      sending = true;
      tick();
      try {
        if (ng) {
          const slot = me();
          await update({ [`${secrets}/${slot}`]: { uid, word }, [`${game}/ready/${slot}`]: true });
          ownNg = word;
        } else {
          await write(`${game}/answers/${state.turn}`, word);
        }
        playEffect('lock');
        draft = '';
      } catch (error) {
        if (!closed && data?.state.stage === state.stage && data?.state.turn === state.turn && input?.isConnected) {
          showError(denied(error) && !ng && now() >= state.deadline
            ? '時間切れです。結果を待ってください。' : '送信できませんでした。もう一度お試しください。');
        }
      } finally {
        sending = false;
        if (!closed) render();
      }
    });
    return form;
  }

  function tick() {
    const state = data?.state;
    if (closed || !state) return;
    if (state.stage !== 'play') {
      if (send) send.disabled = sending;
      return;
    }
    const time = now();
    if (timerText) {
      const seconds = Math.max(0, Math.min(30, Math.ceil((state.deadline - time) / 1000)));
      const label = time < state.startsAt ? 'まもなく開始' : `${seconds}秒`;
      if (timerText.textContent !== label) timerText.textContent = label;
      timerText.classList.toggle('is-low', seconds <= 5);
    }
    if (input) {
      const canType = ownTurn(state) && !answerFor(state) && time < state.deadline;
      input.disabled = !canType;
      send.disabled = !canType || sending || time < state.startsAt;
    }
  }

  function render() {
    if (closed) return;
    const state = data?.state;
    const slot = me();
    if (!state) {
      panel.replaceChildren(el('p', 'しりとりの準備中…'));
      return;
    }
    const key = `${state.stage}/${state.turn}/${Boolean(data.ready?.[slot])}/${Boolean(answerFor(state))}`;
    if (key !== actionKey) {
      draft = '';
      input = send = errorText = timerText = undefined;
      actionKey = key;
      const head = el('div', '', 'word-panel-head');
      head.append(gameArt('shiritori', true), el('h2', 'NGしりとり'), el('span', wordModes[round.wordMode], 'word-mode'));
      const body = el('div', '', 'word-content');
      panel.replaceChildren(head, body);
      if (state.stage === 'setup') {
        const rules = el('div', '', 'word-instructions');
        for (const line of instructions[round.wordMode]) rules.append(el('p', line));
        body.append(rules, el('p', '', 'word-ready muted'));
        if (host()) body.append(el('p', '入力欄が表示されない人は、招待リンクから部屋を開き直してください。', 'muted'));
        if (slot === undefined) body.append(el('p', 'この試合は観戦中です。'));
        else if (!data.ready?.[slot]) body.append(makeForm(true));
      } else if (state.stage === 'play') {
        const header = el('div', '', 'word-turn-status');
        header.append(el('strong', state.letter, 'word-next-letter'));
        timerText = el('span', '30秒', 'word-clock');
        header.append(timerText);
        if (special) header.append(el('span', wordCards[state.card].label, 'word-restriction'));
        body.append(header);
        if (state.word) body.append(el('p', `前の言葉「${state.word}」`, 'muted'));
        if (ownTurn(state) && !answerFor(state)) body.append(makeForm(false));
        else if (ownTurn(state)) body.append(el('p', '回答を確認中…', 'muted'));
        else body.append(el('p', 'ほかの人の手番です。', 'muted'));
        if (ownTurn(state) && input) requestAnimationFrame(() => input?.focus({ preventScroll: true }));
      } else {
        const self = Object.hasOwn(state.hits ?? {}, state.actor);
        const reason = state.reason === 'timeout' ? '時間切れ！'
          : state.reason === 'ending' ? '「ん」か「を」で終わった！'
            : self ? '自分のNGを踏んだ！' : 'NGワードを踏んだ！';
        playEffect(state.seats[state.actor] === uid ? 'end' : 'result');
        const resultName = el('h3', reason, 'word-result-title');
        body.append(resultName, el('p', `${name(state.actor)}さんの負け`));
        if (state.word) {
          const word = el('p', '', 'word-result-answer');
          decorateWord(word, state.word, -1, Object.values(state.hits ?? {}));
          body.append(word);
        }
        if (state.hits) {
          const traps = el('ul', '', 'results');
          for (const [owner, trap] of Object.entries(state.hits)) traps.append(el('li', `${name(owner)}さんのNG「${trap}」`));
          body.append(traps);
        }
        const points = wordPoints(state);
        const list = el('ul', '', 'word-result-points');
        for (const [seat, id] of Object.entries(state.seats)) list.append(el('li', `${name(seat)}　+${points[id]}点`, points[id] === 2 ? 'word-double' : ''));
        body.append(list);
      }
      const actions = el('div', '', 'actions');
      if (host()) {
        if (state.stage === 'result') actions.append(control('もう一度遊ぶ', () => replay(round.wordMode), 'primary'));
        actions.append(control(state.stage === 'result' ? 'ゲームを選び直す' : '試合を中止', goLobby));
      }
      if (actions.children.length) panel.append(actions);
      head.append(el('span', '', 'word-own muted'));
    }
    const ready = panel.querySelector('.word-ready');
    if (ready) {
      const slots = Object.keys(state.seats);
      const waiting = slots.filter(seat => !data.ready?.[seat]);
      const names = waiting.map(name).filter(Boolean).join('、');
      ready.textContent = `設定済み ${slots.length - waiting.length} / ${slots.length} 人${names ? `（入力待ち：${names}）` : ''}`;
    }
    const own = panel.querySelector('.word-own');
    if (own) own.textContent = ownNg ? `自分のNG「${ownNg}」` : '';
    tick();
  }

  const unsubscribe = subscribe(game, snapshot => {
    data = snapshot.val();
    render();
    if (!ownLoad && data?.ready?.[me()]) {
      ownLoad = true;
      read(`${secrets}/${me()}`).then(value => {
        if (!closed && value) {
          ownNg = value.word;
          render();
        }
      }).catch(() => { ownLoad = false; });
    }
    changed();
    schedule();
  });
  clock = setInterval(tick, 170);
  return {
    points: () => wordPoints(data?.state),
    view() {
      const state = data?.state;
      if (!state || state.stage === 'setup') return null;
      return {
        ...state, player: state.seats[state.actor], word: state.word ?? state.letter,
        letterIndex: state.word ? endingKana(state.word).index : 0,
        cardLabel: special ? wordCards[state.card].label : '',
        points: wordPoints(state), names: round.roster
      };
    },
    close() {
      closed = true;
      unsubscribe();
      clearTimeout(roundTimer);
      clearInterval(clock);
      panel.replaceChildren();
    }
  };
}
