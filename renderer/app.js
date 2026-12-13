/* ────────────────────────────────────────────────────────
   Puroro Player — app.js
──────────────────────────────────────────────────────── */

const $ = (id) => document.getElementById(id);
const audio = $('audio');

const ROW_H = 40;          // must match --row-h in style.css
const OVERSCAN = 6;        // extra rows drawn above and below the view

// ── State ───────────────────────────────────────────────
let allTracks = [];
let visible = [];          // library after search
const byId = new Map();
let playlists = [];
let currentPlaylistId = null;
const selected = new Set();
let dragId = null;

let source = [];           // the list playback started from
let queue = [];
let queueIndex = -1;
let shuffled = false;
let repeatMode = 0;        // 0 off, 1 all, 2 one
let failures = 0;          // unplayable tracks in a row

const current = () => queue[queueIndex];

// ── Virtual track list ──────────────────────────────────
// Only the rows on screen exist in the page, so 50 tracks and 50,000 tracks
// scroll the same. Rows are reused as you scroll.
const scroller = $('track-scroll');
const list = $('track-list');
const pool = [];
let framePending = false;

function makeRow() {
  const row = document.createElement('div');
  row.className = 'track-grid track-row';
  row.draggable = true;
  row.innerHTML =
    '<span><button class="chk" tabindex="-1"></button></span>' +
    '<span class="num"><b></b><span class="eq"><i></i><i></i><i></i></span></span>' +
    '<span class="title"></span><span class="folder"></span><span><em></em></span>';
  const [, num, title, folder, ext] = row.children;
  row.parts = { chk: row.querySelector('.chk'), num: num.firstChild, title, folder, ext: ext.firstChild };
  list.appendChild(row);
  return row;
}

function fillRow(row, index) {
  const t = visible[index];
  row.hidden = !t;
  if (!t) return;
  const p = row.parts;
  if (row.track !== t || row.index !== index) {
    row.track = t;
    row.index = index;
    row.dataset.id = t.id;
    row.style.transform = `translateY(${index * ROW_H}px)`;
    p.num.textContent = index + 1;
    p.title.textContent = t.title;
    p.title.title = t.title;
    p.folder.textContent = t.folder;
    p.ext.textContent = t.ext;
  }
  const isSelected = selected.has(t.id);
  row.classList.toggle('selected', isSelected);
  p.chk.classList.toggle('checked', isSelected);
  row.classList.toggle('playing', current()?.id === t.id);
  row.classList.toggle('dragging', dragId === t.id);
  row.classList.toggle('alt', index % 2 === 1);
}

function renderRows() {
  framePending = false;
  const first = Math.max(0, Math.floor(scroller.scrollTop / ROW_H) - OVERSCAN);
  const count = Math.ceil(scroller.clientHeight / ROW_H) + OVERSCAN * 2;
  while (pool.length < count) pool.push(makeRow());
  // A row keeps the same element while it stays on screen.
  for (let i = 0; i < pool.length; i++) {
    const index = first + i;
    fillRow(pool[index % pool.length], index);
  }
}

function requestRender() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(renderRows);
}

function renderLibrary() {
  list.style.height = `${visible.length * ROW_H}px`;
  for (const row of pool) row.track = null;
  renderRows();
  $('track-empty').classList.toggle('hidden', visible.length > 0);
  scroller.classList.toggle('hidden', visible.length === 0);
  $('track-empty-text').textContent = allTracks.length ? 'Puroro could not find that one.' : 'No music in this folder yet.';
  updateSelectionUI();
}

// ── Library ─────────────────────────────────────────────
function applyFilter() {
  const q = $('search-input').value.trim().toLowerCase();
  visible = q ? allTracks.filter(t => t.haystack.includes(q)) : allTracks.slice();
}

