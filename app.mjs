import { playEffect, setupEffects } from './effects.mjs?v=clubhouse';
import { avatarImage, gameArt, gameOrder, openRules, playerRange } from './presentation.mjs?v=baba1';
import config from './firebase-config.mjs';
import { newBaba } from './baba-game.mjs?v=baba1';
import { mountBaba } from './baba-ui.mjs?v=baba1';
import { newRanking } from './ranking-game.mjs?v=ranking';
import { defaultRankingSettings, mountRanking, rankingSettingsPanel } from './ranking-ui.mjs?v=clubhouse';
import { games, hands, meterSeriesScores, preparedHint, preparedHintCount, roundPoints, scoreRound } from './games.mjs?v=baba1';
import { avatarProfile, cast, createTable } from './table.mjs?v=clubhouse';
import { createWordRound, newWordGame, secretPath, wordModes, wordPath } from './shiritori.mjs?v=clubhouse';

const $ = id => document.getElementById(id);
const pageBuild = 'baba1';
const codePattern = /^[0-9a-f]{22}$/;
const shortCodePattern = /^[0-9]{4}$/;
const codeDuration = 10 * 60 * 1000;
const stampDuration = 2500;
const stampCooldown = 1000;
const stampTypes = {
  yes: ['🙆', 'オッケー'], no: ['🙅‍♀️', 'だめ'], poop: ['💩', 'うんち'], laugh: ['😂', '爆笑'],
  wow: ['😮', 'びっくり'], clap: ['👏', '拍手'], spark: ['🎉', 'お祝い'], think: ['🤔', '考え中']
};
const inviteCode = new URL(location.href).searchParams.get('room') ?? '';
let api, db, uid, roomId, meta, members = {}, signals = {}, votes;
let unsubscribeRoom = [], unsubscribeRound = [], watchedRound, busy = false, noticeTimer;
let draft = '';
let serverOffset = 0;
let codeTimer;
let issuingCode = false;
let online = false, roundStamps = {}, stampPending, nextStampAt = 0, stampTimer, stampFeedKey;
let table, tableLoading, lastPresentation;
let wordRound;
let rankingRound, rankingSetup, babaRound, membersLoaded = false;
let rankingSettings = defaultRankingSettings();
let resumeChecked = false;
let lobbyPicks = {}, lobbyPickAccess = null, pendingLobbyPick;
let avatar = 'cat';
try {
  avatar = avatarProfile(localStorage.getItem('party-avatar'))[1];
} catch {
  // The picker still works when browser storage is unavailable.
}

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function mountWordUi() {
  // GitHub Pages can serve a cached document with a newer app module.
  let panel = $('word-panel');
  if (!panel) {
    panel = element('section', '', 'panel round');
    panel.id = 'word-panel';
    panel.setAttribute('aria-label', 'NGしりとり');
    panel.hidden = true;
    $('stamp-tools').before(panel);
  }
  const stage = $('game-table');
  for (const className of ['table-word', 'table-word-rule', 'table-word-points']) {
    if (stage.querySelector('.' + className)) continue;
    const overlay = element('div', '', className);
    overlay.hidden = true;
    stage.append(overlay);
  }
  const stylesheet = document.querySelector('link[rel="stylesheet"][href^="./style.css"]');
  const href = `./style.css?v=${pageBuild}`;
  if (stylesheet && stylesheet.getAttribute('href') !== href) stylesheet.setAttribute('href', href);
  return panel;
}

const wordPanel = mountWordUi();
const rankingPanel = $('ranking-panel') ?? element('section', '', 'panel ranking-panel');
if (!rankingPanel.isConnected) {
  rankingPanel.hidden = true;
  rankingPanel.setAttribute('aria-label', '以心伝心ランキング');
  $('game-table').after(rankingPanel);
}
if (!document.querySelector('link[href^="./ranking.css"]')) {
  const link = element('link');
  link.rel = 'stylesheet';
  link.href = './ranking.css?v=clubhouse';
  document.head.append(link);
}
const babaPanel = element('section', '', 'panel baba-panel');
babaPanel.id = 'baba-panel';
babaPanel.hidden = true;
babaPanel.setAttribute('aria-label', 'ババ抜き');
$('room-body').after(babaPanel);
const babaStyle = element('link');
babaStyle.rel = 'stylesheet';
babaStyle.href = './baba.css?v=baba1';
document.head.append(babaStyle);
setupEffects();

function button(label, action, primary = false) {
  const node = element('button', label, primary ? 'primary' : '');
  node.type = 'button';
  node.disabled = busy;
  node.addEventListener('click', () => run(action));
  return node;
}

function notify(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 6500);
}

async function run(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
  } catch (error) {
    console.error(error);
    notify(String(error.code ?? '').toLowerCase().includes('permission')
      ? '操作が許可されませんでした。部屋の状態やFirebaseのルールを確認してください。'
      : error.message || '通信に失敗しました。もう一度お試しください。');
  } finally {
    busy = false;
    render();
  }
}

function catalog(lobby = false) {
  const grid = element('div', '', lobby ? 'games lobby-games' : 'games');
  const canStart = lobby && host();
  const playerCount = canStart ? people().length : 0;
  for (const key of gameOrder) {
    const game = games[key];
    const tile = element('article', '', 'game');
    tile.dataset.game = key;
    const art = element('div', '', 'game-art');
    art.append(gameArt(key));
    const copy = element('div', '', 'game-copy');
    const rules = element('button', 'ルール', 'quiet rules-link');
    rules.type = 'button';
    rules.setAttribute('aria-label', game.title + 'のルール');
    rules.addEventListener('click', () => openRules(key));
    const info = element('div', '', 'game-info');
    info.append(element('span', playerRange(key)), rules);
    copy.append(element('h3', game.title), element('p', game.description), info);
    tile.append(art, copy);
    if (lobby) {
      const votes = element('div', '', 'lobby-pick-list');
      votes.setAttribute('aria-label', 'このゲームを希望している人');
      copy.append(votes);
    }
    if (lobby) {
      const pick = element('button', '🙋 これやりたい！', 'lobby-pick');
      pick.type = 'button';
      pick.setAttribute('aria-label', `${game.title}をやりたい`);
      pick.setAttribute('aria-pressed', 'false');
      pick.hidden = true;
      pick.addEventListener('click', () => sendLobbyPick(key));
      copy.append(pick);
    }
    if (canStart) {
      const actions = element('div', '', 'word-mode-choices');
      if (key === 'shiritori') {
        for (const [mode, label] of Object.entries(wordModes)) {
          const choice = button(label, () => startWordGame(mode));
          choice.disabled = busy || playerCount < 2 || playerCount > 4;
          actions.append(choice);
        }
      } else {
        const start = button('始める', key === 'ranking' ? chooseRanking : key === 'baba' ? () => startBaba() : () => startRound(key), true);
        start.setAttribute('aria-label', `${game.title}を始める`);
        start.disabled = busy || playerCount < 2;
        actions.append(start);
      }
      copy.append(actions);
    }
    grid.append(tile);
  }
  return grid;
}

