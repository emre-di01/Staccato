// Erzeugt die Android-Symbole aus public/icon-512.png: weißes Zeichen auf Markenfarbe
import sharp from 'sharp'
const BLAU = [0x66, 0x57, 0xee], RES = 'android/app/src/main/res'
const { data, info } = await sharp('public/icon-512.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const aus = Buffer.alloc(data.length)
for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
  const i = (y * 512 + x) * 4
  // Anteil Weiß zwischen Markenfarbe und Weiß; außerhalb der Kachel (Rand) nichts
  const innen = x > 70 && x < 442 && y > 70 && y < 442
  const weiss = Math.max(0, Math.min(1, (data[i] - BLAU[0] - 12) / (240 - BLAU[0] - 12)))
  aus[i] = aus[i + 1] = aus[i + 2] = 255
  aus[i + 3] = innen && data[i + 3] > 200 ? Math.round(weiss * 255) : 0
}
const zeichen = await sharp(aus, { raw: { width: 512, height: 512, channels: 4 } }).png().toBuffer()
const form = await sharp(zeichen).trim().png().toBuffer()
const hintergrund = { r: BLAU[0], g: BLAU[1], b: BLAU[2], alpha: 1 }
async function bild(groesse, anteil, bg, maske) {
  const h = Math.round(groesse * anteil)
  const z = await sharp(form).resize({ height: h, width: h, fit: 'inside' }).toBuffer()
  let b = sharp({ create: { width: groesse, height: groesse, channels: 4, background: bg } }).composite([{ input: z, gravity: 'center' }]).png()
  if (!maske) return b.toBuffer()
  const m = Buffer.from(`<svg width="${groesse}" height="${groesse}"><rect width="${groesse}" height="${groesse}" rx="${groesse * maske}" fill="#fff"/></svg>`)
  return sharp(await b.toBuffer()).composite([{ input: m, blend: 'dest-in' }]).png().toBuffer()
}
const leer = { r: 0, g: 0, b: 0, alpha: 0 }
for (const [d, f] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  await sharp(await bild(108 * f, 0.42, leer)).toFile(`${RES}/mipmap-${d}/ic_launcher_foreground.png`)
  await sharp(await bild(48 * f, 0.6, hintergrund, 0.22)).toFile(`${RES}/mipmap-${d}/ic_launcher.png`)
  await sharp(await bild(48 * f, 0.56, hintergrund, 0.5)).toFile(`${RES}/mipmap-${d}/ic_launcher_round.png`)
}
await sharp(await bild(512, 0.6, hintergrund)).toFile('store/icon-512.png')
