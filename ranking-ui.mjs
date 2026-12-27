import {
  categories, limits, makeCustomCard, outcomeLabels, packRanking, promptKey, rankingCard,
  rankingPoints, rankingStandings, roundRanking, turnAuthor, turnCount, unpackRanking
} from './ranking-game.mjs?v=ranking';

const el = (tag, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });

function control(text, action, { disabled = false, primary = false, key } = {}) {
  const button = el('button', text, primary ? 'primary' : '');
  button.type = 'button';
  button.disabled = disabled;
  if (key) button.dataset.focus = key;
  button.addEventListener('click', action);
  return button;
}

function field(label, maxLength) {
  const input = document.createElement('input');
  input.required = true;
  input.maxLength = maxLength;
  input.autocomplete = 'off';
  const wrapper = el('label', label);
  wrapper.append(input);
  return [wrapper, input];
}

export function defaultRankingSettings() {
  return { times: 1, categories: [...categories], custom: [] };
}

export function rankingSettingsPanel(settings, start, back) {
  const panel = el('section', '', 'panel ranking-setup');
  panel.append(el('h2', '以心伝心ランキング'));
  const turns = el('label', '一人あたりの出題回数');
  const select = el('select');
  for (const value of [1, 2, 3]) {
    const option = new Option(`${value}回`, value, false, value === settings.times);
    select.append(option);
  }
  select.addEventListener('change', () => { settings.times = Number(select.value); });
  turns.append(select);
  const group = el('fieldset', '', 'ranking-categories');
  group.append(el('legend', 'お題のカテゴリー'));
  const checks = categories.map(category => {
    const label = el('label', '', 'ranking-check');
    const input = el('input');
    input.type = 'checkbox';
    input.value = category;
    input.checked = settings.categories.includes(category);
    input.addEventListener('change', () => {
      settings.categories = checks.filter(box => box.checked).map(box => box.value);
    });
    label.append(input, document.createTextNode(category));
    group.append(label);
    return input;
  });
  const details = el('details', '', 'ranking-custom');
  const summary = el('summary');
  const list = el('ul');
  function updateCustomList() {
    summary.textContent = `オリジナルお題（${settings.custom.length}枚）`;
    list.replaceChildren(...settings.custom.map((card, index) => {
      const item = el('li');
      item.append(el('span', card.title), control('削除', () => {
        settings.custom.splice(index, 1);
        updateCustomList();
        summary.focus();
      }));
      return item;
    }));
    add.disabled = settings.custom.length >= limits.custom;
  }
  const form = el('form');
  const [title, titleInput] = field('お題', limits.title);
  const options = Array.from({ length: 7 }, (_, index) => field(`選択肢 ${index + 1}`, limits.option));
  const fields = el('div', '', 'ranking-custom-options');
  fields.append(...options.map(([wrapper]) => wrapper));
  const add = el('button', 'お題を追加');
  const error = el('p', '', 'ranking-error');
  error.setAttribute('role', 'status');
  form.append(title, fields, add, error);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (settings.custom.length >= limits.custom) return;
    try {
      const card = makeCustomCard(titleInput.value, options.map(([, input]) => input.value));
      if (settings.custom.some(existing => promptKey(existing.title) === promptKey(card.title))) {
        throw new Error('同じ名前のお題を登録済みです。');
      }
      settings.custom.push(card);
      form.reset();
      error.textContent = 'お題を追加しました。';
      updateCustomList();
    } catch (err) {
      error.textContent = err.message;
    }
  });
  updateCustomList();
  details.append(summary, list, form);
  const actions = el('div', '', 'actions ranking-actions');
  const play = control('対戦を始める', start, { primary: true });
  actions.append(play, control('ゲーム選択へ戻る', back));
  const rules = el('details', '', 'ranking-rules');
  const scores = el('ul');
  for (const points of [6, 4, 2, 1]) scores.append(el('li', `${outcomeLabels[points]} · ${points}点`));
  rules.append(el('summary', '得点ルール'), scores, el('p', '一番高い条件だけを得点にします。出題者は0点です。'));
  panel.append(turns, group, details, rules, actions);
  return { panel, refresh(disabled) { play.disabled = disabled; } };
}