function setLibrary({ folderPath, tracks }) {
  allTracks = tracks;
  byId.clear();
  for (const t of tracks) {
    t.haystack = `${t.title}\n${t.folder}`.toLowerCase();
    byId.set(t.id, t);
  }
  selected.clear();
  $('folder-name').textContent = folderPath.split(/[\\/]/).filter(Boolean).pop() || folderPath;
  $('folder-label').title = folderPath;
  updateStats();
  $('overlay-welcome').classList.add('hidden');
  applyFilter();
  scroller.scrollTop = 0;
  renderLibrary();
  renderPlaylists();
}

function updateStats() {
  $('stat-tracks').textContent = plural(allTracks.length, 'track');
}

async function chooseFolder() {
  SFX.play('open');
  const result = await window.puroro.chooseFolder();
  if (result) { setLibrary(result); SFX.play('add'); }
}

async function refreshFolder() {
  SFX.play('tap');
  const btn = $('btn-refresh-folder');
  btn.disabled = true;
  btn.classList.add('busy');
  try {
    const result = await window.puroro.loadLibrary();
    if (result) { setLibrary(result); toast('Library refreshed ♪'); }
  } finally {
    btn.disabled = false;
    btn.classList.remove('busy');
  }
}

// ── Selection ───────────────────────────────────────────
function updateSelectionUI() {
  const count = selected.size;
  $('selection-bar').classList.toggle('hidden', count === 0);
  $('selection-count').textContent = `${count} selected`;
  const hit = count ? visible.reduce((n, t) => n + selected.has(t.id), 0) : 0;
  $('chk-all').classList.toggle('checked', visible.length > 0 && hit === visible.length);
  $('chk-all').classList.toggle('partial', hit > 0 && hit < visible.length);
  requestRender();
}

function toggleSelect(id) {
  if (!selected.delete(id)) selected.add(id);
  SFX.play('select');
  updateSelectionUI();
}

function selectAll(on) {
  for (const t of visible) on ? selected.add(t.id) : selected.delete(t.id);
  SFX.play('select');
  updateSelectionUI();
}

function clearSelection() {
  selected.clear();
  updateSelectionUI();
}

const selectedTracks = () => allTracks.filter(t => selected.has(t.id));

// Removes from the list until the next refresh. Files and playlists stay put.
function removeFromLibrary(tracks) {
  const gone = new Set(tracks.map(t => t.id));
  allTracks = allTracks.filter(t => !gone.has(t.id));
  for (const id of gone) selected.delete(id);
  updateStats();
  applyFilter();
  renderLibrary();
  SFX.play('remove');
  toast(`Removed ${plural(gone.size, 'track')} until next refresh`);
}

// ── Library events (one listener each, not one per row) ──
const rowOf = (e) => e.target.closest('.track-row');

list.addEventListener('click', (e) => {
  const row = rowOf(e);
  if (row && (e.target.closest('.chk') || e.ctrlKey || e.metaKey)) toggleSelect(row.track.id);
});

list.addEventListener('dblclick', (e) => {
  const row = rowOf(e);
  if (row && !e.target.closest('.chk')) { SFX.play('play'); playTrack(row.track, visible); }
});

list.addEventListener('contextmenu', (e) => {
  const row = rowOf(e);
  if (row) showTrackMenu(e, row.track);
});

enableReorder(list, '.track-row', (row) => row.track.id, (fromId, toId) => {
  moveBefore(allTracks, allTracks.findIndex(t => t.id === fromId), allTracks.findIndex(t => t.id === toId));
  applyFilter();
  renderLibrary();
});

// Moves item `from` onto position `to` (works in both directions).
function moveBefore(array, from, to) {
  if (from < 0 || to < 0 || from === to) return false;
  array.splice(to, 0, ...array.splice(from, 1));
  return true;
}

