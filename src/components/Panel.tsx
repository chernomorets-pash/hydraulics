import { useRef } from 'react'
import { useRoute } from '../useRoute'
import { Symbol } from './Symbol'

const icon = (shape: React.ReactNode) => <svg className="symbol" viewBox="0 0 48 48" aria-hidden="true">{shape}</svg>

/** The parts of the hub. Give a planned one an `href` when it is built. */
const FEATURES: { name: string; icon: React.ReactNode; href?: string }[] = [
  { name: 'Work orders', icon: icon(<><circle cx="24" cy="24" r="17" /><path d="M24 13v11l8 6" /></>), href: '#jobs' },
  { name: 'Test Bench Simulator', icon: icon(<><circle cx="24" cy="24" r="17" /><path d="M24 24l8-9M12 30h3M33 30h3M13 19l3 1M24 11v3" /><circle className="solid" cx="24" cy="24" r="3" /></>), href: '#bench' },
  { name: 'PVG builds', icon: <Symbol of="valve" /> },
  { name: 'Statistics', icon: icon(<path d="M6 41h36M12 41V27h6v14M22 41V17h6v24M32 41V8h6v33" />) },
]

function Features({ onPick }: { onPick?: () => void }) {
  const here = useRoute().view === 'bench' ? '#bench' : '#jobs'
  return (
    <ul>
      {FEATURES.map((f) => (
        <li key={f.name}>
          {f.href
            ? <a href={f.href} aria-current={f.href === here ? 'true' : undefined} onClick={onPick}>{f.icon}<span>{f.name}</span></a>
            : <span className="planned">{f.icon}<span>{f.name}<small>Planned</small></span></span>}
        </li>
      ))}
    </ul>
  )
}

/** Always in view on a wide screen. */
export const SidePanel = () => <aside className="panel" aria-label="Hub"><Features /></aside>

/** On a phone the same panel slides over the page from a menu button. */
export function MenuButton() {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current?.close()
  return (
    <>
      <button className="menu" aria-label="Open menu" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
      </button>
      {/* A press on the dialog itself, not its content, is a press on the backdrop. */}
      <dialog ref={dialog} className="drawer" aria-label="Hub" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="panel">
          <h2>Hydraulic hub</h2>
          <Features onPick={close} />
          <button className="ink" onClick={close}>Close</button>
        </div>
      </dialog>
    </>
  )
}