function feedbackSettings() {
  const saved = key => {
    try { return localStorage.getItem('ranking-' + key) !== 'off'; } catch { return true; }
  };
  const values = { audio: saved('audio'), vibration: saved('vibration') };
  let context;
  function unlock() {
    if (!values.audio) return;
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    try {
      context ??= new Audio();
      void context.resume().catch(() => {});
    } catch {
      // Feedback should never interrupt play.
    }
  }
  function pulse(kind) {
    if (values.vibration) navigator.vibrate?.(kind === 'perfect' ? [40, 55, 65] : 22);
    if (!values.audio || context?.state !== 'running') return;
    const duration = kind === 'perfect' ? 0.24 : 0.09;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const wave = buffer.getChannelData(0);
    for (let index = 0; index < wave.length; index++) {
      const t = index / context.sampleRate;
      const envelope = Math.exp(-t * (kind === 'perfect' ? 21 : 58));
      wave[index] = (Math.random() * 2 - 1) * envelope * 0.13;
    }
    const sound = context.createBufferSource();
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = kind === 'perfect' ? 1750 : 700;
    sound.buffer = buffer;
    sound.connect(filter).connect(context.destination);
    sound.start();
  }
  const settings = el('details', '', 'ranking-feedback');
  settings.append(el('summary', '演出設定'));
  for (const [key, label] of [['audio', '効果音'], ['vibration', '振動']]) {
    const row = el('label', '', 'ranking-check');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = values[key];
    input.addEventListener('change', () => {
      values[key] = input.checked;
      try { localStorage.setItem('ranking-' + key, input.checked ? 'on' : 'off'); } catch {}
      if (key === 'audio' && input.checked) unlock();
    });
    row.append(input, document.createTextNode(label));
    settings.append(row);
  }
  return { settings, unlock, pulse, close() { if (context) void context.close().catch(() => {}); } };
}

const rankKeys = ['a', 'b', 'c'];