function enableReorder(container, selector, keyOf, onMove) {
  let over = null;
  const mark = (row) => {
    if (row === over) return;
    over?.classList.remove('drag-over');
    over = row;
    over?.classList.add('drag-over');
  };
  container.addEventListener('dragstart', (e) => {
    const row = e.target.closest(selector);
    if (!row) return;
    dragId = keyOf(row);
    e.dataTransfer.setData('text/plain', '');
    e.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => row.classList.add('dragging'));
  });
  container.addEventListener('dragover', (e) => {
    const row = e.target.closest(selector);
    if (dragId === null || !row) return;
    e.preventDefault();
    mark(row);
  });
  container.addEventListener('drop', (e) => {
    const row = e.target.closest(selector);
    if (dragId === null || !row) return;
    e.preventDefault();
    const from = dragId;
    const to = keyOf(row);
    dragId = null;
    mark(null);
    if (from !== to) { SFX.play('tap'); onMove(from, to); }
  });
  container.addEventListener('dragend', () => {
    dragId = null;
    mark(null);
    container.querySelectorAll('.dragging').forEach(r => r.classList.remove('dragging'));
  });
}

// ── Playback ────────────────────────────────────────────
function shuffleFrom(tracks, first) {
  const rest = tracks.filter(t => t !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first ? [first, ...rest] : rest;
}

function playTrack(track, fromList) {
  source = fromList.slice();
  queue = shuffled ? shuffleFrom(source, track) : source.slice();
  queueIndex = queue.indexOf(track);
  failures = 0;
  loadAndPlay();
}

function loadAndPlay() {
  const t = current();
  if (!t) return;
  audio.src = t.url;
  audio.play().catch(() => {});  // real failures arrive on the 'error' event
  $('player-title').textContent = t.title;
  $('player-title').title = t.title;
  $('player-sub').textContent = `${t.ext} · ${t.folder === '/' ? 'your library' : t.folder}`;
  setProgress(0, true);
  $('time-current').textContent = '0:00';
  $('time-total').textContent = '0:00';
  requestRender();
  markPlayingInPlaylist();
}

function togglePlay() {
  if (!queue.length) {
    if (visible.length) playTrack(visible[0], visible);
    return;
  }
  if (audio.paused) { SFX.play('play'); audio.play().catch(() => {}); }
  else { SFX.play('pause'); audio.pause(); }
}

function nextTrack() {
  if (!queue.length) return false;
  if (queueIndex + 1 >= queue.length && repeatMode === 0) return false;
  queueIndex = (queueIndex + 1) % queue.length;
  loadAndPlay();
  return true;
}

function prevTrack() {
  if (!queue.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  queueIndex = Math.max(0, queueIndex - 1);
  loadAndPlay();
}

function toggleShuffle() {
  shuffled = !shuffled;
  const t = current();
  if (t) {
    queue = shuffled ? shuffleFrom(source, t) : source.slice(); // off = original order again
    queueIndex = Math.max(0, queue.indexOf(t));
  }
  $('btn-shuffle').classList.toggle('active', shuffled);
  SFX.play(shuffled ? 'on' : 'off');
  toast(shuffled ? 'Shuffle on' : 'Shuffle off');
}

function cycleRepeat() {
  repeatMode = (repeatMode + 1) % 3;
  const label = ['Repeat: Off', 'Repeat: All', 'Repeat: One'][repeatMode];
  const btn = $('btn-repeat');
  btn.classList.toggle('active', repeatMode > 0);
  btn.firstElementChild.className = `icon ${repeatMode === 2 ? 'i-repeat-one' : 'i-repeat'}`;
  btn.title = label;
  SFX.play(repeatMode ? 'on' : 'off');
  toast(label);
}

function insertNext(tracks) {
  if (!queue.length) { playTrack(tracks[0], tracks); return; }
  queue.splice(queueIndex + 1, 0, ...tracks);
  source.push(...tracks.filter(t => !source.includes(t)));
  SFX.play('add');
  toast('Playing next ♪');
}

// Reflects play/pause everywhere: button, record, cat, row equaliser.
let sleepTimer = null;
function setPlayingState(playing) {
  document.body.classList.toggle('is-playing', playing);
  $('btn-play').firstElementChild.className = `icon ${playing ? 'i-pause' : 'i-play'}`;
  clearTimeout(sleepTimer);
  setCat(playing ? 'dance' : 'idle');
  if (!playing) sleepTimer = setTimeout(() => setCat('sleep'), 45000);
}

function setCat(mood) {
  $('cat').className = `sprite cat ${mood}`;
}

audio.addEventListener('play', () => setPlayingState(true));
audio.addEventListener('pause', () => setPlayingState(false));
audio.addEventListener('playing', () => { failures = 0; });
audio.addEventListener('ended', () => {
  if (repeatMode === 2) { audio.currentTime = 0; audio.play(); return; }
  if (!nextTrack()) setPlayingState(false);
});
audio.addEventListener('error', () => {
  const t = current();
  if (!t) return;
  toast(`Couldn't play "${t.title}"`);
  failures++;
  if (failures >= Math.min(queue.length, 5) || !nextTrack()) setPlayingState(false);
});

// ── Progress and volume sliders ─────────────────────────
// Sliders move with transforms only, which the GPU handles without re-layout.
function setSlider(el, ratio) {
  el.querySelector('.slider-fill').style.transform = `scaleX(${ratio})`;
  el.querySelector('.slider-rail').style.transform = `translateX(${ratio * 100}%)`;
}

let seeking = false;
let shownSecond = -1;

function setProgress(ratio, instant) {
  const bar = $('progress-bar');
  bar.classList.toggle('instant', !!instant);
  setSlider(bar, ratio);
}

audio.addEventListener('timeupdate', () => {
  if (seeking || !audio.duration || document.hidden) return;
  setProgress(audio.currentTime / audio.duration);
  const second = Math.floor(audio.currentTime);
  if (second !== shownSecond) {
    shownSecond = second;
    $('time-current').textContent = formatTime(second);
  }
});
audio.addEventListener('loadedmetadata', () => { $('time-total').textContent = formatTime(audio.duration); });

function draggable(el, onRatio, onDone) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = (ev) => Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    let last = ratio(e);
    el.setPointerCapture(e.pointerId);
    onRatio(last);
    const move = (ev) => { last = ratio(ev); onRatio(last); };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('lostpointercapture', up);
      onDone?.(last);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', up);
  });
}