function randomHex(length) {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), byte => byte.toString(16).padStart(2, '0')).join('');
}

const metaPath = () => `partyRooms/${roomId}`;
const memberPath = () => `partySeats/${roomId}`;
const lobbyPickPath = () => `partyPicks/${roomId}`;
const signalPath = round => `partySignals/${roomId}/${round.id}`;
const babaPath = round => `partyBaba/${roomId}/${round.id}`;
const rankingPath = round => `partyRanking/${roomId}/${round.id}`;
const ballotPath = round => `partyBallots/${roomId}/${round.id}`;
const ref = path => api.ref(db, path);
const read = async path => (await api.get(ref(path))).val();
const write = (path, value) => api.set(ref(path), value);
const host = () => meta?.host === uid;
function totals() {
  const scores = { ...meta.scores };
  if (meta.phase === 'result' && votes) {
    for (const [id, points] of Object.entries(roundPoints(scoreRound(meta.round, votes)))) {
      if (points) scores[id] = (scores[id] ?? 0) + points;
    }
  }
  for (const [id, points] of Object.entries(wordRound?.points() ?? rankingRound?.points() ?? babaRound?.points() ?? {})) {
    if (points) scores[id] = (scores[id] ?? 0) + points;
  }
  return scores;
}
const people = () => [...new Map(Object.values(members).filter(Boolean).map(player => [player.uid, player])).values()];
const denied = error => /permission.denied/i.test(String(error.code ?? error.message));
const serverNow = () => Date.now() + serverOffset;
const invitation = () => {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('room', roomId);
  url.searchParams.set('v', pageBuild);
  url.hash = '';
  return url.href;
};

async function enter(create) {
  if (!uid) throw new Error('接続の準備がまだできていません。');
  const name = $('nickname').value.trim();
  if (!name) throw new Error('ニックネームを入力してください。');
  const id = create ? randomHex(11) : await resolveInvite($('code').value);
  const member = { uid, name };
  const styled = { ...member, avatar };

  if (create) {
    const createWith = player => api.update(ref('/'), {
      [`partyRooms/${id}`]: { host: uid, phase: 'lobby' },
      [`partySeats/${id}/0`]: player
    });
    await withAvatar(createWith, styled, member);
  } else {
    const state = await read(`partyRooms/${id}`);
    if (!state) throw new Error('部屋が見つかりません。招待リンクを確認してください。');
    const seats = await read(`partySeats/${id}`) ?? {};
    const seated = Object.values(seats).some(player => player?.uid === uid);
    if (!seated) {
      if (state.phase !== 'lobby') throw new Error('プレイ中です。ロビーに戻ってから参加してください。');
      let joined = false;
      for (let seat = 0; seat < 6 && !joined; seat++) {
        if (seats[seat]) continue;
        const seatRef = ref(`partySeats/${id}/${seat}`);
        const occupy = player => api.runTransaction(seatRef,
          current => current === null ? player : undefined, { applyLocally: false });
        try {
          const result = await withAvatar(occupy, styled, member);
          joined = result.committed || result.snapshot.val()?.uid === uid;
        } catch (error) {
          if (!denied(error)) throw error;
          const occupant = await read(`partySeats/${id}/${seat}`);
          if (!occupant) throw error;
          joined = occupant.uid === uid;
        }
      }
      if (!joined) throw new Error('この部屋は満員です。');
    }
  }

  openRoom(id);
}

function openRoom(id) {
  roomId = id;
  $('room').hidden = false;
  $('home').hidden = true;
  $('room-title').textContent = '部屋を開いています';
  $('room').dataset.phase = 'loading';
  $('room-body').replaceChildren(element('p', '部屋を読み込んでいます…', 'loading'));
  if ($('room-caption')) $('room-caption').textContent = '';
  $('room-title').focus({ preventScroll: true });
  window.scrollTo(0, 0);
  $('invite-url').textContent = invitation();
  history.replaceState(null, '', invitation());
  unsubscribeRoom = [
    api.onValue(ref(metaPath()), snapshot => {
      meta = snapshot.val();
      if (!meta) {
        showHome();
        notify('部屋が閉じられました。');
        return;
      }
      if (meta.round && meta.phase === 'play' && lastPresentation !== meta.round.id) {
        lastPresentation = meta.round.id;
        clearTimeout(noticeTimer);
        $('notice').hidden = true;
        playEffect('start');
      }
      watchRound(meta.round);
      render();
    }, reconnectedError),
    watchScoped(memberPath(), snapshot => {
      members = snapshot.val() ?? {};
      membersLoaded = true;
      render();
    }),
    api.onValue(ref(lobbyPickPath()), snapshot => {
      lobbyPickAccess = true;
      lobbyPicks = snapshot.val() ?? {};
      renderLobbyPicks();
    }, error => {
      if (roomId !== id || lobbyPickAccess === true) return;
      if (denied(error)) lobbyPickAccess = false;
      renderLobbyPicks();
    })
  ];
}

function renderLobbyPicks() {
  const grid = document.querySelector('#room-body .lobby-games');
  if (!grid || meta?.phase !== 'lobby') return;
  const seat = Object.keys(members).find(key => members[key]?.uid === uid);
  const mine = lobbyPicks[seat];
  for (const card of grid.children) {
    const game = card.dataset.game;
    const pick = card.querySelector('.lobby-pick');
    pick.hidden = lobbyPickAccess !== true;
    pick.disabled = !online || seat === undefined || Boolean(pendingLobbyPick);
    pick.setAttribute('aria-pressed', String(mine?.uid === uid && mine.game === game));
    const votes = Object.entries(lobbyPicks).flatMap(([slot, preference]) => {
      const player = members[slot];
      if (preference?.game !== game || !player || preference.uid !== player.uid) return [];
      return [element('span', `🙋 ${player.name}`, 'lobby-pick-stamp')];
    });
    card.querySelector('.lobby-pick-list').replaceChildren(...votes);
  }
}