export function mountRanking({ panel, names, uid, path, subscribe, read, update, transact, isHost, online, missing, lobby, replay, leave }) {
  const feedback = feedbackSettings();
  const content = el('div', '', 'ranking-content');
  panel.replaceChildren(content, feedback.settings);
  panel.addEventListener('pointerdown', feedback.unlock);
  panel.addEventListener('keydown', feedback.unlock);
  let setup, current, board, ready = {}, guesses, answer = {};
  let draft = [null, null, null], selected, rendered, roundError, indexSequence = 0;
  let pending = false, closed = false, history, error, animated = '', outcomePlayed = '';
  let stopRound = [];
  const tier = (index, text, className = '') => {
    const node = el('div', '', `ranking-tier tier-${index + 1} ${className}`);
    node.append(el('span', `${index + 1}位`, 'ranking-medal'), el('span', text));
    return node;
  };
  const statePath = index => `${path}/rounds/${index}`;
  const locked = () => ready[uid] === true;
  const interrupted = () => missing() && (!setup || current !== turnCount(setup));
  const unavailable = () => pending || !online();
  const name = id => names[id] ?? 'プレイヤー';
  const progress = message => {
    const p = el('p', message, 'ranking-progress');
    p.setAttribute('role', 'status');
    return p;
  };

  function failed() {
    if (closed) return;
    error = 'データを読み込めませんでした。通信とFirebaseのルールを確認してください。';
    render();
  }

  async function perform(action) {
    if (unavailable()) return;
    pending = true;
    roundError = undefined;
    feedback.unlock();
    render();
    try {
      await action();
    } catch (failure) {
      roundError = failure instanceof Error && !failure.code ? failure.message :
        '反映できませんでした。最新の画面を確認して、もう一度お試しください。';
    } finally {
      pending = false;
      render();
    }
  }

  function watchTurn(index) {
    stopRound.forEach(stop => stop());
    stopRound = [];
    const sequence = ++indexSequence;
    const moved = current !== undefined && current !== index;
    current = index;
    if (moved) requestAnimationFrame(() => {
      if (!closed && sequence === indexSequence) panel.scrollIntoView({ block: 'start' });
    });
    board = guesses = history = undefined;
    ready = {};
    answer = {};
    selected = undefined;
    animated = outcomePlayed = '';
    draft = [null, null, null];
    error = roundError = undefined;
    if (index === turnCount(setup)) {
      void Promise.all(Array.from({ length: index }, async (_, n) => {
        const base = statePath(n);
        const [completed, predictions, ...solution] = await Promise.all([
          read(base + '/board'), read(base + '/guesses'), ...rankKeys.map(rank => read(`${base}/answer/${rank}`))
        ]);
        if (!completed || !predictions || solution.some(value => !Number.isInteger(value))) throw new Error();
        return roundRanking(setup, completed, predictions, solution);
      })).then(rounds => {
        if (!closed && sequence === indexSequence) {
          history = rounds;
          error = undefined;
          render();
        }
      }).catch(() => {
        if (sequence === indexSequence) failed();
      });
      render();
      return;
    }
    const base = statePath(index);
    const watch = (suffix, change) => stopRound.push(subscribe(`${base}/${suffix}`, value => {
      if (sequence !== indexSequence || closed) return;
      change(value);
      render();
    }, () => {
      if (sequence === indexSequence) failed();
    }));
    let requestedStep = 0;
    watch('ready', value => { ready = value ?? {}; });
    watch('board', value => {
      if (!value) return;
      if (board?.draw !== value.draw) {
        draft = [null, null, null];
        selected = undefined;
      }
      const opened = board?.step === 0 && value.step === 1;
      board = value;
      if (opened) requestAnimationFrame(() => {
        if (!closed && sequence === indexSequence) panel.scrollIntoView({ block: 'start' });
      });
      if (value.step > 0 && requestedStep === 0) watch('guesses', data => { guesses = data; });
      for (let step = Math.max(requestedStep + 1, 2); step <= value.step; step++) {
        const rank = 4 - step;
        watch(`answer/${rankKeys[rank]}`, choice => { answer[rank] = choice; });
      }
      requestedStep = value.step;
    });
    render();
  }

  function action(text, task, disabled = false, primary = true, key = text) {
    return control(text, () => perform(task), { primary, disabled: unavailable() || disabled, key });
  }

  function editChoice(choice) {
    const index = draft.indexOf(choice);
    if (index !== -1) {
      draft[index] = null;
      selected = index;
    } else {
      const slot = selected ?? draft.indexOf(null);
      if (slot === -1) return;
      draft[slot] = choice;
      selected = undefined;
    }
    feedback.pulse('tap');
    render();
  }

  function editRank(index) {
    if (selected === index) {
      if (draft[index] !== null) draft[index] = null;
      selected = undefined;
    } else if (selected !== undefined && draft[selected] !== null) {
      [draft[selected], draft[index]] = [draft[index], draft[selected]];
      selected = undefined;
    } else {
      selected = index;
    }
    render();
  }

  async function saveAnswer() {
    const base = statePath(current);
    const ballot = packRanking(draft, board.draw);
    const to = board.author === uid ? '/answer' : '/guesses/' + uid;
    await update({ [base + to]: ballot, [`${base}/ready/${uid}`]: true });
  }

  function changeBoard(changes) {
    const expected = board;
    return transact(statePath(current) + '/board', value => {
      if (value?.step !== expected.step || value?.draw !== expected.draw) return undefined;
      return { ...value, ...changes };
    });
  }

  function nextTurn() {
    const next = current + 1;
    const changes = { [path + '/current']: next };
    if (next < turnCount(setup)) {
      changes[statePath(next) + '/board'] = { author: turnAuthor(setup, next), step: 0, draw: board.draw + 1 };
    }
    return update(changes);
  }

  function answerForm(card) {
    const box = el('div', '', 'ranking-answer');
    if (locked()) {
      box.append(progress('回答を確定しました'));
    } else {
      const ranks = el('div', '', 'ranking-picked');
      const choices = el('div', '', 'ranking-options');
      for (const [index, value] of draft.entries()) {
        const button = control('', () => editRank(index), { disabled: unavailable(), key: 'rank' + index });
        button.append(tier(index, value === null ? '選ぶ' : card.options[value]));
        button.setAttribute('aria-pressed', String(selected === index));
        ranks.append(button);
      }
      for (const [choice, option] of Object.entries(card.options)) {
        const value = Number(choice);
        const index = draft.indexOf(value);
        const button = control(option, () => editChoice(value), {
          disabled: unavailable() || (index === -1 && selected === undefined && !draft.includes(null)), key: 'choice' + choice
        });
        if (index !== -1) {
          button.classList.add('is-picked');
          button.append(el('span', `${index + 1}位`));
        }
        button.setAttribute('aria-pressed', String(index !== -1));
        choices.append(button);
      }
      const help = '順位枠を2つ順にタップして交換。選んだ選択肢をもう一度タップすると取り消せます。';
      box.append(ranks, choices, el('p', help, 'ranking-help'),
        action('回答を確定', saveAnswer, draft.includes(null), true, 'submit'));
    }
    const list = el('ul', '', 'ranking-readiness');
    for (const id of setup.order) {
      const done = ready[id] === true;
      const item = el('li');
      item.append(el('span', name(id)), el('span', done ? '確定済み' : '考え中', done ? 'is-ready' : ''));
      list.append(item);
    }
    const count = setup.order.filter(id => ready[id] === true).length;
    const status = progress(`${count} / ${setup.size} 人が回答`);
    box.append(status, list);
    if (isHost()) {
      const controls = el('div', '', 'actions ranking-actions');
      if (count === 0 && setup.deck.length - board.draw > turnCount(setup) - current) {
        controls.append(action('お題を引き直す', () => changeBoard({ draw: board.draw + 1 }), false, false));
      }
      controls.append(action('みんなの予想を公開', () => changeBoard({ step: 1 }), count !== setup.size));
      box.append(controls);
    }
    return box;
  }

  function reveal(card) {
    const box = el('div', '', 'ranking-reveal');
    const solution = rankKeys.map((_, index) => answer[index]);
    const visible = solution.filter(Number.isInteger);
    const row = el('div', '', 'ranking-flips');
    const effectKey = `${current}/${board.step}/${visible.length}`;
    const nextFlip = board.step >= 2 && visible.length === board.step - 1 && animated !== effectKey;
    if (nextFlip) {
      if (animated || board.step === 2) feedback.pulse('flip');
      animated = effectKey;
    }
    for (const index of [2, 1, 0]) {
      const revealed = Number.isInteger(solution[index]);
      const tile = tier(index, revealed ? card.options[solution[index]] : '？', revealed ? 'is-open' : 'is-closed');
      if (nextFlip && index === 4 - board.step) tile.classList.add('is-turning');
      row.append(tile);
    }
    box.append(el('h3', '正解'), row);
    const comparisons = el('div', '', 'ranking-comparisons');
    let perfect = false;
    for (const id of setup.order.filter(player => player !== board.author)) {
      const ballot = guesses?.[id];
      if (!ballot) continue;
      const prediction = unpackRanking(ballot);
      const score = visible.length === 3 ? rankingPoints(prediction, solution) : undefined;
      const exact = score === 6;
      perfect ||= exact;
      const item = el('article', '', exact ? 'ranking-prediction is-perfect' : 'ranking-prediction');
      if (exact && outcomePlayed !== effectKey) item.classList.add('is-celebrating');
      const heading = el('div', '', 'ranking-prediction-head');
      heading.append(el('h4', name(id)));
      if (score !== undefined) heading.append(el('span', `${outcomeLabels[score]} · ${score}点`, 'ranking-outcome'));
      const ranks = el('div', '', 'ranking-picked');
      for (const [index, choice] of prediction.entries()) {
        const match = solution[index] === choice ? ' 順位も的中' : visible.includes(choice) ? ' 選択肢が的中' : '';
        const tile = tier(index, card.options[choice], match ? 'is-hit' : '');
        if (match) tile.append(el('span', match, 'ranking-sr'));
        ranks.append(tile);
      }
      item.append(heading, ranks);
      comparisons.append(item);
    }
    if (perfect && outcomePlayed !== effectKey) {
      outcomePlayed = effectKey;
      feedback.pulse('perfect');
    }
    if (isHost()) {
      const controls = el('div', '', 'actions ranking-actions');
      const stillLoading = !guesses || visible.length !== board.step - 1;
      if (board.step < 4) {
        controls.append(action(`${4 - board.step}位をめくる`, () => changeBoard({ step: board.step + 1 }), stillLoading, true, 'reveal'));
      } else {
        controls.append(action(current + 1 === turnCount(setup) ? '最終結果へ' : '次のラウンドへ', nextTurn, stillLoading, true, 'reveal'));
      }
      box.append(controls);
    }
    box.append(el('h3', 'みんなの予想'));
    if (!guesses) box.append(progress('予想を読み込み中'));
    box.append(comparisons);
    return box;
  }

  function finalView() {
    const box = el('div', '', 'ranking-final');
    box.append(el('h3', '最終結果'));
    if (!history) {
      box.append(progress(error || '得点を集計中'));
      if (error && online()) box.append(control('集計を再試行', () => watchTurn(current)));
      return box;
    }
    const standings = rankingStandings(setup.order, history);
    const podium = el('ol', '', 'ranking-podium');
    for (const result of standings) {
      const item = el('li', '', `ranking-standing place-${result.place}`);
      const points = el('strong', `${result.total}点`);
      item.append(el('span', `${result.place}位`, 'ranking-place'), el('b', name(result.id)), points,
        el('small', `3連単 ${result.exact}回 · 3連複 ${result.unordered}回`));
      podium.append(item);
    }
    const details = el('details', '', 'ranking-history');
    const list = el('ol');
    for (const [index, round] of history.entries()) {
      const item = el('li');
      const scores = setup.order.map(id => `${name(id)} ${id === round.author ? '（出題）' : (round.scores[id] ?? 0) + '点'}`);
      item.append(el('h4', `${index + 1}. ${round.card.title}`), el('p', scores.join(' / ')));
      list.append(item);
    }
    details.append(el('summary', 'ラウンド別の得点'), list);
    box.append(podium, details);
    if (isHost()) {
      const controls = el('div', '', 'actions ranking-actions');
      controls.append(action('もう一度遊ぶ', () => replay({
        times: setup.times, categories: Object.values(setup.categories ?? {}), custom: Object.values(setup.custom ?? {})
      })), action('ゲーム選択へ戻る', lobby, false, false));
      box.append(controls);
    } else {
      box.append(progress('部屋主が次のゲームを選びます'), action('退出してゲーム選択へ', leave, false, false));
    }
    return box;
  }

  function render() {
    if (closed) return;
    const key = JSON.stringify([current, board, ready, guesses, answer, draft, selected, pending, history, error, roundError, online(), missing()]);
    if (key === rendered) return;
    const previous = document.activeElement;
    const focus = content.contains(previous) ? previous.dataset.focus : undefined;
    const historyOpen = content.querySelector('.ranking-history')?.open;
    rendered = key;
    const header = el('header', '', 'ranking-header');
    header.append(el('h2', '以心伝心ランキング'));
    if (setup && current != null && current < turnCount(setup)) header.append(el('b', `${current + 1} / ${turnCount(setup)}`, 'ranking-counter'));
    content.replaceChildren(header);
    if (!online()) content.append(progress('再接続中です。'));
    if (interrupted()) {
      content.append(progress('プレイヤーが退出したため、試合を中断しました。'));
      if (isHost()) content.append(action('ゲーム選択へ戻る', lobby));
    } else if (setup && current === turnCount(setup)) {
      content.append(finalView());
      const details = content.querySelector('.ranking-history');
      if (details) details.open = Boolean(historyOpen);
    } else if (setup && board) {
      const card = rankingCard(setup, board.draw);
      if (card) {
        const prompt = el('div', '', 'ranking-card');
        prompt.append(el('p', card.category, 'ranking-category'), el('h3', card.title));
        prompt.append(el('p', board.author === uid ? 'あなたが出題者です' : `${name(board.author)}さんの1〜3位を予想`, 'ranking-author'));
        content.append(prompt, board.step === 0 ? answerForm(card) : reveal(card));
      } else {
        content.append(progress('お題を表示できません。部屋を開き直してください。'));
      }
    } else {
      content.append(progress(error || '試合を読み込み中'));
    }
    if (roundError) content.append(progress(roundError));
    if (isHost() && !missing() && (!setup || current !== turnCount(setup))) {
      const cancel = el('details', '', 'ranking-cancel');
      cancel.append(el('summary', '試合を中断'), action('中断してゲーム選択へ', lobby, false, false));
      content.append(cancel);
    }
    if (focus) [...content.querySelectorAll('[data-focus]')].find(node => node.dataset.focus === focus)?.focus({ preventScroll: true });
  }

  let initialIndex;
  const stop = [
    subscribe(path + '/setup', value => {
      setup = value;
      if (setup && initialIndex != null && initialIndex !== current) watchTurn(initialIndex);
    }, failed),
    subscribe(path + '/current', value => {
      initialIndex = value;
      if (setup && value != null && value !== current) watchTurn(value);
    }, failed)
  ];
  render();
  return {
    refresh: render,
    finished: () => Boolean(history),
    points: () => history ? Object.fromEntries(rankingStandings(setup.order, history).map(player => [player.id, player.total])) : {},
    close() {
      closed = true;
      [...stop, ...stopRound].forEach(unsubscribe => unsubscribe());
      panel.removeEventListener('pointerdown', feedback.unlock);
      panel.removeEventListener('keydown', feedback.unlock);
      feedback.close();
      panel.replaceChildren();
    }
  };
}
