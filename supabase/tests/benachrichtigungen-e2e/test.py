# Gesamttest Benachrichtigungen: send-email, send-push, stunden-erinnerung gegen die Wegwerf-Umgebung aus shop-e2e
# (Mailfänger statt echtem Mailserver, nachgebauter Push-Dienst). Aufruf siehe README.md.
import json,urllib.request as u,urllib.error,subprocess,os,base64,time
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
S=os.path.dirname(os.path.abspath(__file__)); env=dict(l.strip().split('=',1) for l in open(S+'/../shop-e2e/e2e.env'))
F='http://127.0.0.1:19000/'; ok=bad=0
def req(url,data=None,h={}):
    r=u.Request(url,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json',**h},method='POST' if data is not None else 'GET')
    try: x=u.urlopen(r,timeout=120); b=x.read(); c=x.status
    except urllib.error.HTTPError as e: b=e.read(); c=e.code
    try: return c,json.loads(b)
    except Exception: return c,b.decode()
def fn(name,body,who='U20',h={}): return req(F+name,body,{**({'Authorization':'Bearer '+env[who]} if who else {}),**h})
def sql(q): return subprocess.run(['docker','exec','-i','staccato_ticket_test','psql','-U','postgres','-h','127.0.0.1','-qtA','-v','ON_ERROR_STOP=1','postgres'],input=q,text=True,capture_output=True).stdout.strip()
def mails(): return req('http://127.0.0.1:18025/api/v1/messages')[1]
def mails_leeren(): u.urlopen(u.Request('http://127.0.0.1:18025/api/v1/messages',method='DELETE'))
import ssl
def push_n(): return json.loads(u.urlopen('https://127.0.0.1:18090/_n',context=ssl._create_unverified_context()).read())['n']
def t(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FEHLER',n,str(x)[:300])
def P(n): return '8a000000-0000-0000-0000-0000000000%02d'%n
def warte_mails(n,max_s=30):
    for _ in range(max_s*4):
        if mails()['messages_count']>=n: break
        time.sleep(0.25)
    time.sleep(1); return mails()['messages_count']
def schluessel():
    k=ec.generate_private_key(ec.SECP256R1()).public_key().public_bytes(serialization.Encoding.X962,serialization.PublicFormat.UncompressedPoint)
    b=lambda x: base64.urlsafe_b64encode(x).rstrip(b'=').decode()
    return b(k),b(os.urandom(16))

KURS='84000000-0000-0000-0000-000000000001'; EV='83000000-0000-0000-0000-000000000002'; ST='85000000-0000-0000-0000-000000000001'
sql(f"""
insert into unterricht(id,schule_id,name) values('{KURS}','81111111-1111-1111-1111-111111111111','Chor');
insert into unterricht_schueler(unterricht_id,schueler_id,status) select '{KURS}',('8a000000-0000-0000-0000-0000000000'||lpad(n::text,2,'0'))::uuid,'aktiv' from generate_series(1,15) n;
insert into unterricht_schueler(unterricht_id,schueler_id,status) values('{KURS}','{P(16)}','abgemeldet');
insert into stuecke(id,schule_id,titel) values('86000000-0000-0000-0000-000000000001','81111111-1111-1111-1111-111111111111','Ave Maria');
update profiles set email_benachrichtigungen='{{"new_piece":false}}' where id='{P(15)}';
update profiles set email_benachrichtigungen='{{"push":{{"event_invite":false}}}}' where id='{P(3)}';
update profiles set email_benachrichtigungen='{{"lesson_reminder":true}}' where id='{P(5)}';
update profiles set email_benachrichtigungen='{{"push":{{"erinnerung":false}}}}' where id='{P(6)}';
insert into event_teilnehmer(event_id,profil_id) values('{EV}','{P(2)}'),('{EV}','{P(3)}'),('{EV}','{P(7)}');
insert into stunden(id,unterricht_id,beginn,ende) values('{ST}','{KURS}',date_trunc('day',now())+interval '1 day 12 hours',date_trunc('day',now())+interval '1 day 13 hours');
""")
for n in (2,3,4,6):
    p,a=schluessel(); sql(f"insert into push_subscriptions(user_id,endpoint,p256dh,auth_key) values('{P(n)}','https://t-push:8080/p/{n}','{p}','{a}')")

# ── E-Mail: neues Lied an alle aktiven Kursschüler (nacheinander über eine Verbindung) ──
mails_leeren()
c,r=fn('send-email',{'type':'new_piece','unterricht_id':KURS,'stueck_id':'86000000-0000-0000-0000-000000000001'})
t('neues Lied: Aufruf',c==200,r)
t('neues Lied: 14 Mails (15 aktiv, einer abgemeldet, einer hat abgeschaltet)',warte_mails(14)==14,mails()['messages_count'])

# ── E-Mail: Einladung nur an tatsächlich Eingeladene ──
mails_leeren()
fn('send-email',{'type':'event_invite','event_id':EV,'profil_id':P(4)})
t('Einladungsmail an Nicht-Eingeladenen: keine',warte_mails(1,3)==0)
fn('send-email',{'type':'event_invite','event_id':EV,'profil_id':P(2)})
t('Einladungsmail an Eingeladenen',warte_mails(1)==1)

# ── Push: Einladung ──
t('Push-Einladung ohne Anmeldung',fn('send-push',{'type':'event_invite','event_id':EV,'profil_ids':[P(2)]},who=None)[0]==401)
t('Push-Einladung durch Schüler verboten',fn('send-push',{'type':'event_invite','event_id':EV,'profil_ids':[P(2)]},who='U01')[0]==403)
v=push_n(); c,r=fn('send-push',{'type':'event_invite','event_id':EV,'profil_ids':[P(2),P(3),P(4),P(7)]})
t('Push-Einladung: nur eingeladen, mit Gerät, nicht abgeschaltet → 1',(c,r)==(200,'ok – 1'),(c,r))
t('Push-Dienst hat 1 Meldung bekommen',push_n()-v==1,push_n()-v)
sql(f"update events set erstellt_von='{P(1)}' where id='{EV}'")
t('Push-Einladung durch Ersteller erlaubt',fn('send-push',{'type':'event_invite','event_id':EV,'profil_ids':[P(2)]},who='U01')==(200,'ok – 1'))
t('Push-Einladung ohne Empfänger',fn('send-push',{'type':'event_invite','event_id':EV,'profil_ids':[]})[0]==400)

# ── Push: neues Lied ──
c,r=fn('send-push',{'type':'new_piece','unterricht_id':KURS,'stueck_id':'86000000-0000-0000-0000-000000000001'})
t('Push neues Lied: 4 Geräte (alle im Kurs)',(c,r)==(200,'ok – 4'),(c,r))

# ── Stunden-Erinnerung: Mail nur bei eingeschaltetem Schalter, Push abschaltbar ──
mails_leeren(); v=push_n()
c,r=req(F+'stunden-erinnerung',{},{'x-internal-secret':'intern'})
t('Erinnerung: 3 Push (P6 abgeschaltet), 1 Mail',(c,r)==(200,'ok – 3 Erinnerungen gesendet, 1 Mails'),(c,r))
t('Erinnerungsmail angekommen',warte_mails(1)==1 and 'Chor' in mails()['messages'][0]['Subject'],mails())
t('Erinnerung ohne Kennwort',req(F+'stunden-erinnerung',{})[0]==403)

# ── Ticketbestellungen → Push an die Admins (Trigger → pg_net → stunden-erinnerung, über die echte Datenbankfunktion) ──
for m in ('20261128000000_ticket_admin_push','20261128000001_ticket_admin_push_weg'): sql(open(S+f'/../../migrations/{m}.sql').read())
sql("select vault.create_secret('http://t-edge:9000','functions_basis'); select vault.create_secret('intern','internal_secret');")
p,a=schluessel(); sql(f"insert into push_subscriptions(user_id,endpoint,p256dh,auth_key) values('{P(20)}','https://t-push:8080/p/20','{p}','{a}')")
def warte_push(v,soll,max_s=20):
    for _ in range(max_s*4):
        if push_n()-v>=soll: break
        time.sleep(0.25)
    time.sleep(1.5); return push_n()-v
t('intern: falsches Kennwort',req(F+'stunden-erinnerung',{'aufgabe':'ticket_admin','bestellung_id':EV,'ereignis':'reserviert'},{'x-internal-secret':'falsch'})[0]==403)
v=push_n(); c,r=req('http://127.0.0.1:18000/rest/v1/rpc/tickets_reservieren',{'p_event_id':EV,'p_anzahl':2,'p_betrag':16},{'Authorization':'Bearer '+env['U01']})
t('Mitglied reserviert',c==200 and r.get('ok') is True,(c,r))
t('Admin bekommt Push zur Reservierung',warte_push(v,1)==1,push_n()-v)
v=push_n(); sql(f"""insert into ticket_bestellungen(id,schule_id,event_id,herkunft,status,frist,kaeufer_name,kaeufer_email,zugang)
  values('87000000-0000-0000-0000-000000000001','81111111-1111-1111-1111-111111111111','{EV}','shop','reserviert',now()+interval '1 hour','Gast','g@example.test','zugang-test-1')""")
t('Shop-Bestellung beim Bezahlen: noch keine Meldung',warte_push(v,1,4)==0)
sql("update ticket_bestellungen set status='bezahlt' where id='87000000-0000-0000-0000-000000000001'")
t('Admin bekommt Push zum Online-Kauf',warte_push(v,1)==1,push_n()-v)
v=push_n(); sql(f"insert into ticket_bestellungen(schule_id,event_id,herkunft,status) values('81111111-1111-1111-1111-111111111111','{EV}','abendkasse','bezahlt')")
t('Abendkasse: keine Meldung',warte_push(v,1,4)==0)
sql(f"update profiles set email_benachrichtigungen='{{\"push\":{{\"tickets\":false}}}}' where id='{P(20)}'")
v=push_n(); c,r=req('http://127.0.0.1:18000/rest/v1/rpc/tickets_reservieren',{'p_event_id':EV,'p_anzahl':1,'p_betrag':8},{'Authorization':'Bearer '+env['U02']})
t('abgeschaltet: keine Meldung',c==200 and r.get('ok') is True and warte_push(v,1,5)==0,(c,r,push_n()-v))

print(f'{ok} ok, {bad} Fehler')
