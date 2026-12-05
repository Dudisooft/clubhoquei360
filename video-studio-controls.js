import {fmt} from './stats-model.js';

// Playback controls adapted from Antigravity's Video Studio. Media time is
// independent of the match analysis clock and stays on this device.
export function mountVideoPlaybackControls(container, video) {
  container.innerHTML = `<button type="button" data-video-step="-5">−5 s de vídeo</button>
    <button type="button" data-video-step="5">+5 s de vídeo</button>
    <label>Velocitat <select aria-label="Velocitat del vídeo">
      <option value="0.5">0,5×</option><option value="0.75">0,75×</option>
      <option value="1" selected>1×</option><option value="1.25">1,25×</option>
      <option value="1.5">1,5×</option><option value="2">2×</option>
    </select></label>`;
  const speed = container.querySelector('select');
  container.onclick = event => {
    const step = event.target.closest('button[data-video-step]');
    if (!step || !Number.isFinite(video.duration)) return;
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + Number(step.dataset.videoStep)));
  };
  speed.onchange = () => { video.playbackRate = Number(speed.value); };
  video.addEventListener('loadedmetadata', () => {
    container.hidden = !Number.isFinite(video.duration);
    video.playbackRate = Number(speed.value);
  });
  video.addEventListener('emptied', () => { container.hidden = true; });
}

export function renderVideoBookmarks(list, bookmarks, {canEdit, jumpTo, removeAt}) {
  const document = list.ownerDocument;
  list.replaceChildren(...bookmarks.map(({period,ms},index) => {
    const item = document.createElement('li');
    const label = 'P'+period+' · '+fmt(ms)+(ms%1000?','+String(ms%1000).padStart(3,'0'):'');
    const jump = document.createElement('button');
    const remove = document.createElement('button');
    jump.type = remove.type = 'button';
    jump.textContent = label;
    remove.textContent = 'Retira el marcador';
    remove.setAttribute('aria-label','Retira el marcador '+label);
    jump.disabled = remove.disabled = !canEdit;
    jump.onclick = () => jumpTo(period,ms);
    remove.onclick = () => removeAt(index);
    item.append(jump,' ',remove);
    return item;
  }));
}
