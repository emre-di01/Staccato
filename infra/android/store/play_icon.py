# Play-Symbol 512 × 512 aus public/icon-512.png: weiße Note auf voller lila Fläche
# (ohne eigene Ecken, Play rundet selbst; RGB ohne Transparenz)
from PIL import Image, ImageChops
ico = Image.open('/arbeit/icon.png').convert('RGBA')
farbe = ico.getpixel((256, 70))[:3]
# Weißanteil als Maske: je heller und unbunter, desto mehr Note
r, g, b, a = ico.split()
weiss = ImageChops.multiply(ImageChops.darker(r, g), a)   # Lila hat wenig Grün → dunkel, Weiß hell
maske = weiss.point(lambda v: max(0, min(255, (v - 110) * 255 // (235 - 110))))
box = maske.getbbox()
note = maske.crop(box)
ziel = 300  # Höhe der Note im 512er-Symbol (Play: Motiv mittig, genug Rand für die Rundung)
note = note.resize((round(note.width * ziel / note.height), ziel), Image.LANCZOS)
bild = Image.new('RGB', (512, 512), farbe)
bild.paste((255, 255, 255), ((512 - note.width) // 2, (512 - note.height) // 2), note)
bild.save('/aus/app-symbol-512.png')
print('/aus/app-symbol-512.png', farbe, box)
