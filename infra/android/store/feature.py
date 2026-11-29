# Rendert feature.html zu screenshots/feature-1024x500.png (Aufruf über screenshots.sh feature)
from playwright.sync_api import sync_playwright
from PIL import Image

with sync_playwright() as p:
    b = p.chromium.launch()
    s = b.new_page(viewport={'width': 1024, 'height': 500})
    s.goto('file:///arbeit/feature.html')
    s.wait_for_timeout(800)
    s.screenshot(path='/arbeit/feature.png')
    b.close()
# Play verlangt JPEG oder 24-Bit-PNG ohne Transparenz
Image.open('/arbeit/feature.png').convert('RGB').save('/aus/feature-1024x500.png')
print('/aus/feature-1024x500.png')
