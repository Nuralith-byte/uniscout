import type { HtmlTagDescriptor, Plugin } from 'vite'

export interface SiteEnv {
  VITE_API_URL?: string // адрес сервера с данными
  VITE_SITE?: string // test — тестовый сайт, docs/12-test-site.md
}

/** Правила для браузера: чужой скрипт, даже если он попал на страницу, не запустится и ничего не отправит. */
export function policy(api = ''): string {
  if (api && !/^https?:\/\//.test(api)) {
    throw new Error(`VITE_API_URL должен быть полным адресом, например https://uniscout-api.onrender.com, а там «${api}»`)
  }
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${api && ` ${new URL(api).origin}`}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

/** Что добавить в <head> готового сайта. files — файлы, которые получились при сборке. */
export function headTags(env: SiteEnv, files: string[]): HtmlTagDescriptor[] {
  const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'meta', attrs, injectTo: 'head-prepend' })
  return [
    // Первой строкой: правила действуют только на то, что написано после них
    meta({ 'http-equiv': 'Content-Security-Policy', content: policy(env.VITE_API_URL) }),
    ...(env.VITE_SITE === 'test' ? [meta({ name: 'robots', content: 'noindex, nofollow' })] : []),
    // Без этого браузер узнаёт о шрифте, только когда прочитает стили, и текст перерисовывается на глазах
    ...files
      .filter((file) => /commissioner-(cyrillic|latin)-flar-normal.*\.woff2$/.test(file))
      .map((file): HtmlTagDescriptor => ({
        tag: 'link',
        attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${file}`, crossorigin: '' },
        injectTo: 'head',
      })),
  ]
}

/** Только для сборки: во время разработки Vite сам вставляет в страницу свои скрипты. */
export const siteHead = (env: SiteEnv): Plugin => ({
  name: 'site-head',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle }) => headTags(env, Object.keys(bundle ?? {})),
  },
})
