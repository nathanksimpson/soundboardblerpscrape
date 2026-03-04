/**
 * ui-renderer.js — Render sound grid, tile states (idle/hover/playing/error), bind events.
 * Uses textContent only (no innerHTML) for XSS safety.
 */

function escapeText(str) {
  if (str == null) return '';
  return String(str);
}

function renderTile(sound, state, index, reorderMode) {
  const stateClass = state === 'playing' ? 'tile--playing' : state === 'error' ? 'tile--error' : 'tile--idle';
  const reorderClass = reorderMode ? ' tile--reorder' : '';
  const title = escapeText(sound.title);
  const color = sound.color || '#4a9eff';
  const hasImage = sound.imageUrl && sound.imageUrl.trim();
  const bgStyle = hasImage
    ? `background-image:url(${escapeText(sound.imageUrl)}); background-size:cover; background-color:${escapeText(color)};`
    : `background-color:${escapeText(color)};`;

  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'tile ' + stateClass + reorderClass;
  el.dataset.soundId = sound.id;
  el.dataset.index = String(index);
  el.style.cssText = bgStyle;
  el.setAttribute('aria-label', reorderMode ? 'Drag to reorder: ' + title : 'Play ' + title);
  if (reorderMode) el.setAttribute('draggable', 'true');

  if (reorderMode) {
    const grip = document.createElement('span');
    grip.className = 'tile__grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.textContent = '\u22EE';
    el.appendChild(grip);
  }

  const label = document.createElement('span');
  label.className = 'tile__label';
  label.textContent = title;
  el.appendChild(label);

  if (state === 'playing') {
    const icon = document.createElement('span');
    icon.className = 'tile__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '\u25B6';
    el.appendChild(icon);
  }
  if (state === 'error') {
    const err = document.createElement('span');
    err.className = 'tile__error';
    err.textContent = '!';
    el.appendChild(err);
  }

  return el;
}

function renderGrid(container, sounds, playState, errorIds, onPlay, onEdit, reorderMode, onReorder) {
  if (!container) return;
  container.textContent = '';
  if (!Array.isArray(sounds) || sounds.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-message';
    empty.textContent = 'No sounds. Add a sound or import a board.';
    container.appendChild(empty);
    return;
  }

  const reorder = !!reorderMode && typeof onReorder === 'function';

  sounds.forEach((s, i) => {
    const state = playState === s.id ? 'playing' : (errorIds && errorIds.has(s.id)) ? 'error' : 'idle';
    const tile = renderTile(s, state, i, reorder);
    tile.addEventListener('click', (e) => {
      e.preventDefault();
      if (reorder) return;
      if (onPlay) onPlay(s);
    });
    if (onEdit) {
      tile.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        onEdit(s);
      });
    }
    if (reorder) {
      tile.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', s.id);
        e.dataTransfer.effectAllowed = 'move';
        tile.classList.add('tile--dragging');
      });
      tile.addEventListener('dragend', () => {
        tile.classList.remove('tile--dragging');
        container.querySelectorAll('.tile--drag-over').forEach((t) => t.classList.remove('tile--drag-over'));
      });
      tile.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        tile.classList.add('tile--drag-over');
      });
      tile.addEventListener('dragleave', () => {
        tile.classList.remove('tile--drag-over');
      });
      tile.addEventListener('drop', (e) => {
        e.preventDefault();
        tile.classList.remove('tile--drag-over');
        const soundId = e.dataTransfer.getData('text/plain');
        if (!soundId) return;
        const fromIndex = sounds.findIndex((x) => x.id === soundId);
        const toIndex = parseInt(tile.dataset.index, 10);
        if (fromIndex === -1 || toIndex < 0 || fromIndex === toIndex) return;
        onReorder(fromIndex, toIndex);
      });
    }
    container.appendChild(tile);
  });
}

function updateTileState(container, soundId, state) {
  const tile = container && container.querySelector('[data-sound-id="' + escapeText(soundId) + '"]');
  if (!tile) return;
  tile.classList.remove('tile--idle', 'tile--playing', 'tile--error');
  tile.classList.add(state === 'playing' ? 'tile--playing' : state === 'error' ? 'tile--error' : 'tile--idle');
  const icon = tile.querySelector('.tile__icon');
  const err = tile.querySelector('.tile__error');
  if (state === 'playing' && !icon) {
    const i = document.createElement('span');
    i.className = 'tile__icon';
    i.setAttribute('aria-hidden', 'true');
    i.textContent = '\u25B6';
    tile.appendChild(i);
  }
  if (state !== 'playing' && icon) icon.remove();
  if (state === 'error' && !err) {
    const e = document.createElement('span');
    e.className = 'tile__error';
    e.textContent = '!';
    tile.appendChild(e);
  }
  if (state !== 'error' && err) err.remove();
}

window.SoundboardUIRenderer = {
  renderGrid,
  updateTileState,
  escapeText
};
