import { useRef } from 'react'
import { useRoute } from '../useRoute'
import { Symbol } from './Symbol'

const icon = (shape: React.ReactNode) => <svg className="symbol" viewBox="0 0 48 48" aria-hidden="true">{shape}</svg>

/** The parts of the hub. Give a planned one an `href` when it is built. */
const FEATURES: { name: string; icon: React.ReactNode; href?: string }[] = [
  { name: 'Work orders', icon: icon(<><circle cx="24" cy="24" r="17" /><path d="M24 13v11l8 6" /></>), href: '#jobs' },
  // An electric motor, a coupling and a pump, to ISO 1219-1.
  { name: 'Test Bench Simulator', icon: icon(<><circle cx="12" cy="24" r="9.5" /><circle cx="37" cy="24" r="9.5" /><path d="M8 28.5v-9l4 5 4-5v9M21.5 24h6M23 20v8M26 20v8M37 5v9.5M37 33.5V43" strokeWidth="1.9" /><path className="solid" d="M37 14.5l4.5 7h-9z" /></>), href: '#bench' },
  // A pressure gauge, to ISO 1219-1.
  { name: 'Statistics', icon: icon(<><circle cx="24" cy="20" r="15" /><path d="M24 35v11M31 27L18 14" /><path className="solid" d="M15 11l8 3-5 5z" /></>), href: '#stats' },
  { name: 'PVG builds', icon: <Symbol of="valve" /> },
]

function Features({ onPick }: { onPick?: () => void }) {
  const view = useRoute().view
  const here = view === 'bench' ? '#bench' : view === 'stats' || view.endsWith('test') ? '#stats' : '#jobs'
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
