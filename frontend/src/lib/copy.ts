/** Копирует текст в буфер обмена. Встроенные браузеры Telegram и Instagram и сайты без https
 * новый способ не дают, поэтому есть старый: выделить текст в невидимом поле. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const focused = document.activeElement
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position: fixed; opacity: 0; font-size: 16px'
    document.body.append(area)
    area.focus({ preventScroll: true })
    area.setSelectionRange(0, text.length)
    const done = document.execCommand('copy')
    area.remove()
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    return done
  }
}
