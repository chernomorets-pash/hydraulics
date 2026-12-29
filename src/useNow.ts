import { useEffect, useState } from 'react'

/** The current time, moving every second while `ticking`. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const update = () => setNow(Date.now())
    update()
    if (!ticking) return
    const timer = setInterval(update, 1000)
    // Phones freeze timers in the background: catch up at once on return.
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [ticking])
  return now
}