async function sendLobbyPick(game) {
  if (!online || meta?.phase !== 'lobby' || pendingLobbyPick || lobbyPickAccess !== true) return;
  const seat = Object.keys(members).find(key => members[key]?.uid === uid);
  if (seat === undefined) return;
  const current = lobbyPicks[seat];
  const pending = {};
  pendingLobbyPick = pending;
  renderLobbyPicks();
  try {
    await write(`${lobbyPickPath()}/${seat}`, current?.uid === uid && current.game === game ? null : { uid, game });
  } catch {
    if (pendingLobbyPick === pending && meta?.phase === 'lobby') notify('スタンプを送れませんでした。もう一度お試しください。');
  } finally {
    if (pendingLobbyPick === pending) {
      pendingLobbyPick = undefined;
      renderLobbyPicks();
    }
  }
}

async function updateAndClearPicks(changes, path = lobbyPickPath()) {
  const update = values => api.update(ref('/'), values);
  if (lobbyPickAccess === false) return update(changes);
  try {
    return await update({ ...changes, [path]: null });
  } catch (error) {
    if (lobbyPickAccess === true || !denied(error)) throw error;
    return update(changes);
  }
}

async function resumeInvitation() {
  if (resumeChecked || !codePattern.test(inviteCode)) return;
  resumeChecked = true;
  try {
    const seats = await read(`partySeats/${inviteCode}`);
    const member = Object.values(seats ?? {}).find(player => player?.uid === uid);
    if (!member || roomId || busy || !online) return;
    $('nickname').value = member.name;
    openRoom(inviteCode);
  } catch {
    // New invitees and closed rooms still use the regular join form.
  }
}

async function resolveInvite(input) {
  const code = input.trim().normalize('NFKC').toLowerCase();
  if (codePattern.test(code)) return code;
  if (!shortCodePattern.test(code)) throw new Error('4桁の招待コードを入力してください。');
  try {
    const room = await read(`partyCodes/${code}`);
    if (codePattern.test(room ?? '')) return room;
  } catch (error) {
    if (!denied(error)) throw error;
  }
  throw new Error('使える招待コードが見つかりません。部屋がロビーにいるか確認してください。');
}

async function issueCode() {
  if (!host() || meta.phase !== 'lobby') return;
  issuingCode = true;
  renderInviteCode();
  try {
    const seen = new Set();
    while (seen.size < 8) {
      const number = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
      const code = String(number).padStart(4, '0');
      if (seen.has(code)) continue;
      seen.add(code);
      try {
        await api.update(ref('/'), {
          [`partyCodes/${code}`]: roomId,
          [`${metaPath()}/invite`]: { code, expiresAt: Math.floor(serverNow() + codeDuration) }
        });
        return;
      } catch (error) {
        if (!denied(error)) throw error;
        if (!host() || meta.phase !== 'lobby') return;
      }
    }
    throw new Error('4桁コードを発行できませんでした。招待リンクも使えます。');
  } finally {
    issuingCode = false;
  }
}

function renderInviteCode() {
  clearTimeout(codeTimer);
  const panel = $('short-invite');
  panel.hidden = !host() || meta.phase !== 'lobby';
  if (panel.hidden) return;
  const invite = meta.invite;
  const remaining = (invite?.expiresAt ?? 0) - serverNow();
  const active = remaining > 0 && !issuingCode;
  $('issue-code').hidden = active;
  $('issue-code').disabled = busy;
  $('issued-code').hidden = !active;
  $('revoke-code').disabled = busy;
  if (!active) return;
  $('room-code').textContent = invite.code;
  codeTimer = setTimeout(renderInviteCode, remaining + 30);
}

async function withAvatar(writeMember, styled, standard) {
  try {
    return await writeMember(styled);
  } catch (error) {
    if (!denied(error)) throw error;
    // A room can still be played while its project uses the original rules.
    return writeMember(standard);
  }
}

function reconnectedError(error) {
  console.error(error);
  notify('部屋のデータを読み込めませんでした。');
}

function watchScoped(path, onSnapshot) {
  let authorized = false;
  return api.onValue(ref(path), snapshot => {
    authorized = true;
    onSnapshot(snapshot);
  }, error => {
    // Firebase revokes scoped listeners when a room closes or its round changes.
    if (authorized && /permission.denied/i.test(String(error.code))) return;
    reconnectedError(error);
  });
}

function watchWordState(path, onSnapshot, key) {
  let stop, timer, attempts = 0;
  function listen() {
    stop = api.onValue(ref(path), snapshot => {
      attempts = 0;
      onSnapshot(snapshot);
    }, error => {
      if (watchedRound !== key || !roomId) return;
      if (denied(error) && attempts < 3) {
        timer = setTimeout(listen, 300 * ++attempts);
        return;
      }
      const retry = element('a', 'この部屋を開き直す');
      retry.href = invitation();
      wordPanel.replaceChildren(element('p', 'NGしりとりの画面を読み込めませんでした。'), retry);
      reconnectedError(error);
    });
  }
  listen();
  return () => { clearTimeout(timer); stop?.(); };
}

