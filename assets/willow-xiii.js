// One soundtrack for the cover, reader and studio. Independent of the chapter lifecycle.
(() => {
  if (document.getElementById('willow-sound')) return;
  const track = new URL(document.currentScript.dataset.track, document.baseURI);
  const key = document.currentScript.dataset.preference;
  const focus = document.currentScript.audioFocus;
  const media = new Set();
  let interrupted = false, resumeTimer;
  const song = new Audio();
  song.loop = true;
  song.preload = 'none';
  song.volume = .22;
  let muted = false, pending = false, request = 0, gain, context;
  try { muted = localStorage.getItem(key) === '1'; } catch {}
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'willow-sound';
  button.dataset.siteSound = '';
  button.setAttribute('data-page-interactive', '');
  button.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 9h4l5-4v14l-5-4H3z"/>
    <path class="interrupted" d="M16 7v10m4-10v10"/>
    <path class="waves" d="M15.5 9a4.5 4.5 0 0 1 0 6M18.4 6.1a8.4 8.4 0 0 1 0 11.8"/>
    <path class="quiet" d="m16 10 5 5m0-5-5 5"/>
  </svg>`;
  const style = document.createElement('style');
  style.textContent = `
    #willow-sound { flex:none; cursor:pointer }
    #willow-sound[aria-pressed=true] .quiet,#willow-sound[aria-pressed=false] .waves {display:none}
    #willow-sound[data-interrupted] .waves,#willow-sound:not([data-interrupted]) .interrupted {display:none}
    #willow-sound svg {display:block; pointer-events:none}
    #top #willow-sound {width:40px; height:40px; color:inherit}
    .os-top #willow-sound {min-width:2.35em}
    .os-top #willow-sound:focus-visible {color:var(--paper); background:var(--text)}
    .drawer-head #willow-sound,.dw-head #willow-sound {margin-left:auto; font-size:16px}
    .life-drawer #willow-sound {margin-left:auto; margin-right:8px}
    #willow-sound[data-corner] {
      position:fixed; z-index:10001; top:max(8px,env(safe-area-inset-top)); right:max(10px,env(safe-area-inset-right));
      color:#302a26; background:#fcf6ebed; border-radius:5px;
    }
    @media(hover:hover) and (pointer:fine) {
      #top:not(:hover):not(:focus-within) #willow-sound,
      #willow-sound[data-corner]:not(:hover):not(:focus-visible) {opacity:0}
    }
    @media(prefers-reduced-motion:no-preference) {
      #top #willow-sound,#willow-sound[data-corner] {transition:opacity .2s ease}
    }
    @media(max-width:460px) {
      .topbar #willow-sound {width:34px}
      .topbar #willow-sound svg {width:18px}
      .topbar .wordmark svg {display:none}
    }
    @media(max-width:368px) {
      .topbar .wordmark span {display:none}
      .topbar .wordmark svg {display:block; width:19px}
      html[data-workspace] .topbar .wordmark {padding-inline:4px}
      html[data-workspace] .brand-links button {padding-inline:5px}
      html[data-workspace] body .topbar {padding-inline:5px}
      .os-top [data-desktop-home] svg { display:none }
    }
  `;
  document.head.append(style);


  function label() {
    const zh = document.documentElement.lang.startsWith('zh');
    // The switch controls the visitor's preference, even before autoplay is allowed.
    const on = !muted;
    const waiting = on && (song.paused || (context && context.state !== 'running'));
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', zh ? '背景音乐' : 'Background music');
    const action = zh ? (on ? '关闭背景音乐' : '开启背景音乐') : (on ? 'Mute background music' : 'Enable background music');
    button.toggleAttribute('data-interrupted', on && interrupted);
    const hint = interrupted
      ? (zh ? '其他音视频播放期间，背景音乐已暂停' : 'Background music is paused during other playback.')
      : zh ? '声音已开启，轻触页面开始播放' : 'Sound is on. Tap the page to start playback.';
    button.title = waiting ? hint + ' · ' + action : action;
    button.setAttribute('aria-description', waiting ? hint : action);
  }
  function pause() {
    request++;
    pending = false;
    song.pause();
    label();
  }
  function play() {
    if (muted || interrupted || document.hidden || pending || !song.paused) return;
    // On iOS the media element ignores volume. Use a gain node to keep the same level.
    if (!gain && song.volume === 1) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        context = new AudioCtx();
        context.addEventListener('statechange', label);
        gain = context.createGain();
        gain.gain.value = .22;
        context.createMediaElementSource(song).connect(gain).connect(context.destination);
      }
    }
    if (context && context.state !== 'running') context.resume().catch(()=>{});
    if (!song.src) song.src = track.href;
    const id = ++request;
    pending = true;
    label();
    song.play().catch(() => {
      // A blocked autoplay is retried by the first real interaction.
      if (id === request) song.pause();
    }).finally(() => {
      if (id === request) { pending = false; label(); }
    });
  }
  function setMuted(value) {
    muted = value;
    if (muted) {
      pause();
    } else {
      label();
      play();
    }
  }
  button.addEventListener('click', () => {
    setMuted(!muted);
    try { localStorage.setItem(key, muted ? '1' : '0'); } catch {}
  });
  song.addEventListener('pause', label);
  song.addEventListener('playing', label);
  song.addEventListener('error', () => { pending = false; song.pause(); song.removeAttribute('src'); label(); });
  window.addEventListener('storage', e => { if (e.key === key) setMuted(e.newValue === '1'); });
  function unlock(e) {
    if (!e.isTrusted || button.contains(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.type === 'keydown' && (e.repeat || ['Tab','Shift','Control','Alt','Meta','Escape'].includes(e.key))) return;
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    if (context && context.state !== 'running' && !muted) context.resume().catch(()=>{});
    play();
  }
  for (const event of ['click','keydown','pointerdown','pointerup','touchend']) document.addEventListener(event, unlock, true);
  // Keep the current playhead through tab switches and the back-forward cache.
  function visibility() {
    if (document.hidden) pause();
    else play();
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pageshow', e => { if (e.persisted) visibility(); });

  // Move the same button into the active toolbar. Its parent owns hover,
  // keyboard focus, sizing and contrast. Playback lives outside those views.
  const find = s => document.querySelector(s);
  function syncPlayback() {
    if (focus?.active || media.size) {
      clearTimeout(resumeTimer);
      resumeTimer = undefined;
      if (interrupted) return;
      interrupted = true;
      pause();
    } else if (interrupted && !resumeTimer) {
      // Bridge short rests and player handoffs without restarting the track.
      resumeTimer = setTimeout(() => {
        resumeTimer = undefined;
        interrupted = false;
        label();
        play();
      }, 500);
    }
  }
  function updateMedia(element) {
    if (!(element instanceof HTMLMediaElement) || element === song) return;
    if (element.isConnected && !element.paused && !element.ended && !element.error) media.add(element);
    else media.delete(element);
    syncPlayback();
  }
  focus?.changed.addEventListener('change', syncPlayback);
  for (const type of ['play','playing','ended','pause','emptied','error']) {
    document.addEventListener(type, event => updateMedia(event.target), true);
  }
  document.querySelectorAll('audio,video').forEach(updateMedia);
  syncPlayback();
  let frame;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }
  function layout() {
    frame = 0;
    const desk = find('#book:not([hidden]) .desk');
    const mode = desk?.dataset.viewing;
    for (const element of media) if (!element.isConnected) updateMedia(element);
    const modal = find('dialog[open]');
    const cover = document.body.classList.contains('is-cover');
    const drawer = find('#chapters:not([inert]) .drawer-head [data-close]');
    let before;
    if (modal) before = modal.querySelector('.dw-head .dw-close');
    else if (drawer) before = drawer;
    else if (cover) before = find('#top #lang');
    else if (mode === 'life') before = desk.querySelector('.life-drawer [data-dismiss]');
    else if (mode === 'computer') before = desk.querySelector('.os-top [data-lang]');
    else if (!mode || mode === 'desk') before = find('.top-actions #language');

    // An OS menu item inherits the same full-height hover treatment as Language.
    button.classList.toggle('icon-control', !before?.matches('.os-top [data-lang]'));
    button.toggleAttribute('data-corner', !before);
    if (before) {
      if (button.nextElementSibling !== before) before.before(button);
    } else {
      const host = modal || document.body;
      if (button.parentNode !== host) host.append(button);
    }
    label();
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.body,{attributes:true,childList:true,attributeFilter:['class']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang','data-workspace','data-section']});
  observer.observe(find('#book'),{subtree:true,childList:true,attributes:true,attributeFilter:['open','inert','data-viewing','hidden']});
  layout();
  play();
})();
