function connect(selector, targets, activate) {
  const buttons = document.querySelectorAll(selector);
  const panels = document.querySelectorAll(targets);
  buttons.forEach((button, index) => button.addEventListener('click', () => {
    buttons.forEach((item, i) => item.setAttribute('aria-pressed', i === index));
    panels.forEach((item, i) => activate(item, i === index));
  }));
}
connect('.tour button', '.scene', (scene, active) => { scene.inert = !active; });
connect('.switch button', 'figure', (figure, active) => { figure.hidden = !active; });

const copy = document.querySelector('.terminal button');
const label = copy.textContent;
copy.addEventListener('click', async () => {
  const code = document.querySelector('pre');
  try {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = copy.dataset.done;
    setTimeout(() => { copy.textContent = label; }, 1800);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }
});