function watchRound(round) {
  const key = round ? `${round.id}/${meta.phase}` : undefined;
  if (watchedRound === key) return;
  unsubscribeRound.forEach(stop => stop());
  unsubscribeRound = [];
  if (watchedRound?.split('/')[0] !== round?.id) {
    draft = '';
    signals = {};
    roundStamps = {};
  }
  watchedRound = key;
  votes = undefined;
  wordRound?.close();
  wordRound = undefined;
  wordPanel.hidden = round?.game !== 'shiritori';
  rankingRound?.close();
  rankingRound = undefined;
  rankingPanel.hidden = round?.game !== 'ranking';
  babaRound?.close();
  babaRound = undefined;
  babaPanel.hidden = round?.game !== 'baba';
  if (round) rankingSetup = undefined;
  if (!round) return;
  const id = roomId;
  if (round.game === 'baba') {
    if (!Object.hasOwn(round.roster, uid)) {
      babaPanel.textContent = 'この試合は観戦中です。';
      return;
    }
    babaRound = mountBaba({
      panel: babaPanel, names: round.roster, uid, path: babaPath(round),
      subscribe: (path, change, error) => api.onValue(ref(path), snapshot => change(snapshot.val()), error),
      write, transact: (path, change) => api.runTransaction(ref(path), change, { applyLocally: false }),
      isHost: host, online: () => online,
      missing: () => membersLoaded && Object.keys(round.roster).some(id => !people().some(player => player.uid === id)),
      avatarFor: id => avatarImage(avatarProfile(people().find(player => player.uid === id)?.avatar)[1]),
      lobby: goLobby, replay: startBaba,
      changed: result => {
        if ($('room-caption')) $('room-caption').textContent = result ? '結果発表' : '対戦中';
      }
    });
    return;
  }
  if (round.game === 'ranking') {
    if (!Object.hasOwn(round.roster, uid)) {
      rankingPanel.textContent = 'この試合は観戦中です。';
      return;
    }
    rankingRound = mountRanking({
      panel: rankingPanel, names: round.roster, uid, path: rankingPath(round),
      subscribe: (path, change, error) => api.onValue(ref(path), snapshot => change(snapshot.val()), error),
      read, update: changes => api.update(ref('/'), changes),
      transact: (path, change) => api.runTransaction(ref(path), change, { applyLocally: false }),
      isHost: host, online: () => online,
      missing: () => membersLoaded && Object.keys(round.roster).some(id => !people().some(player => player.uid === id)),
      lobby: goLobby, replay: startRanking, leave,
      changed: result => {
        if ($('room-caption')) $('room-caption').textContent = result ? '結果発表' : '対戦中';
      }
    });
    return;
  }
  unsubscribeRound.push(watchScoped(signalPath(round), snapshot => {
    const { stamps, ...progress } = snapshot.val() ?? {};
    const changed = JSON.stringify(progress) !== JSON.stringify(signals);
    signals = progress;
    roundStamps = stamps ?? {};
    if (changed) render();
    else renderStamps();
  }));
  if (round.game === 'shiritori' && Object.hasOwn(round.roster, uid)) {
    wordRound = createWordRound({
      panel: wordPanel, round, uid,
      paths: { game: wordPath(id, round), secrets: secretPath(id, round) },
      subscribe: (path, listener) => watchWordState(path, listener, key), read, write,
      update: changes => api.update(ref('/'), changes),
      transact: (path, change) => api.runTransaction(ref(path), change, { applyLocally: false }),
      now: serverNow, host, denied,
      goLobby: () => run(goLobby), replay: mode => run(() => startWordGame(mode)),
      changed: render
    });
    return;
  }
  if (meta.phase === 'result' && Object.hasOwn(round.roster, uid)) {
    read(ballotPath(round)).then(result => {
      if (roomId !== id || watchedRound !== key) return;
      votes = result ?? {};
      render();
    }).catch(error => {
      if (roomId === id && watchedRound === key) reconnectedError(error);
    });
  }
}

function chooseRanking() {
  if (!host() || meta.phase !== 'lobby') return;
  rankingSetup = rankingSettingsPanel(rankingSettings, () => run(startRanking), () => {
    rankingSetup = undefined;
    render();
  });
}

async function startBaba() {
  if (!host() || !(meta.phase === 'lobby' || babaRound?.atResults())) return;
  if (!online) throw new Error('接続が戻ってから始めてください。');
  const roster = Object.fromEntries(people().map(player => [player.uid, player.name]));
  const round = { id: randomHex(10), game: 'baba', roster };
  const changes = {
    [`${metaPath()}/phase`]: 'play',
    [`${metaPath()}/round`]: round,
    [`${metaPath()}/scores`]: totals(),
    [babaPath(round)]: newBaba(Object.keys(roster))
  };
  if (meta.round?.game === 'baba') Object.assign(changes, roundDeletes(meta.round));
  try { await updateAndClearPicks(changes); }
  catch (error) {
    if (denied(error)) throw new Error('ババ抜きのFirebaseルールが未反映、または部屋の状態が変わりました。');
    throw error;
  }
}

async function startRanking(settings = rankingSettings) {
  if (!host() || !(meta.phase === 'lobby' || rankingRound?.finished())) return;
  if (!online) throw new Error('接続が戻ってから始めてください。');
  const players = [...new Map(Object.entries(members).filter(([, player]) => player)
    .map(([seat, player]) => [player.uid, { ...player, seat }])).values()];
  const roster = Object.fromEntries(players.map(player => [player.uid, player.name]));
  const round = { id: randomHex(10), game: 'ranking', roster };
  const data = newRanking(players, settings, max => crypto.getRandomValues(new Uint32Array(1))[0] % max);
  const path = rankingPath(round);
  const changes = {
    [`${metaPath()}/phase`]: 'play', [`${metaPath()}/round`]: round, [`${metaPath()}/scores`]: totals(),
    [path + '/setup']: data.setup,
    [path + '/current']: data.current,
    [path + '/rounds/0/board']: data.rounds[0].board
  };
  if (meta.round?.game === 'ranking') Object.assign(changes, roundDeletes(meta.round));
  await updateAndClearPicks(changes);
}

async function startWordGame(mode) {
  if (!host() || !(meta.phase === 'lobby' || (meta.round?.game === 'shiritori' && wordRound?.view()?.stage === 'result'))) return;
  const previous = meta.round;
  const roster = Object.fromEntries(people().map(player => [player.uid, player.name]));
  const players = Object.keys(roster);
  if (players.length < 2 || players.length > 4) throw new Error('NGしりとりは2〜4人で遊べます。');
  const round = { id: randomHex(10), game: 'shiritori', wordMode: mode, roster };
  await updateAndClearPicks({
    [`${metaPath()}/phase`]: 'play',
    [`${metaPath()}/round`]: round,
    [`${metaPath()}/scores`]: totals(),
    [`${wordPath(roomId, round)}/state`]: newWordGame(players)
  });
  if (previous) await clearRound(previous);
}

