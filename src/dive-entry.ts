// Keep the original workshop and renderer comparison bookmarks on their saved origin.
const options = new URLSearchParams(location.search)
if (options.get('mode') === 'contract' || options.has('renderer')) {
  location.replace('./cast.html' + location.search + location.hash)
} else {
  try {
    await import('./dive-scene.js')
  } catch (error) {
    console.error(error)
    document.getElementById('dive-phase')!.textContent = 'Dive unavailable'
    document.getElementById('dive-hint')!.textContent = 'The dive engine could not load. Reload to try again.'
    const retry = document.getElementById('dive-retry') as HTMLButtonElement
    retry.hidden = false
    retry.onclick = () => location.reload()
  }
}
