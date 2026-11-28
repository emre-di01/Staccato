import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { plugin, app, share, fs } = vi.hoisted(() => ({
  plugin: { drucken: vi.fn(async () => {}), speichern: vi.fn(async () => {}), meldung: vi.fn() },
  app: { listener: {}, addListener: vi.fn((n, f) => { app.listener[n] = f }), minimizeApp: vi.fn() },
  share: { share: vi.fn(async () => {}) },
  fs: { writeFile: vi.fn(async ({ path }) => ({ uri: `file:///cache/${path}` })) },
}))
vi.mock('@capacitor/core', () => ({ registerPlugin: () => plugin, Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }))
vi.mock('@capacitor/app', () => ({ App: app }))
vi.mock('@capacitor/share', () => ({ Share: share }))
vi.mock('@capacitor/filesystem', () => ({ Filesystem: fs, Directory: { Cache: 'CACHE' } }))
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: { addListener: vi.fn(async () => ({ remove() {} })) } }))

const { fensterErsatz, interneAdresse, starte } = await import('../nativ')

describe('Druckansicht statt neuem Fenster', () => {
  it('druckt genau einmal, auch bei document.close() und print()', () => {
    const drucke = vi.fn()
    const f = fensterErsatz(vi.fn(), drucke)
    f.document.write('<p>a</p>'); f.document.write('<p>b</p>')
    f.document.close(); f.print()
    expect(drucke).toHaveBeenCalledTimes(1)
    expect(drucke).toHaveBeenCalledWith('<p>a</p><p>b</p>')
  })
  it('vorab geöffnetes Fenster führt später zur Datei, ohne zu drucken', () => {
    const oeffne = vi.fn(), drucke = vi.fn()
    const f = fensterErsatz(oeffne, drucke)
    f.location = 'https://api.401dev.de/datei.pdf'
    f.location.href = 'https://api.401dev.de/zwei.pdf'
    f.close()
    expect(oeffne.mock.calls).toEqual([['https://api.401dev.de/datei.pdf'], ['https://api.401dev.de/zwei.pdf']])
    expect(drucke).not.toHaveBeenCalled()
  })
})

it('nur Adressen der App gelten als intern', () => {
  const host = 'app.staccato-music.de'
  expect(interneAdresse('https://app.staccato-music.de/session/AB12CD?ci=x', host)).toBe('/session/AB12CD?ci=x')
  expect(interneAdresse('/lehrer/nachrichten', host)).toBe('/lehrer/nachrichten')
  for (const fremd of ['https://example.com/x', '//example.com/x', 'http://app.staccato-music.de/x', 'javascript:alert(1)', 'https://app.staccato-music.de.example.com/'])
    expect(interneAdresse(fremd, host)).toBe(null)
})

describe('in der App', () => {
  const klick = HTMLAnchorElement.prototype.click
  beforeEach(() => { vi.clearAllMocks(); delete navigator.share; HTMLAnchorElement.prototype.click = klick; starte() })
  afterEach(() => { document.body.innerHTML = ''; window.history.replaceState(null, '', '/') })

  it('speichert Downloads über das Plugin, auch von nicht eingehängten Links', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['a;b'], { type: 'text/csv;charset=utf-8' }) })))
    const a = document.createElement('a')
    a.href = 'blob:x'; a.download = 'Chor/Liste.csv'; a.click()
    await vi.waitFor(() => expect(plugin.speichern).toHaveBeenCalled())
    expect(plugin.speichern.mock.calls[0][0]).toMatchObject({ name: 'Chor_Liste.csv', typ: 'text/csv', daten: 'YTti' })
    vi.unstubAllGlobals()
  })
  it('teilt Dateien und meldet Abbrechen als AbortError', async () => {
    const datei = new File(['x'], 'Ticket_1.jpg', { type: 'image/jpeg' })
    expect(navigator.canShare({ files: [datei] })).toBe(true)
    await navigator.share({ files: [datei] })
    expect(share.share.mock.calls[0][0].files).toEqual(['file:///cache/teilen/Ticket_1.jpg'])
    share.share.mockRejectedValueOnce(new Error('Share canceled'))
    await expect(navigator.share({ url: 'https://x.de' })).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('Zurück-Taste: schließt zuerst das Blatt, verlässt die Startseite nicht rückwärts', () => {
    const esc = vi.fn()
    document.body.innerHTML = '<div role="dialog"></div>'
    window.addEventListener('keydown', esc)
    app.listener.backButton({ canGoBack: true })
    expect(esc.mock.calls[0][0].key).toBe('Escape')
    window.removeEventListener('keydown', esc)
    document.body.innerHTML = ''
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    window.history.replaceState(null, '', '/schueler')
    app.listener.backButton({ canGoBack: true })
    expect(app.minimizeApp).toHaveBeenCalledTimes(1)
    window.history.replaceState(null, '', '/schueler/kurse')
    app.listener.backButton({ canGoBack: true })
    expect(back).toHaveBeenCalledTimes(1)
  })
  it('geöffneter Link führt per Router weiter, fremde Links nicht', () => {
    const pop = vi.fn(); window.addEventListener('popstate', pop)
    app.listener.appUrlOpen({ url: `https://${window.location.hostname}/einladung/tok` })
    expect(window.location.pathname).toBe('/einladung/tok')
    app.listener.appUrlOpen({ url: 'https://example.com/boese' })
    expect(window.location.pathname).toBe('/einladung/tok')
    expect(pop).toHaveBeenCalledTimes(1)
    window.removeEventListener('popstate', pop)
  })
})
