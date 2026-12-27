/** Адреса приходят из базы. Пропускаем только обычные сайты: javascript: в ссылке запустил бы чужой код. */
export function safeUrl(url: string | null | undefined): string | null {
  try {
    const { protocol, href } = new URL(url ?? '')
    return protocol === 'https:' || protocol === 'http:' ? href : null
  } catch {
    return null
  }
}

/** Подписи источников: чей это сайт. Вторая страница того же сайта получает номер. */
export function siteNames(urls: string[]): string[] {
  const names = urls.map((url) => new URL(url).hostname.replace(/^www\./, ''))
  return names.map((name, i) => {
    const before = names.slice(0, i).filter((other) => other === name).length
    return before ? `${name} (${before + 1})` : name
  })
}
