import { decodeProfile, type Profile } from './contract.js'
import { createProfileStore } from './profile-store.js'

export function mountSaveFiles(host: HTMLElement, store: ReturnType<typeof createProfileStore>, loaded: () => void) {
  host.innerHTML = `<summary>Save files</summary><button type="button" data-export>Export save</button>
    <button type="button" data-original>Export pre-import backup</button>
    <label>Import a save <input type="file" accept=".json,application/json" data-import></label>
    <p role="status" data-status></p><div data-confirmation hidden>
    <button type="button" data-apply>Replace local progress</button><button type="button" data-cancel>Cancel</button></div>`
  const find = <T extends HTMLElement>(attribute: string) => host.querySelector<T>('[data-' + attribute + ']')!
  const status = find('status'), confirmation = find('confirmation'), file = find<HTMLInputElement>('import')
  const download = find<HTMLButtonElement>('export')
  let staged: Profile | undefined, revision: number | undefined, locked = false
  let selection = 0
  function reset() { selection++; staged = undefined; file.value = ''; confirmation.hidden = true }
  async function exportSave(previous: boolean) {
    try {
      const saved = previous ? await store.beforeImport() : await store.exportFile()
      const url = URL.createObjectURL(new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = previous ? 'gravehook-before-import.json' : 'gravehook-save.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      status.textContent = 'Save exported.'
    } catch (error) { status.textContent = String(error) }
  }
  download.onclick = () => exportSave(false)
  find('original').onclick = () => exportSave(true)
  file.onchange = async () => {
    const selected = file.files?.[0]
    const request = ++selection
    staged = undefined
    confirmation.hidden = true
    if (!selected) return
    try {
      const contents: unknown = JSON.parse(await selected.text())
      const candidate = decodeProfile(contents)
      const loadedRevision = await store.currentRevision()
      if (selection !== request) return
      revision = loadedRevision
      staged = candidate
      status.textContent = 'Import ' + candidate.banked.length + ' banked hauls? The current profile will be kept as a backup.'
      confirmation.hidden = false
    } catch (error) { if (selection === request) { reset(); status.textContent = 'Import failed. ' + String(error) } }
  }
  find('cancel').onclick = () => { reset(); status.textContent = 'Import cancelled.' }
  find('apply').onclick = async () => {
    if (locked || !staged) return
    locked = true
    try {
      await store.importFile(staged, revision)
      reset()
      loaded()
      status.textContent = 'Imported save restored.'
    } catch (error) { reset(); status.textContent = 'Import failed. ' + String(error) }
    finally { locked = false }
  }
  return (view: string, blocked: boolean, failed: boolean) => {
    host.hidden = view !== 'workshop' && !failed
    download.disabled = file.disabled = blocked && !failed
    if (host.hidden) reset()
  }
}