async function startRound(game, continueMeter = false) {
  if (!host() || !['lobby', 'result'].includes(meta.phase)) return;
  const roster = Object.fromEntries(people().map(player => [player.uid, player.name]));
  const ids = Object.keys(roster);
  if (ids.length < 2) throw new Error('２人以上でスタートできます。');
  const round = { id: randomHex(10), game, roster };
  const prompts = games[game].prompts;
  if (prompts) {
    const options = prompts.filter(prompt => prompt !== meta.round?.prompt);
    round.prompt = options[crypto.getRandomValues(new Uint32Array(1))[0] % options.length];
  }
  if (game === 'meter') {
    const previous = continueMeter ? meta.round : null;
    if (previous && (!votes || !previous.meter || !sameMeterPlayers(previous))) {
      throw new Error('プレイヤーが変わりました。ゲームを選び直してください。');
    }
    const number = previous ? previous.meter.number + 1 : 1;
    const length = ids.length === 2 ? 4 : ids.length;
    if (number > length) return;
    round.meter = { number, length };
    if (previous) {
      round.roster = previous.roster;
      round.meter.scores = meterSeriesScores(previous, scoreRound(previous, votes));
    }
    if (ids.length === 2) {
      round.meter.hint = previous
        ? (previous.meter.hint + 7) % preparedHintCount
        : crypto.getRandomValues(new Uint32Array(1))[0] % preparedHintCount;
      round.prompt = preparedHint(round).prompt;
    } else {
      round.author = ids[number - 1];
    }
  }
  const previousRound = meta.round;
  await updateAndClearPicks({
    [`${metaPath()}/phase`]: 'play', [`${metaPath()}/round`]: round, [`${metaPath()}/scores`]: totals()
  });
  if (previousRound) await clearRound(previousRound);
}

function sameMeterPlayers(round) {
  const current = people();
  return Object.keys(round.roster).length === current.length &&
    current.every(player => Object.hasOwn(round.roster, player.uid));
}

async function clearRound(round) {
  await api.update(ref('/'), roundDeletes(round));
}

function roundDeletes(round) {
  if (round.game === 'ranking') return { [rankingPath(round)]: null };
  if (round.game === 'baba') return { [babaPath(round)]: null };
  const changes = { [signalPath(round)]: null, [ballotPath(round)]: null };
  if (round.game === 'shiritori') {
    changes[wordPath(roomId, round)] = null;
    changes[secretPath(roomId, round)] = null;
  }
  return changes;
}

async function goLobby() {
  if (!host()) return;
  const previousRound = meta.round;
  const changes = {
    [`${metaPath()}/phase`]: 'lobby', [`${metaPath()}/round`]: null, [`${metaPath()}/scores`]: totals()
  };
  if (['ranking', 'baba'].includes(previousRound?.game)) Object.assign(changes, roundDeletes(previousRound));
  await updateAndClearPicks(changes);
  if (previousRound && !['ranking', 'baba'].includes(previousRound.game)) await clearRound(previousRound);
}

async function submit(round, value, clue) {
  if (meta?.round?.id !== round.id || meta.phase !== 'play') throw new Error('ラウンドが切り替わりました。');
  const changes = {
    [`${ballotPath(round)}/${uid}`]: value,
    [`${signalPath(round)}/ready/${uid}`]: true
  };
  if (clue) changes[`${signalPath(round)}/clue`] = clue;
  await api.update(ref('/'), changes);
  playEffect('lock');
  draft = '';
}

function textForm(label, limit, action) {
  const form = element('form');
  const input = element('input');
  input.id = 'round-input';
  input.required = true;
  input.maxLength = limit;
  input.autocomplete = 'off';
  input.value = draft;
  input.addEventListener('input', () => { draft = input.value; });
  const caption = element('label', label);
  caption.htmlFor = input.id;
  const send = element('button', '送信する', 'primary');
  send.disabled = busy;
  form.append(caption, input, send);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (text) run(() => action(text));
    else notify('内容を入力してください。');
  });
  return form;
}

function meterTarget(round) {
  const key = `party-target-${round.id}`;
  const existing = sessionStorage.getItem(key);
  if (existing) return Number(existing);
  const target = 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 10;
  sessionStorage.setItem(key, String(target));
  return target;
}

