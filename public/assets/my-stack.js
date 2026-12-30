// /my-stack/: "Save to my workspace" copies a shared stack into this device's My Workspace as a list (workspace-store.js).
import { addList, toggleInList, toggleSaved, load } from './workspace-store.js?v=3724f0bf59';

const btn = document.getElementById('ms-save');
if (btn && btn.dataset.slugs) {
  btn.hidden = false;
  btn.addEventListener('click', () => {
    const slugs = btn.dataset.slugs.split(',').filter(Boolean);
    const name = (btn.dataset.name || 'Shared stack').slice(0, 40);
    addList(name);
    const w = load();
    for (const s of slugs) {
      if (!w.saved.includes(s)) toggleSaved(s);
      if (!(w.lists[name] || []).includes(s)) toggleInList(name, s);
    }
    btn.disabled = true;
    btn.textContent = '★ Saved';
    document.getElementById('ms-msg').textContent = `Saved as the list "${name}" in My Workspace.`;
  });
}
