/* /request/: shows up to three Launch List tools that match what the person types, before they send anything. Nothing typed leaves the browser. */
import { suggest } from './free-setup.js?v=91bad954e9';
import { accessLabel } from './facts.js?v=3513624924';

const form = document.getElementById('form');
const box = document.getElementById('suggest');
if (form && box) {
  const list = box.querySelector('ul');
  const render = () => {
    const task = form.elements.task.value;
    const found = suggest(task, { noCard: form.elements.no_card.checked, runsLocally: form.elements.runs_locally.checked, audience: form.elements.audience.value });
    box.hidden = task.trim().length < 4;
    list.textContent = '';
    box.querySelector('.sg-none').hidden = found.length > 0;
    for (const t of found) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `/tool/${t.slug}/`; a.textContent = t.name;
      const p = document.createElement('span');
      p.textContent = ` ${accessLabel(t.facts) || 'Not confirmed'}. ${t.description}`;
      li.append(a, p);
      list.append(li);
    }
  };
  let timer;
  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 150); });
}