function renderRound(body, round) {
  const game = games[round.game];
  if (!game) return;
  const ids = Object.keys(round.roster);
  const ready = ids.filter(id => signals.ready?.[id]);
  const panel = element('section', '', 'panel round');
  panel.dataset.game = round.game;
  panel.dataset.phase = meta.phase;
  const heading = element('header', '', 'play-heading');
  heading.append(gameArt(round.game, true), element('h2', game.title));
  if (round.meter) heading.append(element('p', `第${round.meter.number}問 / 全${round.meter.length}問`, 'round-counter'));
  panel.append(heading);
  const auto = round.meter?.hint !== undefined;
  const clue = auto ? preparedHint(round)?.clue : signals.clue;
  if (round.prompt) panel.append(element('h3', round.prompt, 'round-prompt'));
  body.append(panel);
  if (meta.phase === 'result') {
    if (!votes) {
      const message = Object.hasOwn(round.roster, uid) ? '結果を読み込み中…' : '次のラウンドから参加できます。';
      panel.append(element('p', message));
      return;
    }
    const result = scoreRound(round, votes);
    panel.append(element('h3', result.summary, 'round-result'));
    if (clue) panel.append(element('p', `ヒント：${clue}`, 'muted'));
    const gains = roundPoints(result);
    const list = element('ul', '', 'results score-list');
    for (const id of ids) {
      const answer = round.game === 'rps' ? hands[votes[id]] : votes[id];
      const answerText = round.meter && id === round.author ? '出題者' : answer ?? '未回答';
      const points = gains[id] ?? 0;
      const row = element('li', '', result.winners.includes(id) ? 'is-scored' : '');
      row.append(element('span', round.roster[id], 'score-name'), element('strong', answerText, 'score-answer'),
        element('span', `${points ? '+' : ''}${points}点`, 'score-value'));
      list.append(row);
    }
    panel.append(list);
    const presented = `${round.id}/${meta.phase}`;
    if (lastPresentation !== presented) {
      lastPresentation = presented;
      playEffect(result.winners.includes(uid) ? 'result' : 'flip');
    }
    const finished = round.meter?.number === round.meter?.length;
    if (round.meter) {
      const scores = meterSeriesScores(round, result);
      const ordered = [...ids].sort((a, b) => scores[b] - scores[a]);
      panel.append(element('h3', finished ? '最終結果' : 'ここまでの得点'));
      if (finished) {
        const top = ordered.filter(id => scores[id] === scores[ordered[0]]);
        const names = top.map(id => round.roster[id]).join('、');
        panel.append(element('p', top.length === 1 ? `${names}さんの勝ち！` : `${names}さんが同点！`, 'meter-exact'));
      }
      const standings = element('ul', '', 'results');
      for (const id of ordered) standings.append(element('li', `${round.roster[id]}　${scores[id]}点`));
      panel.append(standings);
    }
    if (host()) {
      const actions = element('div', '', 'actions');
      if (round.meter && !finished) {
        const canContinue = sameMeterPlayers(round);
        const next = button('次の問題へ', () => startRound(round.game, true), true);
        next.disabled = busy || !canContinue;
        if (!canContinue) panel.append(element('p', 'プレイヤーが変わりました。ゲームを選び直せます。', 'muted'));
        actions.append(next);
      } else {
        actions.append(button('もう一度遊ぶ', () => startRound(round.game), true));
      }
      actions.append(button('ゲームを選び直す', goLobby));
      panel.append(actions);
    } else panel.append(element('p', '部屋主が次のゲームを選ぶまでお待ちください。', 'muted'));
    return;
  }

  const active = Object.hasOwn(round.roster, uid);
  const progress = element('div', '', 'round-progress');
  progress.append(element('p', `回答済み ${ready.length} / ${ids.length} 人`));
  const bar = element('progress');
  bar.max = ids.length;
  bar.value = ready.length;
  bar.setAttribute('aria-label', '回答の進み具合');
  progress.append(bar);
  panel.append(progress);
  if (round.game === 'meter') {
    const scoring = !round.meter ? '予想の中央値が正解から1以内なら全員に1点。'
      : auto ? '共通ヒントから二人で予想。ぴったり3点、1違い2点、2違い1点。'
        : 'ぴったり3点、1違い2点、2違い1点。出題者には予想した人の最高点が入ります。';
    panel.append(element('p', `1＝低い、10＝高い。${scoring}`, 'muted'));
    if (clue) panel.append(element('h3', `ヒント：${clue}`));
  }

  if (!active) panel.append(element('p', '次のラウンドから参加できます。'));
  else if (signals.ready?.[uid]) panel.append(element('p', '送信済みです。全員がそろうまでお待ちください。'));
  else if (round.game === 'match') panel.append(textForm('あなたの答え', 48, text => submit(round, text)));
  else if (round.game === 'meter' && uid === round.author) {
    const target = meterTarget(round);
    panel.append(element('h3', `あなたの秘密の目盛りは ${target}`),
      textForm('数字を使わず、お題に合うたとえを入力', 64, clue => {
        if (/\d/u.test(clue.normalize('NFKC'))) throw new Error('ヒントは数字を使わずに入力してください。');
        return submit(round, target, clue);
      }));
  } else if (round.game === 'meter' && !clue) {
    panel.append(element('p', `${round.roster[round.author]}さんがヒントを考えています。`));
  } else {
    const choices = element('div', '', `choices choices-${round.game}`);
    const options = round.game === 'rps' ? Object.entries(hands) : Array.from({ length: 10 }, (_, index) => [index + 1, String(index + 1)]);
    for (const [value, label] of options) {
      const choice = button(label, () => submit(round, value));
      if (round.game === 'rps') {
        const [hand, name] = label.split(' ');
        choice.replaceChildren(element('span', hand, 'hand-symbol'), element('span', name));
        choice.firstChild.setAttribute('aria-hidden', 'true');
      }
      choices.append(choice);
    }
    panel.append(choices);
  }

  if (host()) {
    const actions = element('div', '', 'actions');
    const reveal = button('結果を公開する', () => write(`${metaPath()}/phase`, 'result'), true);
    reveal.disabled = busy || ready.length !== ids.length;
    actions.append(reveal, button('ラウンドを中止', goLobby));
    panel.append(actions);
  }
}

function render() {
  if (!roomId || !meta) return;
  renderInviteCode();
  const body = $('room-body');
  const focused = document.activeElement?.id === 'round-input';
  const cursor = focused ? document.activeElement.selectionStart : null;
  const game = meta.round?.game;
  const room = $('room');
  room.dataset.phase = meta.phase;
  room.dataset.game = game ?? '';
  $('room-title').textContent = games[game]?.title ?? '友達を待っています';
  const scores = totals();
  const players = people();
  const showingResult = meta.phase === 'result' || wordRound?.view()?.stage === 'result' || rankingRound?.atResults() || babaRound?.atResults();
  if ($('room-caption')) $('room-caption').textContent = game ? (showingResult ? '結果発表' : '対戦中') : `ロビー · ${players.length} / 6人`;
  const exact = meta.round?.meter && votes ? scoreRound(meta.round, votes).winners : [];
  $('members').replaceChildren(...players.map(player => {
    const item = element('li', '', exact.includes(player.uid) ? 'perfect-seat' : '');
    const image = element('img');
    image.alt = '';
    image.width = image.height = 48;
    image.src = avatarImage(avatarProfile(player.avatar ?? (player.uid === uid ? avatar : undefined))[1]);
    const details = element('div', '', 'member-details');
    details.append(element('strong', player.name));
    const role = [player.uid === meta.host ? '部屋主' : '', player.uid === uid ? '自分' : ''].filter(Boolean);
    if (role.length) details.append(element('small', role.join(' · ')));
    item.append(image, details, element('b', `${scores[player.uid] ?? 0}点`, 'member-score'));
    return item;
  }));
  renderTable(players);
  renderStamps();
  $('room').classList.toggle('ranking-room', ['ranking', 'baba'].includes(meta.round?.game));
  if (rankingSetup && meta.phase === 'lobby') {
    rankingSetup.refresh(busy || !online || players.length < 2);
    if (body.firstChild !== rankingSetup.panel) body.replaceChildren(rankingSetup.panel);
    return;
  }
  body.replaceChildren();
  if (meta.round?.game === 'baba') {
    babaRound?.refresh();
    return;
  }
  if (meta.round?.game === 'ranking') {
    rankingRound?.refresh();
    return;
  }
  if (meta.round && meta.round.game !== 'shiritori') renderRound(body, meta.round);
  else if (meta.round?.game === 'shiritori') {
    if (!wordRound && !Object.hasOwn(meta.round.roster, uid)) {
      wordPanel.textContent = 'この試合は観戦中です。';
    }
  }
  else {
    body.append(element('h2', host() ? 'ゲームを選ぶ' : '遊べるゲーム', 'lobby-title'));
    if (host() && players.length < 2) body.append(element('p', '招待リンクを送って、２人以上で始めましょう。', 'muted'));
    body.append(catalog(true));
    renderLobbyPicks();
  }
  if (focused && $('round-input')) {
    $('round-input').focus();
    $('round-input').setSelectionRange(cursor, cursor);
  }
}

