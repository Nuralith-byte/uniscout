import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { copyText } from '../lib/copy'
import Icon from './Icon'

/** С icon остаётся один значок: такая кнопка стоит в строке рядом с самим текстом. */
export default function CopyButton({ text, label, icon }: { text: string; label: string; icon?: boolean }) {
  const t = useT()
  const [result, setResult] = useState<'copied' | 'copyFailed' | null>(null)
  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(null), result === 'copied' ? 2000 : 6000)
    return () => clearTimeout(timer)
  }, [result])

  const copy = async () => setResult((await copyText(text)) ? 'copied' : 'copyFailed')
  const mark = <Icon name={result === 'copied' ? 'check' : 'copy'} size={18} />
  const said = result && t.common[result]
  if (icon)
    return (
      <>
        <button type="button" className="icon-btn" aria-label={label} title={label} onClick={copy}>
          {mark}
        </button>
        <span role="status" className={result === 'copyFailed' ? 'note' : 'sr-only'}>
          {said}
        </span>
      </>
    )
  return (
    <button type="button" className="btn quiet" onClick={copy}>
      {mark}
      <span className="swap" aria-live="polite">
        <span className={said ? 'invisible' : undefined}>{label}</span>
        {said && <span>{said}</span>}
      </span>
    </button>
  )
}
