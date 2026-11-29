# Screenshots für den Play-Store-Eintrag aus der Demo-Schule auf Dev (fiktive Daten).
# Aufruf über infra/android/store/screenshots.sh (Docker-Image mit Playwright).
# Ausgabe: 1080 × 1920 (9:16) je Seite und Sprache in /aus.
import os, sys, time
from playwright.sync_api import sync_playwright

BASIS = os.environ.get('BASIS', 'https://dev.staccato-music.de')
PW = os.environ['DEMO_PASSWORT']
AUS = '/aus'
SPRACHEN = os.environ.get('SPRACHEN', 'de').split(',')
NUR = os.environ.get('NUR', '')

# (Datei, Konto, Weg, Klick auf Text danach oder None, dunkel)
SEITEN = [
    ('1-start',       'schueler', '/schueler', None, False),
    ('2-termine',     'schueler', '/schueler/stundenplan', None, False),
    ('3-lieder',      'schueler', '/schueler/repertoire', None, False),
    ('4-kurs',        'schueler', '/schueler/kurse', 'ERSTER_KURS', False),
    ('5-lehrer',      'lehrer',   '/lehrer', None, False),
    ('6-kurs',        'lehrer',   '/lehrer/kurse', 'ERSTER_KURS', False),
    ('7-dunkel',      'schueler', '/schueler', None, True),
]

def anmelden(seite, konto):
    seite.goto(BASIS + '/login')
    seite.fill('input[type=email]', f'{konto}@klangwerk.example')
    seite.fill('input[type=password]', PW)
    seite.click('button[type=submit]')
    seite.wait_for_url(lambda u: '/login' not in u, timeout=20000)
    time.sleep(2)

with sync_playwright() as p:
    browser = p.chromium.launch()
    for sprache in SPRACHEN:
        kontexte = {}
        for name, konto, weg, klick, dunkel in SEITEN:
            if NUR and not name.startswith(NUR):
                continue
            schluessel = (konto, dunkel)
            if schluessel not in kontexte:
                ctx = browser.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=3,
                                          locale={'de': 'de-DE', 'en': 'en-US', 'tr': 'tr-TR'}[sprache],
                                          timezone_id='Europe/Berlin', is_mobile=True, has_touch=True,
                                          color_scheme='dark' if dunkel else 'light')
                ctx.add_init_script(f"""
                  localStorage.setItem('staccato_cookie_ok','1');
                  localStorage.setItem('staccato_onboarding_schueler','1');
                  localStorage.setItem('staccato_seen_version','{os.environ.get('VERSION','')}');
                  localStorage.setItem('staccato_lang','{sprache}');
                  localStorage.setItem('staccato_farbmodus','auto');
                """)
                s = ctx.new_page()
                anmelden(s, konto)
                kontexte[schluessel] = s
            s = kontexte[schluessel]
            s.goto(BASIS + weg)
            s.wait_for_load_state('networkidle')
            time.sleep(2)
            if klick == 'AKKORDE':
                s.locator('a[href*="/repertoire/"]').first.click()
                s.wait_for_load_state('networkidle')
                s.get_by_text('Akkorde', exact=True).first.click()
                time.sleep(2)
            elif klick == 'ERSTER_KURS':
                s.locator('a[href*="/kurse/"]').first.click()
                s.wait_for_load_state('networkidle')
                time.sleep(5)
            datei = f'{AUS}/{sprache}-{name}.png'
            s.screenshot(path=datei)
            print(datei, flush=True)
    browser.close()
