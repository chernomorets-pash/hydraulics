import { createRoot } from 'react-dom/client'
import { App } from './App'
import { benchState, carryBench } from './bench/session'
import './index.css'
import { createBrowserStore } from './storage/browserStore'
import { createClaudeStore } from './storage/claudeStore'
import { keepDrafts, loadDrafts } from './storage/drafts'

const root = createRoot(document.getElementById('root')!)

async function start(carried?: unknown) {
  // A new version of the published page reloads it: carry on where the user was.
  const from = (carried ?? {}) as { hash?: unknown; drafts?: ReturnType<typeof loadDrafts>; bench?: unknown }
  if (typeof from.hash === 'string' && !location.hash) location.hash = from.hash
  if (from.drafts && !Object.keys(loadDrafts()).length) keepDrafts(from.drafts)
  carryBench(from.bench)
  try {
    const store = window.claude ? await createClaudeStore(window.claude) : await createBrowserStore()
    root.render(<App store={store} />)
  } catch (e) {
    root.render(<p className="empty">{e instanceof Error && window.claude ? e.message
      : 'This browser is blocking storage, so the log cannot be saved. Try a normal, non-private window.'}</p>)
  }
}

const hot = window.claude?.hot
hot?.snapshot(() => ({ hash: location.hash, drafts: loadDrafts(), bench: benchState() }))
if (hot?.ready) hot.ready(start)
else void start(hot?.data)