function playerStampSeat() {
  if (!meta?.round || !Object.hasOwn(meta.round.roster, uid)) return undefined;
  return Object.keys(members).find(seat => members[seat]?.uid === uid);
}

function renderStamps() {
  clearTimeout(stampTimer);
  const tools = $('stamp-tools');
  const active = Boolean(roomId && meta?.round && !['ranking','baba'].includes(meta.round.game) && (meta.round.game !== 'shiritori' || wordRound?.view()));
  tools.hidden = !active;
  if (!active) {
    $('stamp-feed').replaceChildren();
    stampFeedKey = undefined;
    table?.updateStamps([], uid);
    return;
  }

  const now = serverNow();
  const displayed = Object.entries(roundStamps).flatMap(([seat, stamp]) => {
    const member = members[seat];
    if (!stamp || !member || member.uid !== stamp.uid || !Object.hasOwn(stampTypes, stamp.kind) ||
        !Number.isFinite(stamp.at) || stamp.at + stampDuration <= now) return [];
    const [emoji, label] = stampTypes[stamp.kind];
    return [{ uid: stamp.uid, name: member.name, emoji, label, at: stamp.at }];
  }).sort((first, second) => first.at - second.at);
  const feedKey = JSON.stringify(displayed);
  if (feedKey !== stampFeedKey) {
    $('stamp-feed').replaceChildren(...displayed.map(stamp => {
      const item = element('li', `${stamp.name} ${stamp.emoji}`);
      item.setAttribute('aria-label', `${stamp.name}：${stamp.label}`);
      return item;
    }));
    stampFeedKey = feedKey;
  }
  table?.updateStamps(displayed, uid);

  const seat = playerStampSeat();
  const previous = roundStamps[seat];
  const unlock = Math.max(nextStampAt, previous?.uid === uid ? previous.at + stampCooldown : 0);
  $('stamp-choices').hidden = seat === undefined;
  const allowed = online && seat !== undefined && !stampPending && unlock <= now;
  for (const control of $('stamp-choices').children) control.setAttribute('aria-disabled', String(!allowed));

  const nextUpdate = Math.min(unlock > now ? unlock : Infinity, ...displayed.map(stamp => stamp.at + stampDuration));
  if (Number.isFinite(nextUpdate)) stampTimer = setTimeout(renderStamps, nextUpdate - now + 20);
}

async function sendStamp(kind) {
  const seat = playerStampSeat();
  const previous = roundStamps[seat];
  if (!online || seat === undefined || stampPending || nextStampAt > serverNow() ||
      (previous?.uid === uid && previous.at + stampCooldown > serverNow())) return;
  const pending = {};
  stampPending = pending;
  nextStampAt = serverNow() + stampCooldown;
  renderStamps();
  try {
    await write(`${signalPath(meta.round)}/stamps/${seat}`, { uid, kind, at: api.serverTimestamp() });
  } catch (error) {
    if (stampPending === pending && denied(error)) notify('スタンプを送れませんでした。少し待ってからお試しください。');
    else if (stampPending === pending) notify('通信に失敗しました。スタンプを送り直してください。');
  } finally {
    if (stampPending === pending) {
      stampPending = undefined;
      renderStamps();
    }
  }
}

function renderTable(players) {
  const round = meta.round;
  if (['ranking','baba'].includes(round?.game)) {
    table?.update(null);
    return;
  }
  if (!table) {
    loadTable();
    return;
  }
  const result = round && votes ? scoreRound(round, votes) : null;
  const word = wordRound?.view();
  const cards = round ? Object.entries(round.roster).filter(([id]) => !round.meter || id !== round.author).map(([id, name]) => ({
    name,
    answered: Boolean(signals.ready?.[id]) || Boolean(votes && Object.hasOwn(votes, id)),
    answer: round.game === 'rps' ? hands[votes?.[id]]?.split(' ').at(-1) : votes?.[id],
    winner: result?.winners.includes(id)
  })) : [];
  table.update({
    uid,
    players: players.map(player => ({ ...player, avatar: player.avatar ?? (player.uid === uid ? avatar : 'cat') })),
    cards,
    meterTarget: result?.target,
    perfect: result?.target ? result.winners.map(id => round.roster[id]) : [],
    perfectIds: result?.target ? result.winners : [],
    reveal: result || word?.stage === 'result' ? round.id : undefined,
    note: round?.prompt ?? games[round?.game]?.title ?? '',
    word
  });
}

function showHome() {
  clearTimeout(codeTimer);
  [...unsubscribeRoom, ...unsubscribeRound].forEach(stop => stop());
  unsubscribeRoom = [];
  unsubscribeRound = [];
  wordRound?.close();
  wordRound = undefined;
  wordPanel.hidden = true;
  rankingRound?.close();
  rankingRound = rankingSetup = undefined;
  rankingPanel.hidden = true;
  babaRound?.close();
  babaRound = undefined;
  babaPanel.hidden = true;
  $('room').classList.remove('ranking-room');
  $('leave-dialog')?.close();
  lastPresentation = undefined;
  membersLoaded = false;
  roomId = meta = watchedRound = undefined;
  members = {};
  lobbyPicks = {};
  lobbyPickAccess = null;
  pendingLobbyPick = undefined;
  signals = {};
  roundStamps = {};
  stampPending = undefined;
  nextStampAt = 0;
  votes = undefined;
  draft = '';
  table?.update(null);
  renderStamps();
  $('room').hidden = true;
  $('home').hidden = false;
  $('code').value = '';
  history.replaceState(null, '', location.pathname);
}

