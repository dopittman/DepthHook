const options = new URLSearchParams(location.search)
if (options.has('renderer') && options.get('mode') !== 'contract') {
  location.replace('./cast.html' + location.search + location.hash)
} else {
  const practice = options.get('mode') === 'practice'
  document.getElementById('survey-panel')!.hidden = practice
  document.getElementById('dive-station')!.hidden = !practice
  if (practice) {
    const link = document.getElementById('mode-link') as HTMLAnchorElement
    link.href = './?mode=contract'
    link.textContent = 'Workshop ↗'
  }
  try {
    await import('./dive-scene.js')
  } catch (error) {
    console.error(error)
    document.getElementById('survey-panel')!.hidden = true
    document.getElementById('dive-station')!.hidden = false
    document.getElementById('dive-phase')!.textContent = 'Dive unavailable'
    document.getElementById('dive-hint')!.textContent = 'The dive engine could not load. Reload to try again.'
    const retry = document.getElementById('dive-retry') as HTMLButtonElement
    retry.hidden = false
    retry.onclick = () => location.reload()
  }
}