// Preview while dragging, seek once on release (no audio stutter).
draggable($('progress-bar'), (r) => {
  seeking = true;
  setProgress(r, true);
  $('time-current').textContent = formatTime(r * (audio.duration || 0));
}, (r) => {
  seeking = false;
  shownSecond = -1;
  if (audio.duration) audio.currentTime = r * audio.duration;
});

function setVolume(v) {
  audio.volume = Math.max(0, Math.min(1, v));
  setSlider($('volume-bar'), audio.volume);
}
const saveVolume = () => localStorage.setItem('puroro.volume', audio.volume);
draggable($('volume-bar'), setVolume, saveVolume);
$('volume-bar').addEventListener('wheel', (e) => {
  e.preventDefault();
  setVolume(audio.volume - Math.sign(e.deltaY) * 0.05);
  saveVolume();
}, { passive: false });

// ── Context menu ────────────────────────────────────────
const menu = $('context-menu');

// items: [label, action, className] or null for a divider
function openMenu(x, y, heading, items) {
  menu.textContent = '';
  menu.appendChild(el('div', 'menu-label', heading));
  for (const item of items) {
    if (!item) { menu.appendChild(el('div', 'menu-sep')); continue; }
    const [label, action, className = ''] = item;
    const btn = el('button', `menu-item ${className}`, label);
    btn.addEventListener('click', () => { hideMenu(); action(); });
    menu.appendChild(btn);
  }
  menu.classList.remove('hidden');
  const { offsetWidth: w, offsetHeight: h } = menu;
  menu.style.left = `${Math.max(4, Math.min(x, innerWidth - w - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, innerHeight - h - 4))}px`;
  SFX.play('open');
}