async function leave() {
  if (!roomId) return;
  if (host() && meta.round?.game === 'ranking') {
    const round = meta.round;
    const scores = totals();
    for (let attempt = 0; attempt < 2; attempt++) {
      const seats = Object.entries(await read(memberPath()) ?? {});
      const successor = seats.find(([, player]) => player.uid !== uid)?.[1];
      if (!successor) break;
      const changes = {
        [`${metaPath()}/host`]: successor.uid,
        [`${metaPath()}/phase`]: 'lobby',
        [`${metaPath()}/round`]: null,
        [`${metaPath()}/scores`]: scores,
        ...roundDeletes(round)
      };
      for (const [slot, player] of seats) {
        if (player.uid === uid) changes[`${memberPath()}/${slot}`] = null;
      }
      try {
        await updateAndClearPicks(changes);
        showHome();
        return;
      } catch (error) {
        if (!denied(error) || !host() || meta?.round?.id !== round.id || attempt === 1) throw error;
      }
    }
  }
  if (host()) {
    const changes = { [metaPath()]: null, [memberPath()]: null };
    if (meta.round) Object.assign(changes, roundDeletes(meta.round));
    await updateAndClearPicks(changes);
  } else {
    const seat = Object.entries(members).find(([, player]) => player?.uid === uid);
    if (seat) await updateAndClearPicks({ [`${memberPath()}/${seat[0]}`]: null }, `${lobbyPickPath()}/${seat[0]}`);
  }
  showHome();
}

$('catalog').replaceWith(catalog());
for (const [kind, [emoji, label]] of Object.entries(stampTypes)) {
  const control = element('button', emoji);
  control.type = 'button';
  control.title = label;
  control.setAttribute('aria-label', label);
  control.addEventListener('click', () => sendStamp(kind));
  $('stamp-choices').append(control);
}
const avatarButtons = new Map(cast.map(([label, id]) => {
  const choice = element('button', label);
  choice.type = 'button';
  choice.setAttribute('aria-pressed', String(avatar === id));
  const img = element('img');
  img.alt = '';
  img.width = img.height = 52;
  img.src = avatarImage(id);
  img.loading = 'lazy';
  choice.prepend(img);
  choice.addEventListener('click', () => {
    avatar = id;
    for (const [key, option] of avatarButtons) option.setAttribute('aria-pressed', String(avatar === key));
    updateAvatar();
    try {
      localStorage.setItem('party-avatar', id);
    } catch {
      // The selection can still be used to enter a room.
    }
  });
  $('avatar-choices').append(choice);
  return [id, choice];
}));

function updateAvatar() {
  const control = $('avatar-open');
  if (!control) return;
  control.querySelector('img').src = avatarImage(avatar);
  control.setAttribute('aria-label', `キャラクターを選ぶ（${avatarProfile(avatar)[0]}）`);
}
updateAvatar();

function loadTable() {
  tableLoading ??= createTable($('game-table')).then(scene => {
    table = scene;
    render();
  }).catch(error => console.info('3D table unavailable', error));
}

for (const trigger of document.querySelectorAll('[data-open]')) {
  trigger.addEventListener('click', () => $(trigger.dataset.open)?.showModal());
}
$('help-button')?.addEventListener('click', () => openRules(meta?.round?.game));
document.querySelector('.title-actions')?.addEventListener('click', event => {
  const action = event.target.closest('[data-entry]');
  if (!action) return;
  event.preventDefault();
  const field = action.dataset.entry === 'join' && $('nickname').value.trim() ? $('code') : $('nickname');
  $('entry').scrollIntoView({ block: 'center' });
  field.focus({ preventScroll: true });
});
$('code').value = inviteCode;
$('create').disabled = $('join').disabled = true;
$('entry').addEventListener('submit', event => {
  event.preventDefault();
  run(() => enter(false));
});
$('create').addEventListener('click', () => {
  if ($('entry').reportValidity()) run(() => enter(true));
});
$('invite').addEventListener('click', () => run(async () => {
  try {
    await navigator.clipboard.writeText(invitation());
    notify('招待リンクをコピーしました。');
  } catch {
    $('invite-url').closest('details').open = true;
    notify('表示されたリンクをコピーしてください。');
  }
}));
$('issue-code').addEventListener('click', () => run(issueCode));
$('revoke-code').addEventListener('click', () => run(async () => {
  if (host() && meta.phase === 'lobby') await write(`${metaPath()}/invite`, null);
}));
$('leave').addEventListener('click', () => {
  const dialog = $('leave-dialog');
  if (!dialog) return run(leave);
  $('leave-impact').textContent = host()
    ? meta?.round?.game === 'ranking' && people().length > 1 ? '残った参加者に部屋主を引き継ぎます。' : '部屋主が退出すると部屋が閉じます。'
    : '';
  dialog.returnValue = 'cancel';
  dialog.showModal();
});
$('leave-dialog')?.addEventListener('close', event => {
  if (event.target.returnValue === 'leave') void run(leave);
});
function connectionState(state, label) {
  $('connection').dataset.state = state;
  $('connection').textContent = label;
}
function connectionError(label, detail) {
  connectionState('offline', label);
  if (!$('entry-error')) return notify(detail);
  $('entry-error-text').textContent = detail;
  $('entry-error').hidden = false;
}
$('retry-connection')?.addEventListener('click', () => location.reload());

async function connect() {
  if (!config.apiKey || !config.databaseURL || !config.projectId || !config.appId) {
    connectionError('オンライン設定待ち', 'オンラインで遊ぶにはFirebaseの接続設定が必要です。');
    return;
  }
  try {
    const [app, auth, database] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js')
    ]);
    const instance = app.initializeApp(config);
    const authentication = auth.getAuth(instance);
    await authentication.authStateReady();
    uid = (authentication.currentUser ?? (await auth.signInAnonymously(authentication)).user).uid;
    api = database;
    db = api.getDatabase(instance);
    api.onValue(ref('.info/serverTimeOffset'), snapshot => {
      serverOffset = snapshot.val() ?? 0;
      if (roomId && meta) renderInviteCode();
      renderStamps();
    });
    api.onValue(ref('.info/connected'), snapshot => {
      online = snapshot.val() === true;
      $('create').disabled = $('join').disabled = !online;
      connectionState(online ? 'online' : 'offline', online ? 'オンライン' : '再接続中');
      renderStamps();
      renderLobbyPicks();
      if (rankingRound || rankingSetup || babaRound) render();
      if (online) void resumeInvitation();
    });
  } catch (error) {
    console.error(error);
    connectionError('接続できません', 'Firebaseに接続できません。接続設定と匿名認証を確認してください。');
  }
}

connect();

