// "Ask AI about OpenOrbia" on the homepage: buttons that open ChatGPT, Claude, Perplexity or Grok in a new tab with a question
// filled in. Two questions, both sending the assistant to OpenOrbia's own pages first, so it answers from them instead of memory:
// - Recommend tools for me: the visitor picks who they are and types what they want to do; the assistant recommends up to 3 tools
//   from the checked list in llms.txt, and nothing outside it.
// - Check OpenOrbia: the assistant reads llms.txt and the How we check page, then explains the site, quoting the pages. This is
//   also the question the buttons carry in the page HTML, so without JavaScript nothing is lost.
// The pure functions are shared with test/ask-ai.test.js.

export const ASSISTANTS = [
  ['ChatGPT', 'https://chatgpt.com/?q='],
  ['Claude', 'https://claude.ai/new?q='],
  ['Perplexity', 'https://www.perplexity.ai/search?q='],
  ['Grok', 'https://grok.com/?q='],
];

// who the visitor is: the key (the Launch List audience it matches), the menu label, and the words in the question ("I'm ...")
export const WHO = [
  ['job', 'Job seeker', 'a job seeker'],
  ['biz', 'Small business', 'running a small business'],
  ['sec', 'Security team', 'on a security team'],
  ['dev', 'Developer', 'a developer'],
  ['research', 'Researcher or writer', 'a researcher or writer'],
  ['creators', 'Creator or marketer', 'a creator or marketer'],
];
export const TASK_MAX = 120;
const SITE = 'https://www.openorbia.com';

export const aboutPrompt = () => `Read ${SITE}/llms.txt and ${SITE}/how-we-check/ first, then answer from those pages:
1. What is OpenOrbia and who is it for?
2. How does it check that each AI tool is really free (official sources, "Not confirmed", the catch)?
3. How does Launch Week voting work (${SITE}/how-voting-works/), and can anyone pay for a listing, a rank or votes?
Quote the pages, and say clearly when something isn't stated there.`;

// the visitor's own words: one line, at most TASK_MAX characters, without a trailing full stop
export const cleanTask = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, TASK_MAX).replace(/[.!?\s]+$/, '');

export function findPrompt(who, task) {
  const w = WHO.find(([k]) => k === who);
  const t = cleanTask(task);
  return `${w ? `I'm ${w[2]}. ` : ''}${t ? `I want help with: ${t}.` : 'I want free AI tools that fit my work.'}
Read OpenOrbia's checked list of free AI tools at ${SITE}/llms.txt and recommend up to 3 tools from that list only. For each one:
- what it does for me
- the catch
- whether it needs a GPU, a paid API key or a card
- the first step to try it, and its OpenOrbia page (${SITE}/tool/<slug>/)
If nothing on the list fits, say so instead of suggesting tools that aren't on it.`;
}

export const askHref = (base, prompt) => base + encodeURIComponent(prompt);

if (typeof document !== 'undefined') {
  const box = document.getElementById('askai-tools');
  const who = document.getElementById('askai-who');
  const task = document.getElementById('askai-task');
  const shown = document.getElementById('askai-q');
  const links = [...document.querySelectorAll('.askai-links a[data-ai]')];
  const modes = [...document.querySelectorAll('.askai-mode button[data-mode]')];
  if (box && who && task && shown && links.length) {
    let mode = 'find';
    const update = () => {
      const prompt = mode === 'find' ? findPrompt(who.value, task.value) : aboutPrompt();
      for (const a of links) {
        const base = ASSISTANTS.find(([name]) => name === a.dataset.ai);
        if (base) a.href = askHref(base[1], prompt);
      }
      shown.textContent = prompt;
      for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
      document.getElementById('askai-fields').hidden = mode !== 'find';
    };
    for (const b of modes) b.addEventListener('click', () => { mode = b.dataset.mode; update(); });
    who.addEventListener('change', update);
    task.addEventListener('input', update);
    box.hidden = false;
    update();
  }
}