const hideMenu = () => menu.classList.add('hidden');

document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) hideMenu(); });
window.addEventListener('blur', hideMenu);

const playlistItems = (tracks) => [
  ...playlists.map(p => [`+ ${p.name}`, () => addToPlaylist(p, tracks)]),
  ['+ New playlist…', () => newPlaylist(tracks)],
];

function showTrackMenu(e, track) {
  e.preventDefault();
  const many = selected.size > 1 && selected.has(track.id);
  const targets = many ? selectedTracks() : [track];
  openMenu(e.clientX, e.clientY, many ? `${targets.length} tracks` : track.title, [
    ['Play now', () => { SFX.play('play'); playTrack(targets[0], many ? targets : visible); }],
    ['Play next', () => insertNext(targets)],
    null,
    ...playlistItems(targets),
    null,
    ['Remove from library', () => removeFromLibrary(targets), 'danger'],
  ]);
}

// ── Playlists ───────────────────────────────────────────
const currentPlaylist = () => playlists.find(p => p.id === currentPlaylistId);
const tracksOf = (pl) => pl.tracks.map(id => byId.get(id)).filter(Boolean);

function savePlaylists() { window.puroro.savePlaylists(playlists); }

function renderPlaylists() {
  if (!currentPlaylist()) currentPlaylistId = playlists[0]?.id ?? null;
  const listEl = $('playlist-list');
  listEl.textContent = '';
  for (const pl of playlists) {
    const item = el('button', `playlist-item${pl.id === currentPlaylistId ? ' active' : ''}`);
    item.append(el('span', 'name', pl.name), el('span', 'count', plural(pl.tracks.length, 'track')));
    item.addEventListener('click', () => { SFX.play('tap'); currentPlaylistId = pl.id; renderPlaylists(); });
    listEl.appendChild(item);
  }
  renderPlaylistDetail();
}

function renderPlaylistDetail() {
  const pl = currentPlaylist();
  const tracks = pl ? tracksOf(pl) : [];
  $('playlist-detail').classList.toggle('hidden', !pl);
  $('playlist-empty').classList.toggle('hidden', tracks.length > 0);
  $('playlist-empty').classList.toggle('below', !!pl);
  $('playlist-empty-text').textContent = pl ? 'Right-click a song in the library to add it here.' : 'No playlists yet. Make a cozy one!';
  if (!pl) return;

  $('playlist-detail-name').textContent = pl.name;
  $('playlist-detail-count').textContent = plural(tracks.length, 'track');

  const rows = document.createDocumentFragment();
  tracks.forEach((t, i) => {
    const row = el('div', 'playlist-row');
    row.draggable = true;
    row.dataset.id = t.id;
    const remove = el('button', 'pt-remove', '×');
    remove.title = 'Remove from playlist';
    row.append(el('span', 'num', i + 1), el('span', 'title', t.title), remove);
    rows.appendChild(row);
  });
  $('playlist-track-list').replaceChildren(rows);
  markPlayingInPlaylist();
}

function markPlayingInPlaylist() {
  const id = current()?.id;
  for (const row of $('playlist-track-list').children) row.classList.toggle('playing', row.dataset.id === id);
}

$('playlist-track-list').addEventListener('click', (e) => {
  const row = e.target.closest('.playlist-row');
  const pl = currentPlaylist();
  if (!row || !pl || !e.target.closest('.pt-remove')) return;
  pl.tracks = pl.tracks.filter(id => id !== row.dataset.id);
  savePlaylists();
  renderPlaylists();
  SFX.play('remove');
});

