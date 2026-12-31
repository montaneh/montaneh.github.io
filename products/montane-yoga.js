const stage = document.querySelector('.stage');
const videos = [...stage.querySelectorAll('video')];
const choices = [...document.querySelectorAll('.choice')];
const start = stage.querySelector('.start');
const error = stage.querySelector('.error');
let current = videos[0];

function showCover() {
  current.controls = false;
  start.hidden = false;
}
function play() {
  const selected = current;
  error.hidden = start.hidden = true;
  selected.controls = true;
  if (selected.error) selected.load();
  selected.play().catch(err => {
    if (current !== selected || err.name === 'AbortError') return;
    // Leave native controls available when the browser blocks scripted playback.
    error.hidden = !selected.error;
  });
}

videos.forEach((video,index) => {
  video.addEventListener('play', () => {
    if (video !== current) return video.pause();
    start.hidden = true;
    for (const other of videos) if (other !== video) other.pause();
  });
  video.addEventListener('ended', () => {
    if (video === current) showCover();
  });
  video.addEventListener('error', () => {
    if (video === current) error.hidden = false;
  });
  choices[index].addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (video !== current) {
      current.pause();
      current.hidden = true;
      current = video;
      current.hidden = false;
      for (const choice of choices) choice.removeAttribute('aria-current');
      choices[index].setAttribute('aria-current','true');
      start.querySelector('small').textContent = choices[index].querySelector('time').textContent;
    }
    if (current.paused) play();
    else current.pause();
    const bounds = stage.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > innerHeight) stage.scrollIntoView({block:'center'});
    current.focus({preventScroll:true});
  });
});

showCover();
start.addEventListener('click', () => {
  play();
  current.focus({preventScroll:true});
});
window.addEventListener('pagehide', () => current.pause());

const photo = document.querySelector('.album dialog');
if (photo.showModal) {
  for (const link of document.querySelectorAll('.prints a')) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      photo.querySelector('img').src = link.href;
      photo.querySelector('#caption').textContent = link.querySelector('img').alt;
      photo.showModal();
    });
  }
  photo.addEventListener('click', event => {
    if (event.target === photo) photo.close();
  });
}
