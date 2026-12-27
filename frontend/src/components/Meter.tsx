import type { CSSProperties } from 'react'

/** Полоска готовности. Само число всегда написано рядом словами. */
const Meter = ({ done, total }: { done: number; total: number }) => (
  <div className={done === total ? 'meter full' : 'meter'}>
    <i style={{ '--done': `${total ? (done / total) * 100 : 0}%` } as CSSProperties} />
  </div>
)
export default Meter