$('playlist-track-list').addEventListener('dblclick', (e) => {
  const row = e.target.closest('.playlist-row');
  if (!row || e.target.closest('.pt-remove')) return;
  SFX.play('play');
  playTrack(byId.get(row.dataset.id), tracksOf(currentPlaylist()));
});

enableReorder($('playlist-track-list'), '.playlist-row', (row) => row.dataset.id, (fromId, toId) => {
  const pl = currentPlaylist();
  if (moveBefore(pl.tracks, pl.tracks.indexOf(fromId), pl.tracks.indexOf(toId))) {
    savePlaylists();
    renderPlaylistDetail();
  }
});

function addToPlaylist(pl, tracks) {
  const have = new Set(pl.tracks);
  const fresh = tracks.filter(t => !have.has(t.id));
  pl.tracks.push(...fresh.map(t => t.id));
  savePlaylists();
  renderPlaylists();
  clearSelection();
  SFX.play('add');
  toast(fresh.length ? `Added ${plural(fresh.length, 'track')} to ${pl.name}` : `Already in ${pl.name}`);
}

function newPlaylist(tracks = []) {
  openModal('New Playlist', '', 'Create', (name) => {
    const pl = { id: uid(), name, tracks: [] };
    playlists.push(pl);
    currentPlaylistId = pl.id;
    addToPlaylist(pl, tracks);
    if (!tracks.length) toast(`Made "${name}"`);
  });
}

function renamePlaylist() {
  const pl = currentPlaylist();
  if (!pl) return;
  openModal('Rename Playlist', pl.name, 'Save', (name) => {
    pl.name = name;
    savePlaylists();
    renderPlaylists();
    SFX.play('add');
  });
}

// First click arms the button, second click deletes.
let armTimer = null;
function disarmDelete() {
  clearTimeout(armTimer);
  $('btn-delete-playlist').textContent = 'Delete';
  $('btn-delete-playlist').dataset.armed = '';
}
function deletePlaylist() {
  const btn = $('btn-delete-playlist');
  if (btn.dataset.armed !== currentPlaylistId) {
    disarmDelete();
    btn.dataset.armed = currentPlaylistId;
    btn.textContent = 'Sure?';
    armTimer = setTimeout(disarmDelete, 2500);
    SFX.play('tap');
    return;
  }
  playlists = playlists.filter(p => p.id !== currentPlaylistId);
  currentPlaylistId = null;
  disarmDelete();
  savePlaylists();
  renderPlaylists();
  SFX.play('remove');
}

// ── Modal ───────────────────────────────────────────────
let modalDone = null;

function openModal(title, value, okLabel, done) {
  modalDone = done;
  $('modal-title').textContent = title;
  $('btn-modal-ok').textContent = okLabel;
  $('modal-name').value = value;
  $('modal').classList.remove('hidden');
  $('modal-name').select();
}

function closeModal() {
  $('modal').classList.add('hidden');
  $('modal-name').blur();
  modalDone = null;
}

$('modal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('modal-name').value.trim();
  if (!name) return;
  const done = modalDone;
  closeModal();
  done?.(name);
});
$('btn-modal-cancel').addEventListener('click', () => { SFX.play('tap'); closeModal(); });

// ── Wiring ──────────────────────────────────────────────
const on = (id, fn) => $(id).addEventListener('click', fn);

on('btn-min', () => window.puroro.minimize());
on('btn-max', () => window.puroro.maximize());
on('btn-close', () => window.puroro.close());
on('btn-select-folder', chooseFolder);
on('btn-change-folder', chooseFolder);
on('btn-refresh-folder', refreshFolder);
on('btn-play', togglePlay);
on('btn-prev', () => { SFX.play('skip'); prevTrack(); });
on('btn-next', () => { SFX.play('skip'); nextTrack(); });
on('btn-shuffle', toggleShuffle);
on('btn-repeat', cycleRepeat);
on('btn-sfx', () => {
  const enabled = SFX.toggle();
  $('btn-sfx').classList.toggle('active', enabled);
  toast(enabled ? 'Sound effects on' : 'Sound effects off');
});
on('cat', () => {
  SFX.play('hello');
  setCat('dance');
  setTimeout(() => setCat(audio.paused ? 'idle' : 'dance'), 1500);
});

