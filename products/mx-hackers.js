const hero = document.querySelector('.hero');
const flip = hero.querySelector('.flip');
const sides = hero.querySelector('.sides');

function selectSide(face) {
  hero.dataset.face = face;
  for (const panel of hero.querySelectorAll('[data-copy]')) panel.hidden = panel.dataset.copy !== face;
  for (const button of sides.children) button.setAttribute('aria-pressed', button.dataset.side === face);
}
flip.disabled = false;
sides.hidden = false;
flip.addEventListener('click', () => selectSide(hero.dataset.face === 'A' ? 'B' : 'A'));
for (const button of sides.children) button.addEventListener('click', () => selectSide(button.dataset.side));

// Without JavaScript the complete list of prompts stays readable.
const topics = document.querySelector('.topics');
const controls = document.querySelector('.controls');
const questions = [...document.querySelectorAll('.topic p')];
const groups = [...document.querySelectorAll('.topic')];
const email = controls.querySelector('a');
const base = email.href;
const zh = document.documentElement.lang.startsWith('zh');
let index = 0;

function selectQuestion(n) {
  index = (n + questions.length) % questions.length;
  const question = questions[index];
  questions.forEach(p => p.hidden = p !== question);
  groups.forEach((group,i) => {
    group.hidden = group !== question.parentElement;
    topics.children[i].setAttribute('aria-pressed', !group.hidden);
  });
  controls.querySelector('span').textContent = String(index + 1).padStart(2,'0') + ' / ' + questions.length;
  const opening = zh ? 'Montane 你好，\n\n我想来 MX 骇客志聊聊这个问题\n' : 'Hi Montane,\n\nI’d love to talk about this question on MX Hackers.\n';
  email.href = base + '&body=' + encodeURIComponent(opening + question.textContent + '\n\n');
}

groups.forEach((group,i) => topics.children[i].addEventListener('click', () => {
  selectQuestion(questions.indexOf(group.querySelector('p')));
}));
for (const button of controls.querySelectorAll('button')) {
  button.addEventListener('click', () => selectQuestion(index + Number(button.dataset.step)));
}
selectQuestion(0);
topics.hidden = controls.hidden = false;

const letter = document.querySelector('#letter');
const language = document.querySelector('nav [lang]');
function followHash() {
  if (location.hash === '#letter') letter.open = true;
  language.hash = location.hash;
}
window.addEventListener('hashchange', followHash);
followHash();
