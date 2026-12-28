// Ставит тему до первой отрисовки, чтобы тёмный сайт не мигал белым. Дальше темой занимается src/lib/theme.ts
;(function () {
  var theme
  try {
    theme = JSON.parse(localStorage.getItem('uniscout.theme'))
  } catch (e) {
    // память браузера недоступна: берём системную тему
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1b110b' : '#38261b'
})()