on('chk-all', () => selectAll(!visible.every(t => selected.has(t.id))));
on('btn-sel-play', () => {
  const tracks = selectedTracks();
  if (!tracks.length) return;
  SFX.play('play');
  playTrack(tracks[0], tracks);
  clearSelection();
});
on('btn-sel-add', (e) => {
  const tracks = selectedTracks();
  if (!playlists.length) { newPlaylist(tracks); return; }
  const rect = e.currentTarget.getBoundingClientRect();
  openMenu(rect.left, rect.bottom + 4, `Add ${plural(tracks.length, 'track')} to`, playlistItems(tracks));
});
on('btn-sel-remove', () => removeFromLibrary(selectedTracks()));
on('btn-sel-clear', () => { SFX.play('tap'); clearSelection(); });

on('btn-new-playlist', () => { SFX.play('open'); newPlaylist(); });
on('btn-rename-playlist', renamePlaylist);
on('btn-delete-playlist', deletePlaylist);
on('btn-play-playlist', () => {
  const tracks = currentPlaylist() ? tracksOf(currentPlaylist()) : [];
  if (!tracks.length) return;
  SFX.play('play');
  playTrack(tracks[0], tracks);
});

document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
  SFX.play('tap');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('hidden', v.id !== `view-${btn.dataset.view}`));
  if (btn.dataset.view === 'library') requestRender();
}));

// A very soft tick when the pointer lands on a button.
document.addEventListener('pointerover', (e) => {
  const btn = e.target.closest('.btn, .menu-item, .playlist-item');
  if (btn && !btn.contains(e.relatedTarget)) SFX.play('hover');
});

// Clicking a button should not steal keyboard focus from the shortcuts.
document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

let searchFrame = 0;
$('search-input').addEventListener('input', () => {
  cancelAnimationFrame(searchFrame); // several keys in one frame = one search
  searchFrame = requestAnimationFrame(() => {
    applyFilter();
    scroller.scrollTop = 0;
    renderLibrary();
  });
});

scroller.addEventListener('scroll', requestRender, { passive: true });
new ResizeObserver(requestRender).observe(scroller);

// Stop animating while the window is out of sight.
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('asleep', document.hidden);
});

document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { hideMenu(); closeModal(); }
  if (e.target.tagName === 'INPUT' || !$('modal').classList.contains('hidden')) {
    if (e.code === 'Escape') e.target.blur();
    return;
  }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) togglePlay(); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); nextTrack(); }
  else if (e.code === 'ArrowLeft') { e.preventDefault(); prevTrack(); }
  else if (e.code === 'Escape') clearSelection();
  else if (e.code === 'KeyA' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); selectAll(true); }
});

// ── Helpers ─────────────────────────────────────────────
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let toastTimer = null;
function toast(message) {
  const box = $('toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 1800);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function formatTime(s) {
  if (!Number.isFinite(s) || s <= 0) return '0:00';
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

// ── Start ───────────────────────────────────────────────
async function init() {
  const savedVolume = parseFloat(localStorage.getItem('puroro.volume'));
  setVolume(Number.isFinite(savedVolume) ? savedVolume : 0.8);
  $('btn-sfx').classList.toggle('active', SFX.enabled);
  SFX.play('hello');

  playlists = (await window.puroro.getPlaylists()) || [];
  $('folder-name').textContent = 'Scanning…';
  const result = await window.puroro.loadLibrary();
  if (result) setLibrary(result);
  else {
    $('folder-name').textContent = 'No folder yet';
    renderLibrary();
    renderPlaylists();
    $('overlay-welcome').classList.remove('hidden');
  }
}

init();
