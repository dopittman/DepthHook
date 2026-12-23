// Keep the original workshop and renderer comparison bookmarks on their saved origin.
const options = new URLSearchParams(location.search)
if (options.get('mode') === 'contract' || options.has('renderer')) {
  location.replace('./cast.html' + location.search + location.hash)
} else {
  await import('./dive-scene.js')
}
