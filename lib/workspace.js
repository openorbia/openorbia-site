// /workspace/: My Workspace. The visitor's saved tools, their own lists ("My writing tools"), saved AI Finder workflows and recently
// viewed tools. Nothing is stored on OpenOrbia: it all lives on the visitor's device (public/assets/workspace-store.js) and
// public/assets/workspace.js draws it, so this page is the same empty frame for everyone and is not indexed.
import { layout } from './layout.js';
import { asset } from './asset-versions.js';

export function renderWorkspace() {
  const body = `<section class="lboard-hero ws-hero"><span class="badge"><i></i>On this device only · no account</span><h1>My <em>Workspace</em></h1>
<p>Your saved AI tools, your own lists and the workflows you saved from the <a href="/finder/">AI Finder</a>. It is kept in this browser only: OpenOrbia never sees it. To move it to another device, export it and import the file there.</p>
<div class="ws" id="ws">
<section class="ws-sec" aria-labelledby="ws-saved-h"><h2 id="ws-saved-h">Saved tools <span id="ws-saved-n"></span></h2><div id="ws-saved"></div></section>
<section class="ws-sec" aria-labelledby="ws-lists-h"><h2 id="ws-lists-h">My lists</h2><div id="ws-lists"></div>
<form class="ws-new" id="ws-new"><label><span class="sr-only">New list name</span><input name="name" maxlength="40" placeholder="New list, e.g. My writing tools" required></label><button class="btn ghost" type="submit">Add list</button></form></section>
<section class="ws-sec" aria-labelledby="ws-flows-h"><h2 id="ws-flows-h">Saved workflows</h2><div id="ws-flows"></div></section>
<section class="ws-sec" aria-labelledby="ws-recent-h"><h2 id="ws-recent-h">Recently viewed</h2><div id="ws-recent"></div></section>
<section class="ws-sec ws-data" aria-labelledby="ws-data-h"><h2 id="ws-data-h">Your data</h2>
<p><button class="btn ghost" type="button" id="ws-export">Export my workspace</button> <label class="btn ghost ws-import">Import a file<input type="file" id="ws-import" accept="application/json,.json" class="sr-only"></label> <button class="btn ghost" type="button" id="ws-clear">Clear everything</button></p>
<p class="ws-msg" id="ws-msg" role="status" aria-live="polite"></p></section>
</div>
<noscript><p>My Workspace is kept in your browser and needs JavaScript.</p></noscript>
</section>
<script type="module" src="${asset('workspace.js')}"></script>`;
  return layout({
    title: 'My Workspace: your saved AI tools and workflows | OpenOrbia',
    description: 'Your saved AI tools, lists and AI Finder workflows, kept on your own device. No account, nothing sent to OpenOrbia.',
    path: '/workspace/', body, noindex: true,
  });
}

export const workspaceResponse = () => new Response(renderWorkspace(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
