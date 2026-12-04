// Each entry: { version, date, features: [{ icon, de, en, tr }] }
// Newest first.

export const CURRENT_VERSION = '2.9.33'

export const CHANGELOG = [
  {
    version: '2.9.33',
    date: '2026-12-04',
    features: [
      {
        icon: '🎟️',
        de: 'Papiertickets: Stornierte stehen nicht mehr unter „Verkauft“, sondern zusammen mit gesperrten unter „Ungültig“',
        en: 'Paper tickets: cancelled tickets no longer appear under “Sold” but under “Invalid” together with blocked ones',
        tr: 'Kağıt biletler: iptal edilenler artık „Satıldı“ altında değil, engellenenlerle birlikte „Geçersiz“ altında',
      },
    ],
  },
  {
    version: '2.9.32',
    date: '2026-12-04',
    features: [
      {
        icon: '🎟️',
        de: 'Papiertickets verkaufen direkt aus der Papiertickets-Übersicht: „Tickets verkaufen“ öffnet Scannen und Kassieren',
        en: 'Sell paper tickets right from the paper ticket overview: “Sell tickets” opens scanning and payment',
        tr: 'Kağıt biletler doğrudan kağıt bilet özetinden satılıyor: „Bilet sat“ tarama ve tahsilatı açar',
      },
    ],
  },
  {
    version: '2.9.31',
    date: '2026-12-04',
    features: [
      {
        icon: '🖨️',
        de: 'Papiertickets im klassischen DIN-lang-Format mit dem Konzertfoto, drei pro A4-Blatt. Beim Drucken wählst du die Kategorie (normal oder ermäßigt), auf dem Ticket steht nur deren Preis',
        en: 'Paper tickets in classic DL format with the concert photo, three per A4 sheet. When printing you choose the category (regular or reduced); the ticket shows only its price',
        tr: 'Kağıt biletler klasik DL boyutunda ve konser fotoğrafıyla, A4 sayfaya üç tane. Yazdırırken kategoriyi (tam veya indirimli) seçersin, bilette yalnızca onun fiyatı yazar',
      },
      {
        icon: '🗑️',
        de: 'Unverkaufte Papiertickets lassen sich löschen, einzeln oder alle auf einmal. Ausgedruckte werden damit ungültig',
        en: 'Unsold paper tickets can be deleted, one by one or all at once. Printed copies become invalid',
        tr: 'Satılmamış kağıt biletler tek tek veya hepsi birden silinebilir. Çıktıları geçersiz olur',
      },
    ],
  },
  {
    version: '2.9.30',
    date: '2026-12-04',
    features: [
      {
        icon: '🎟️',
        de: 'Papiertickets für alle, die nicht online kaufen: Tickets vorab drucken (vier pro A4-Blatt) und von Hand verkaufen. An der Kasse scannen, normal oder ermäßigt wählen, kassieren – erst dann ist das Ticket gültig',
        en: 'Paper tickets for everyone who does not buy online: print tickets in advance (four per A4 sheet) and sell them by hand. Scan at the box office, choose regular or reduced, take payment – only then is the ticket valid',
        tr: 'İnternetten almayanlar için kağıt biletler: biletleri önceden yazdır (A4 sayfaya dört tane) ve elden sat. Gişede tara, tam veya indirimli seç, tahsil et – bilet ancak o zaman geçerli olur',
      },
      {
        icon: '✅',
        de: 'Abendkasse: Die grüne Bestätigung nach dem Verkauf füllt wieder den ganzen Bildschirm',
        en: 'Box office: the green confirmation after a sale fills the whole screen again',
        tr: 'Gişe: satıştan sonraki yeşil onay yeniden tüm ekranı kaplıyor',
      },
    ],
  },
  {
    version: '2.9.29',
    date: '2026-12-04',
    features: [
      {
        icon: '🎵',
        de: 'Liedtexte: Zeilenumbrüche werden jetzt so angezeigt, wie sie eingegeben wurden',
        en: 'Lyrics: line breaks are now shown exactly as they were entered',
        tr: 'Şarkı sözleri: satır sonları artık girildiği gibi gösteriliyor',
      },
      {
        icon: '✉️',
        de: 'Nachrichten und Kurse: Schüler und Eltern sehen jetzt, wer geschrieben hat und wer den Kurs unterrichtet',
        en: 'Messages and courses: students and parents now see who sent a message and who teaches the course',
        tr: 'Mesajlar ve kurslar: öğrenciler ve veliler artık mesajı kimin gönderdiğini ve kursu kimin verdiğini görüyor',
      },
    ],
  },
  {
    version: '2.9.28',
    date: '2026-12-01',
    features: [
      {
        icon: '✏️',
        de: 'Ticketbestellungen: Bei schon erfassten Zahlungen lässt sich die Zahlart nachträglich ändern, z. B. von bar auf Karte',
        en: 'Ticket orders: the payment method of recorded payments can now be changed afterwards, e.g. from cash to card',
        tr: 'Bilet siparişleri: kaydedilmiş ödemelerin ödeme şekli sonradan değiştirilebiliyor, örn. nakitten karta',
      },
    ],
  },
  {
    version: '2.9.27',
    date: '2026-12-01',
    features: [
      {
        icon: '💳',
        de: 'Reservierte Tickets und die Abendkasse: Zahlung jetzt auch mit Karte oder per Überweisung/online erfassen, nicht nur bar',
        en: 'Reserved tickets and the box office: record payments by card or bank transfer/online, not only cash',
        tr: 'Ayırtılan biletler ve gişe: ödemeler artık sadece nakit değil, kartla veya havale/internetten de kaydedilebiliyor',
      },
    ],
  },
  {
    version: '2.9.26',
    date: '2026-11-28',
    features: [
      {
        icon: '🔔',
        de: 'Push-Benachrichtigung, wenn du zu einer Veranstaltung eingeladen wirst',
        en: 'Push notification when you are invited to an event',
        tr: 'Bir etkinliğe davet edildiğinde anlık bildirim',
      },
      {
        icon: '✉️',
        de: 'E-Mails und Benachrichtigungen kommen zuverlässiger an – auch bei angenommenen Liedvorschlägen und Vorstandssitzungen',
        en: 'Emails and notifications arrive more reliably – also for accepted song suggestions and board meetings',
        tr: 'E-postalar ve bildirimler daha güvenilir ulaşıyor – kabul edilen şarkı önerileri ve yönetim toplantıları için de',
      },
      {
        icon: '⏰',
        de: 'Terminerinnerung am Vorabend jetzt auch per E-Mail, und die Push-Erinnerung lässt sich abschalten',
        en: 'Lesson reminder the evening before now also by email, and the push reminder can be turned off',
        tr: 'Bir önceki akşam ders hatırlatması artık e-postayla da geliyor, anlık hatırlatma kapatılabiliyor',
      },
    ],
  },
  {
    version: '2.9.25',
    date: '2026-11-28',
    features: [
      {
        icon: '📱',
        de: 'iPhone: Die Leiste unten sitzt beim Öffnen der App gleich an der richtigen Stelle',
        en: 'iPhone: The bottom bar now sits in the right place as soon as the app opens',
        tr: 'iPhone: Alttaki çubuk uygulama açılır açılmaz doğru yerde duruyor',
      },
    ],
  },
  {
    version: '2.9.24',
    date: '2026-11-26',
    features: [
      {
        icon: '🔍',
        de: 'Einlass: Tickets nur prüfen, ohne sie zu entwerten – auch schon Tage vorher. Mit dem Probe-Code testen Helfer vorab, ob ihr Handy scannt',
        en: 'Admission: check tickets without using them up – even days before. Helpers can use the test code to see in advance whether their phone scans',
        tr: 'Giriş: Biletleri kullanmadan sadece kontrol et – günler öncesinden bile. Yardımcılar deneme koduyla telefonlarının okutup okutmadığını önceden test eder',
      },
    ],
  },
  {
    version: '2.9.23',
    date: '2026-11-25',
    features: [
      {
        icon: '🎟️',
        de: 'Tickets in neuem Aussehen in den Farben der Schule, als PDF und in der Mail. Das PDF hängt jetzt an jeder Ticket-Mail',
        en: 'Tickets have a new look in your school’s colours, as PDF and in the email. Every ticket email now has the PDF attached',
        tr: 'Biletler okulun renkleriyle yeni bir görünümde, hem PDF olarak hem e-postada. Artık her bilet e-postasının ekinde PDF var',
      },
    ],
  },
  {
    version: '2.9.22',
    date: '2026-11-25',
    features: [
      {
        icon: '🔒',
        de: 'Ticketshop: Zahlungsanbieter bekommen keinen Link mehr, über den sich eine Bestellung ansehen lässt',
        en: 'Ticket shop: payment providers no longer receive a link that shows an order',
        tr: 'Bilet satış sayfası: Ödeme sağlayıcıları artık siparişi gösteren bir bağlantı almaz',
      },
    ],
  },
  {
    version: '2.9.21',
    date: '2026-11-25',
    features: [
      {
        icon: '🔒',
        de: 'Mehr Datenschutz: Bankdaten sehen nur noch du und die Verwaltung, nach dem Abmelden bleibt nichts Persönliches auf dem Gerät, Videos laden erst nach einem Tipp',
        en: 'More privacy: only you and the school office see bank details, nothing personal stays on the device after signing out, videos load only after a tap',
        tr: 'Daha fazla gizlilik: Banka bilgilerini yalnızca sen ve yönetim görür, çıkış yapınca cihazda kişisel veri kalmaz, videolar ancak dokununca yüklenir',
      },
      {
        icon: '🔔',
        de: 'Hinweis: Nach dem Abmelden musst du Push-Benachrichtigungen neu einschalten',
        en: 'Note: after signing out you need to turn push notifications on again',
        tr: 'Not: Çıkış yaptıktan sonra anlık bildirimleri yeniden açman gerekir',
      },
    ],
  },
  {
    version: '2.9.20',
    date: '2026-11-25',
    features: [
      {
        icon: '💳',
        de: 'Ticketshop: Schulen können jetzt neben Stripe auch SumUp als Zahlungsanbieter verbinden',
        en: 'Ticket shop: schools can now connect SumUp as a payment provider alongside Stripe',
        tr: 'Bilet satış sayfası: Okullar artık Stripe yanında SumUp’ı da ödeme sağlayıcısı olarak bağlayabilir',
      },
    ],
  },
  {
    version: '2.9.19',
    date: '2026-11-25',
    features: [
      {
        icon: '🔄',
        de: 'Immer aktuell: Beim Zurückkehren in die App wird nachgeladen. Auf dem Handy oben nach unten ziehen lädt neu, die App muss dafür nicht mehr geschlossen werden',
        en: 'Always up to date: content refreshes when you return to the app. On your phone, pull down at the top to reload; there is no need to close the app anymore',
        tr: 'Her zaman güncel: Uygulamaya dönünce içerik yenilenir. Telefonda en üstten aşağı çekerek yenileyebilirsin, uygulamayı kapatmak gerekmez',
      },
      {
        icon: '🗑️',
        de: 'Veranstaltungen: Vergangene lassen sich jetzt auch mit Ticketbestellungen löschen, und das Scannen verschwindet nach dem Ende von der Startseite',
        en: 'Events: past events can now be deleted even with ticket orders, and scanning disappears from the start page once an event is over',
        tr: 'Etkinlikler: Geçmiş etkinlikler artık bilet siparişi olsa da silinebilir, bilet tarama etkinlik bitince ana sayfadan kalkar',
      },
    ],
  },
  {
    version: '2.9.18',
    date: '2026-11-24',
    features: [
      {
        icon: '📝',
        de: 'Veranstaltungen: Beschreibung und Details stehen jetzt bei den Terminen und im Ticketshop, dort auch mit Titelbild',
        en: 'Events: description and details now appear in your dates and in the ticket shop, there with the cover image too',
        tr: 'Etkinlikler: Açıklama ve ayrıntılar artık tarihlerde ve bilet satış sayfasında görünür, orada kapak görseliyle birlikte',
      },
    ],
  },
  {
    version: '2.9.17',
    date: '2026-11-24',
    features: [
      {
        icon: '🎟️',
        de: 'Ticketshop als Demo: zum Zeigen und Ausprobieren, ohne echtes Geld und ohne gültige Tickets',
        en: 'Ticket shop demo: show it and try it out, without real money and without valid tickets',
        tr: 'Bilet satış sayfası demo olarak: gerçek para ve geçerli bilet olmadan göstermek ve denemek için',
      },
    ],
  },
  {
    version: '2.9.16',
    date: '2026-11-24',
    features: [
      {
        icon: '🎟️',
        de: 'Ticketshop: Schulen können Tickets online an Gäste verkaufen (Verwaltung → Ticketshop)',
        en: 'Ticket shop: schools can sell tickets to guests online (Administration → Ticket shop)',
        tr: 'Bilet satış sayfası: Okullar misafirlere internetten bilet satabilir (Yönetim → Bilet satış sayfası)',
      },
    ],
  },
  {
    version: '2.9.15',
    date: '2026-11-24',
    features: [
      {
        icon: '🎟️',
        de: 'Vorbereitung für den Online-Ticketshop (noch nicht freigeschaltet)',
        en: 'Preparations for the online ticket shop (not enabled yet)',
        tr: 'İnternetten bilet satışı için hazırlık (henüz açılmadı)',
      },
    ],
  },
  {
    version: '2.9.14',
    date: '2026-11-24',
    features: [
      {
        icon: '🎟️',
        de: 'Admins können Tickets für sich jetzt direkt unter Verwaltung → Events reservieren',
        en: 'Admins can now reserve tickets for themselves directly under Administration → Events',
        tr: 'Yöneticiler kendileri için bileti artık doğrudan Yönetim → Etkinlikler altında ayırtabilir',
      },
    ],
  },
  {
    version: '2.9.13',
    date: '2026-11-24',
    features: [
      {
        icon: '📧',
        de: 'Tickets per E-Mail: nach dem Reservieren kommt eine Bestätigung mit Betrag und Frist, nach dem Bezahlen das Ticket mit QR-Code',
        en: 'Tickets by email: after reserving you get a confirmation with amount and deadline, after paying the ticket with its QR code',
        tr: 'E-postayla bilet: Ayırtınca tutar ve son tarihle onay, ödeyince QR kodlu bilet gelir',
      },
    ],
  },
  {
    version: '2.9.12',
    date: '2026-11-24',
    features: [
      {
        icon: '🎟️',
        de: 'Tickets für Veranstaltungen: in der App reservieren, bar bezahlen – danach erscheint das Ticket mit QR-Code auf der Startseite',
        en: 'Tickets for events: reserve in the app, pay in cash – the ticket with its QR code then appears on the home page',
        tr: 'Etkinlikler için bilet: Uygulamada ayırt, nakit öde – ardından QR kodlu bilet ana sayfada görünür',
      },
      {
        icon: '📤',
        de: 'Tickets verschicken oder ausdrucken: jedes Ticket lässt sich als Bild weitergeben',
        en: 'Send or print tickets: every ticket can be passed on as an image',
        tr: 'Biletleri gönder veya yazdır: Her bilet resim olarak paylaşılabilir',
      },
      {
        icon: '✅',
        de: 'Für das Team: Tickets am Einlass scannen und an der Abendkasse verkaufen – Helfer werden pro Veranstaltung freigegeben',
        en: 'For the team: scan tickets at the entrance and sell at the box office – helpers are allowed per event',
        tr: 'Ekip için: Girişte bilet okut ve gişede sat – görevliler etkinlik bazında yetkilendirilir',
      },
      {
        icon: '✉️',
        de: 'Einladungen: Kommt die E-Mail nicht an, lässt sich der Link selbst verschicken',
        en: 'Invitations: if the email does not arrive, you can send the link yourself',
        tr: 'Davetler: E-posta gelmezse bağlantıyı kendin gönderebilirsin',
      },
    ],
  },
  {
    version: '2.9.11',
    date: '2026-11-20',
    features: [
      {
        icon: '🖼️',
        de: 'Titelbild für Veranstaltungen: Plakat oder Flyer hochladen – alle Eingeladenen sehen es direkt im Termin',
        en: 'Cover image for events: upload a poster or flyer – everyone invited sees it right in the event',
        tr: 'Etkinlikler için kapak görseli: Afiş veya broşür yükle – davet edilen herkes onu doğrudan etkinlikte görür',
      },
    ],
  },
  {
    version: '2.9.10',
    date: '2026-11-18',
    features: [
      {
        icon: '↕️',
        de: 'Lieder im Kurs sortieren: Lehrkräfte legen mit den Pfeilen die Reihenfolge fest – Schüler sehen die Lieder genau so',
        en: 'Sort songs in a course: teachers set the order with the arrows – students see the songs in exactly that order',
        tr: 'Kurstaki şarkıları sırala: Öğretmenler okları kullanarak sırayı belirler – öğrenciler şarkıları tam bu sırayla görür',
      },
    ],
  },
  {
    version: '2.9.9',
    date: '2026-11-18',
    features: [
      {
        icon: '📲',
        de: 'Einchecken per QR-Code: In der App den Code im Raum oder auf dem Beamer scannen – und du bist für deine Stunde anwesend',
        en: 'Check in via QR code: scan the code in the room or on the projector in the app – and you are marked present for your lesson',
        tr: 'QR kod ile check-in: Uygulamada odadaki veya projeksiyondaki kodu tara – dersin için mevcut sayılırsın',
      },
      {
        icon: '🖨️',
        de: 'Admins drucken für jeden Raum einen Einchecken-Aushang als PDF; im Live-Unterricht wechselt der Code alle 30 Sekunden',
        en: 'Admins print a check-in poster as PDF for every room; in live lessons the code changes every 30 seconds',
        tr: 'Yöneticiler her oda için PDF olarak check-in afişi yazdırır; canlı derste kod her 30 saniyede değişir',
      },
    ],
  },
  {
    version: '2.9.8',
    date: '2026-11-18',
    features: [
      {
        icon: '✉️',
        de: 'Lehrkräfte laden neue Schülerinnen und Schüler per E-Mail direkt in ihren Kurs ein',
        en: 'Teachers invite new students by email straight into their course',
        tr: 'Öğretmenler yeni öğrencileri e-posta ile doğrudan kurslarına davet eder',
      },
      {
        icon: '📄',
        de: 'Unterschriebene Kursanmeldungen und Aufnahmeanträge landen automatisch als PDF bei den Dokumenten des Mitglieds',
        en: 'Signed course registrations and membership applications are saved automatically as PDF in the member documents',
        tr: 'İmzalı kurs kayıtları ve üyelik başvuruları otomatik olarak PDF şeklinde üyenin belgelerine kaydedilir',
      },
      {
        icon: '🔒',
        de: 'Datenschutz: Dokumente, Noten und Vorstandsdateien sind nur noch innerhalb der eigenen Schule zugänglich',
        en: 'Privacy: documents, sheet music and board files are only accessible within your own school',
        tr: 'Gizlilik: Belgeler, notalar ve yönetim dosyaları yalnızca kendi okulun içinde erişilebilir',
      },
    ],
  },
  {
    version: '2.9.7',
    date: '2026-11-18',
    features: [
      {
        icon: '📝',
        de: 'Einladung: Neue Mitglieder tragen Kontaktdaten, Bankverbindung und Erziehungsberechtigte selbst ein',
        en: 'Invitation: new members enter their contact details, bank account and guardians themselves',
        tr: 'Davet: Yeni üyeler iletişim bilgilerini, banka hesabını ve velilerini kendileri girer',
      },
      {
        icon: '🏦',
        de: 'Profil: Zahlungsdaten und Erziehungsberechtigte selbst ändern',
        en: 'Profile: change your payment details and guardians yourself',
        tr: 'Profil: Ödeme bilgilerini ve velileri kendin değiştir',
      },
      {
        icon: '🔒',
        de: 'Datenschutz: Mitgliederdaten nur noch für Berechtigte sichtbar, Datenexport vollständig',
        en: 'Privacy: member data only visible to authorised people, complete data export',
        tr: 'Gizlilik: Üye verileri yalnızca yetkililere görünür, eksiksiz veri dışa aktarımı',
      },
    ],
  },
  {
    version: '2.9.6',
    date: '2026-11-06',
    features: [
      {
        icon: '🎵',
        de: 'Lieder: Tonart, Takt, Tempo und Anmerkungen sichtbar, dazu Metronom, Transponieren, Akkord-Player und Filter nach Stimme',
        en: 'Songs: key, meter, tempo and remarks are visible, plus metronome, transpose, chord player and voice filter',
        tr: 'Şarkılar: Tonalite, ölçü, tempo ve açıklamalar görünür; ayrıca metronom, transpoze, akor çalar ve ses filtresi',
      },
      {
        icon: '✅',
        de: 'Anwesenheit: Stunden ohne Erfassung werden als offen angezeigt, nachträgliches Bearbeiten überschreibt keine Werte mehr',
        en: 'Attendance: lessons without a record show as open, later edits no longer overwrite values',
        tr: 'Yoklama: Kaydı olmayan dersler açık görünür, sonradan düzenleme artık değerlerin üzerine yazmaz',
      },
    ],
  },
  {
    version: '2.9.5',
    date: '2026-10-28',
    features: [
      {
        icon: '➕',
        de: 'Kurse und Events: Beim Hinzufügen von Liedern direkt ein neues Lied anlegen',
        en: 'Courses and events: create a new song right from the add-song dialog',
        tr: 'Kurslar ve etkinlikler: Şarkı eklerken doğrudan yeni şarkı oluştur',
      },
    ],
  },
  {
    version: '2.9.4',
    date: '2026-10-28',
    features: [
      {
        icon: '📝',
        de: 'Lied bearbeiten: Umschalter MD | Plain für den Liedtext wieder direkt neben Bearbeiten | Vorschau',
        en: 'Edit song: MD | Plain switch for the lyrics is back right next to Edit | Preview',
        tr: 'Şarkıyı düzenle: Şarkı sözü için MD | Plain anahtarı yeniden Düzenle | Önizleme yanında',
      },
    ],
  },
  {
    version: '2.9.3',
    date: '2026-10-28',
    features: [
      {
        icon: '🔑',
        de: 'Mitgliederverwaltung: Link zum Passwort-Zurücksetzen per E-Mail an ein Mitglied senden',
        en: 'Member management: send a member a password reset link by email',
        tr: 'Üye yönetimi: üyeye e-posta ile şifre sıfırlama bağlantısı gönder',
      },
    ],
  },
  {
    version: '2.9.2',
    date: '2026-10-28',
    features: [
      {
        icon: '🎼',
        de: 'Noten auf dem Beamer vom Handy steuern: weiterblättern, vergrößern und den Ausschnitt mit dem Finger verschieben',
        en: 'Control sheet music on the projector from your phone: turn pages, zoom in and move the visible area with your finger',
        tr: 'Projeksiyondaki notaları telefondan yönet: sayfa çevir, yakınlaştır ve görünen alanı parmağınla kaydır',
      },
      {
        icon: '📷',
        de: 'Live-Unterricht per QR-Code beitreten: Der Beamer zeigt Code und QR-Code jetzt immer an, und unter „Live-Unterricht beitreten“ gibt es einen Scanner',
        en: 'Join live lessons by QR code: the projector now always shows the code and QR code, and “Join live lesson” has a scanner',
        tr: 'Canlı derse QR kodla katıl: projeksiyon artık kodu ve QR kodu hep gösteriyor, “Canlı derse katıl” bölümünde tarayıcı var',
      },
    ],
  },
  {
    version: '2.9.1',
    date: '2026-10-28',
    features: [
      {
        icon: '🎨',
        de: 'Schulfarbe: Admins können unter Verwaltung → Schule eine eigene Akzentfarbe wählen – sie wird automatisch gut lesbar angepasst',
        en: 'School colour: admins can choose their own accent colour under Administration → School – it is adjusted automatically to stay easy to read',
        tr: 'Okul rengi: yöneticiler Yönetim → Okul altında kendi vurgu rengini seçebilir – okunabilirlik için otomatik olarak ayarlanır',
      },
      {
        icon: '📽',
        de: 'Der Beamer hat das neue Design: großer Code mit QR, große Schrift, Vollbild-Knopf',
        en: 'The projector screen has the new design: large code with QR, large text, full-screen button',
        tr: 'Projeksiyon ekranı yeni tasarımda: QR ile büyük kod, büyük yazı, tam ekran düğmesi',
      },
      {
        icon: '🌍',
        de: 'Zertifikat, Kursanmeldung und Aufnahmeantrag sind jetzt auch auf Englisch und Türkisch bedienbar; Impressum und Datenschutz im neuen Design',
        en: 'Certificate, course registration and membership application can now be used in English and Turkish; legal notice and privacy pages in the new design',
        tr: 'Sertifika, kurs kaydı ve üyelik başvurusu artık İngilizce ve Türkçe de kullanılabilir; künye ve gizlilik sayfaları yeni tasarımda',
      },
    ],
  },
  {
    version: '2.9.0',
    date: '2026-10-28',
    features: [
      {
        icon: '🫧',
        de: 'Neuer Glas-Effekt: Flächen und Menüleiste wirken jetzt wie durchscheinendes Glas. Die Stärke lässt sich unter „Ich“ → Darstellung einstellen oder ganz ausschalten',
        en: 'New glass effect: surfaces and the menu bar now look like translucent glass. Adjust its strength or turn it off under “Me” → Appearance',
        tr: 'Yeni cam efekti: yüzeyler ve menü çubuğu artık yarı saydam cam gibi görünüyor. Gücünü “Ben” → Görünüm altında ayarlayabilir veya kapatabilirsiniz',
      },
    ],
  },
  {
    version: '2.8.0',
    date: '2026-10-28',
    features: [
      {
        icon: '✨',
        de: 'Das neue Design ist jetzt für alle Standard – auch für Verwaltung, Vorstand und Eltern. Das klassische Design lässt sich weiterhin unter „Ich“ einschalten',
        en: 'The new design is now the default for everyone – including administration, board members and parents. You can still turn on the classic design under “Me”',
        tr: 'Yeni tasarım artık herkes için varsayılan – yönetim, yönetim kurulu ve veliler dahil. Klasik tasarımı yine “Ben” altında açabilirsiniz',
      },
      {
        icon: '🏛',
        de: 'Vorstand: eigener Bereich mit „Meine Aufgaben“, nächster Sitzung, Zielen, Protokollen und Inventar – Hinweise auf offene Aufgaben direkt auf der Startseite',
        en: 'Board: a dedicated area with “My tasks”, the next meeting, goals, minutes and inventory – open tasks are shown right on the home page',
        tr: 'Yönetim kurulu: “Görevlerim”, sonraki toplantı, hedefler, tutanaklar ve envanter içeren ayrı bir alan – açık görevler doğrudan ana sayfada',
      },
      {
        icon: '👨‍👩‍👧',
        de: 'Eltern sehen jetzt die Termine, Hausaufgaben und Anwesenheit ihrer Kinder, Veranstaltungen, Nachrichten und Dokumente',
        en: 'Parents can now see their children’s lessons, homework and attendance, as well as events, messages and documents',
        tr: 'Veliler artık çocuklarının derslerini, ödevlerini ve devam durumunu, ayrıca etkinlikleri, mesajları ve belgeleri görebilir',
      },
      {
        icon: '🪟',
        de: 'Formulare und Dialoge passen sich dem neuen Design an: größere Felder und Knöpfe, auf dem Handy als Blatt von unten',
        en: 'Forms and dialogs now match the new design: larger fields and buttons, shown as a sheet from the bottom on phones',
        tr: 'Formlar ve pencereler yeni tasarıma uyum sağlıyor: daha büyük alanlar ve düğmeler, telefonda alttan açılan sayfa olarak',
      },
      {
        icon: '🔑',
        de: 'Anmeldung, Passwort zurücksetzen, Schulwahl und Einladungen im neuen Design',
        en: 'Sign-in, password reset, school selection and invitations in the new design',
        tr: 'Giriş, şifre sıfırlama, okul seçimi ve davetler yeni tasarımda',
      },
    ],
  },
  {
    version: '2.7.0',
    date: '2026-10-28',
    features: [
      {
        icon: '✨',
        de: 'Für Lehrer jetzt komplett im neuen Design: Termine mit Wochenansicht, Lieder bearbeiten, Schüler, Nachrichten schreiben, Kurse anlegen und verwalten',
        en: 'Teachers now get the new design everywhere: schedule with week view, song editing, students, writing messages, creating and managing courses',
        tr: 'Öğretmenler için artık her yer yeni tasarımda: haftalık görünümlü takvim, şarkı düzenleme, öğrenciler, mesaj yazma, kurs oluşturma ve yönetme',
      },
      {
        icon: '🎤',
        de: 'Live-Unterricht im neuen Design – auch für Schüler und Gäste, die per Code beitreten',
        en: 'Live lessons in the new design – also for students and guests joining with a code',
        tr: 'Yeni tasarımda canlı ders – kodla katılan öğrenciler ve misafirler için de',
      },
      {
        icon: '🗓',
        de: 'Kurs verwalten: zusätzliche Stunden anlegen, Stunden für einen Zeitraum eintragen, Teilnehmer hinzufügen, Anwesenheitsliste herunterladen',
        en: 'Manage course: add extra lessons, schedule lessons for a period, add participants, download the attendance list',
        tr: 'Kursu yönet: ek ders ekleyin, bir dönem için ders planlayın, katılımcı ekleyin, yoklama listesini indirin',
      },
    ],
  },
  {
    version: '2.6.0',
    date: '2026-10-28',
    features: [
      {
        icon: '✨',
        de: 'Das neue Design ist jetzt Standard für Schüler und Lehrer – einfacher, größer, übersichtlicher. Wer lieber mit der bisherigen Ansicht arbeitet, schaltet unter „Ich“ das klassische Design ein',
        en: 'The new design is now the default for students and teachers – simpler, larger, clearer. If you prefer the previous view, turn on the classic design under “Me”',
        tr: 'Yeni tasarım artık öğrenciler ve öğretmenler için varsayılan – daha sade, daha büyük, daha anlaşılır. Önceki görünümü tercih ederseniz “Ben” altında klasik tasarımı açın',
      },
      {
        icon: '✅',
        de: 'Für Lehrer: Auf der Startseite stehen die nächste Stunde und alles, was noch zu erledigen ist. Anwesenheit, Notizen und Hausaufgaben trägst du mit „Stunde abschließen“ in einem Schritt ein',
        en: 'For teachers: the home page shows your next lesson and everything still to do. Record attendance, notes and homework in one step with “Finish lesson”',
        tr: 'Öğretmenler için: Ana sayfada bir sonraki ders ve yapılacak her şey görünür. Yoklama, notlar ve ödevleri “Dersi tamamla” ile tek adımda girin',
      },
      {
        icon: '🎵',
        de: 'Lieder nach Kurs filtern – unter „Lieder“ siehst du mit einem Tipp nur die Lieder eines Kurses',
        en: 'Filter songs by course – under “Songs”, one tap shows only the songs of a course',
        tr: 'Şarkıları kursa göre filtreleyin – “Şarkılar” altında tek dokunuşla yalnızca bir kursun şarkılarını görün',
      },
    ],
  },
  {
    version: '2.5.0',
    date: '2026-10-28',
    features: [
      {
        icon: '✨',
        de: 'Neues Design zum Ausprobieren – für Schüler gibt es eine neue, einfachere Ansicht mit vier Bereichen: Start, Termine, Lieder und Ich. Einschalten unter Einstellungen, zurückwechseln jederzeit möglich',
        en: 'Try the new design – students get a new, simpler view with four sections: Home, Schedule, Songs and Me. Turn it on in Settings and switch back at any time',
        tr: 'Yeni tasarımı deneyin – öğrenciler için dört bölümlü yeni ve daha sade bir görünüm: Ana sayfa, Randevular, Şarkılar ve Ben. Ayarlar\'dan açın, istediğiniz zaman geri dönün',
      },
    ],
  },
  {
    version: '2.4.0',
    date: '2026-10-28',
    features: [
      {
        icon: '🎤',
        de: 'Lieder vorschlagen – Schüler schlagen Lieder für ihren Kurs vor, gern mit Liedtext. Die Lehrkraft entscheidet, ob das Lied ins Repertoire kommt',
        en: 'Suggest songs – students suggest songs for their course, ideally with lyrics. The teacher decides whether the song goes into the repertoire',
        tr: 'Şarkı öner – öğrenciler kursları için, mümkünse sözleriyle birlikte şarkı önerir. Repertuvara eklenip eklenmeyeceğine öğretmen karar verir',
      },
      {
        icon: '📝',
        de: 'Textänderungen vorschlagen – Fehler im Liedtext entdeckt? Einfach korrigieren und vorschlagen. Die Lehrkraft sieht die Änderungen farbig markiert',
        en: 'Suggest text changes – found a mistake in the lyrics? Just correct it and suggest it. The teacher sees the changes highlighted in colour',
        tr: 'Metin değişikliği öner – sözlerde hata mı buldunuz? Düzeltip önerin. Öğretmen değişiklikleri renkli olarak görür',
      },
      {
        icon: '📂',
        de: 'Meine Dateien – eigene Dateien wie Übe-Aufnahmen oder Noten mit Notizen ablegen, mit oder ohne Stück. Du bestimmst, wer sie sehen darf',
        en: 'My files – store your own files such as practice recordings or annotated sheet music, with or without a piece. You decide who can see them',
        tr: 'Dosyalarım – çalışma kayıtları veya notlu partisyonlar gibi kendi dosyalarınızı parçalı ya da parçasız saklayın. Kimin görebileceğine siz karar verirsiniz',
      },
      {
        icon: '🔔',
        de: 'Für Lehrkräfte: offene Vorschläge als rote Zahl am Repertoire, als Kachel im Dashboard und als Hinweis direkt am Stück',
        en: 'For teachers: open suggestions shown as a red badge on Repertoire, as a dashboard tile and as a notice on the piece itself',
        tr: 'Öğretmenler için: bekleyen öneriler Repertuvar’da kırmızı rozet, panoda kutucuk ve doğrudan parçada uyarı olarak gösterilir',
      },
    ],
  },
  {
    version: '2.3.1',
    date: '2026-05-16',
    features: [
      {
        icon: '🎸',
        de: 'Akkord-Diagramme – Klick auf einen Akkord im ChordPro-Text zeigt Griffbild (Gitarre) und Klaviatur-Ansicht als Tooltip',
        en: 'Chord diagrams – click any chord in ChordPro text to see a guitar fingering diagram and piano keyboard view as a tooltip',
        tr: 'Akor diyagramları – ChordPro metnindeki herhangi bir akora tıklayarak gitar parmak izi ve piyano klavyesi görünümünü araç ipucu olarak göster',
      },
    ],
  },
  {
    version: '2.3.0',
    date: '2026-05-16',
    features: [
      {
        icon: '🎼',
        de: 'MusicXML-Notation – Partituren aus MuseScore & Co. direkt im Browser als interaktive Notenansicht (powered by Verovio)',
        en: 'MusicXML Notation – scores from MuseScore rendered directly in the browser as interactive sheet music (powered by Verovio)',
        tr: 'MusicXML Notasyonu – MuseScore partisyonları, tarayıcıda interaktif nota görünümü olarak (Verovio destekli)',
      },
      {
        icon: '🔍',
        de: 'MusicBrainz-Integration – Komponist, Tonart und Metadaten beim Bearbeiten eines Stücks automatisch befüllen',
        en: 'MusicBrainz integration – automatically fill in composer, key and metadata when editing a piece',
        tr: 'MusicBrainz entegrasyonu – eser düzenlerken besteci, tonalite ve meta verileri otomatik doldur',
      },
      {
        icon: '✨',
        de: 'Überarbeiteter Stück-Header – Titel in einer Zeile, harmonisches Layout mit klarer Aktionsleiste',
        en: 'Redesigned piece header – title on one line, harmonious layout with clear action bar',
        tr: 'Yeniden tasarlanan eser başlığı – tek satırda başlık, net eylem çubuğuyla uyumlu düzen',
      },
    ],
  },
  {
    version: '2.2.0',
    date: '2026-05-16',
    features: [
      {
        icon: '💶',
        de: 'Rechnungen – GoBD-konforme Rechnungen nach §14 UStG mit automatischer Nummerierung, Stornierung und PDF-Druck',
        en: 'Invoicing – GoBD-compliant invoices (§14 UStG) with automatic numbering, cancellation and PDF print',
        tr: 'Faturalama – GoBD uyumlu, §14 UStG kapsamında otomatik numaralı faturalar, iptal ve PDF yazdırma',
      },
      {
        icon: '📋',
        de: 'Interessenten-Pipeline – CRM-Timeline mit neuen Status (Kontaktiert, Angebot, Verloren) und Aktivitätsverlauf',
        en: 'Prospects pipeline – CRM timeline with new statuses (Contacted, Offer, Lost) and activity history',
        tr: 'Aday boru hattı – yeni durumlar (İletişime geçildi, Teklif, Kaybedildi) ve aktivite geçmişiyle CRM zaman çizelgesi',
      },
      {
        icon: '🔧',
        de: 'Tools für alle – Stimmgerät, Akkord-Transposer und Kapo-Rechner jetzt für alle Nutzerrollen in der Sidebar',
        en: 'Tools for everyone – tuner, chord transposer and capo calculator now available to all roles in the sidebar',
        tr: 'Herkes için araçlar – akort cihazı, akor transposer ve kapo hesaplayıcı artık tüm roller için kenar çubuğunda',
      },
      {
        icon: '🎼',
        de: 'Stücke: Takt und Anmerkungen – neue Felder für Taktart und freie Notizen pro Stück',
        en: 'Pieces: time signature and notes – new fields for time signature and free notes per piece',
        tr: 'Parçalar: ölçü ve notlar – her parça için ölçü ve serbest notlar için yeni alanlar',
      },
      {
        icon: '🧹',
        de: 'Navigation aufgeräumt – schlankere Sidebar, weniger Einträge pro Gruppe',
        en: 'Navigation cleaned up – slimmer sidebar, fewer entries per group',
        tr: 'Gezinti temizlendi – daha sade kenar çubuğu, grup başına daha az giriş',
      },
    ],
  },
  {
    version: '2.1.0',
    date: '2026-05-11',
    features: [
      {
        icon: '📺',
        de: 'Beamer-Modus – Projektor oder TV mit dem Unterrichtsmodus koppeln und Inhalte direkt anzeigen',
        en: 'Beamer mode – connect a projector or TV to teaching mode and display content directly',
        tr: 'Beamer modu – projektör veya TV\'yi ders moduna bağla ve içerikleri doğrudan görüntüle',
      },
      {
        icon: '🎵',
        de: 'Metronom mit BPM-Tap – direkt im Stück, inkl. Tempo-Label (Largo … Presto) und Speichern',
        en: 'Metronome with BPM tap – directly in the piece, with tempo label (Largo … Presto) and save',
        tr: 'BPM-Tap\'lı metronom – parçada doğrudan, tempo etiketi (Largo … Presto) ve kaydetme',
      },
      {
        icon: '🖨️',
        de: 'Konzertprogramm-Druck – druckbares Programm mit Schullogo direkt aus dem Event-Repertoire',
        en: 'Concert programme print – printable programme with school logo directly from event repertoire',
        tr: 'Konser programı baskısı – etkinlik repertuarından okul logolu yazdırılabilir program',
      },
      {
        icon: '♿',
        de: 'Barrierefreiheit & Große-Schrift-Modus – größere Touchflächen, ARIA-Labels, Zoom-Einstellung',
        en: 'Accessibility & large-text mode – larger touch targets, ARIA labels, zoom setting',
        tr: 'Erişilebilirlik ve büyük yazı modu – daha geniş dokunma alanları, ARIA etiketleri, zoom',
      },
      {
        icon: '🌐',
        de: 'Mehrsprachiger Stundenplan – Datum und Uhrzeit in der gewählten App-Sprache (DE/EN/TR)',
        en: 'Multilingual schedule – dates and times in the selected app language (DE/EN/TR)',
        tr: 'Çok dilli program – tarih ve saatler seçilen uygulama dilinde (DE/EN/TR)',
      },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-05-09',
    features: [
      {
        icon: '🏫',
        de: 'Multi-Tenancy – mehrere Musikschulen auf einer Plattform, sauber voneinander getrennt',
        en: 'Multi-tenancy – multiple music schools on one platform, cleanly separated',
        tr: 'Çok kiracılı yapı – tek platformda birden fazla müzik okulu, tamamen ayrı',
      },
      {
        icon: '📧',
        de: 'Einladungssystem – Mitglieder per E-Mail einladen oder direkt hinzufügen',
        en: 'Invitation system – invite members via email or add them directly',
        tr: 'Davet sistemi – üyeleri e-posta ile davet et veya doğrudan ekle',
      },
      {
        icon: '🔄',
        de: 'Schul-Wechsler – nahtlos zwischen Schulen wechseln (für Mitglieder in mehreren Schulen)',
        en: 'School switcher – seamlessly switch between schools (for members in multiple schools)',
        tr: 'Okul değiştirici – okullar arasında sorunsuz geçiş (birden fazla okuldaki üyeler için)',
      },
      {
        icon: '🛡️',
        de: 'Superadmin-Dashboard – alle Schulen verwalten, neue Schulen anlegen, Kontext wechseln',
        en: 'Superadmin dashboard – manage all schools, create new schools, switch context',
        tr: 'Süper yönetici paneli – tüm okulları yönet, yeni okul oluştur, bağlam değiştir',
      },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-05-08',
    features: [
      {
        icon: '👋',
        de: 'Willkommens-Tour für neue Schüler – 6-schrittiger Onboarding-Guide beim ersten Login',
        en: 'Welcome tour for new students – 6-step onboarding guide on first login',
        tr: 'Yeni öğrenciler için karşılama turu – ilk girişte 6 adımlı rehber',
      },
      {
        icon: '🗺️',
        de: 'Tour jederzeit neu starten – Button im Profil unter „Tour erneut starten"',
        en: 'Restart tour anytime – button in profile under "Restart tour"',
        tr: 'Turu istediğin zaman yeniden başlat – profilde "Turu yeniden başlat" butonu',
      },
      {
        icon: '🌍',
        de: 'Kursverwaltung vollständig übersetzt – alle Labels, Buttons und Meldungen in DE/EN/TR',
        en: 'Course management fully translated – all labels, buttons and messages in DE/EN/TR',
        tr: 'Ders yönetimi tam çeviri – tüm etiketler, butonlar ve mesajlar DE/EN/TR dilinde',
      },
      {
        icon: '📅',
        de: 'Stundenplan vollständig übersetzt – alle Texte und Aktionen in DE/EN/TR verfügbar',
        en: 'Schedule fully translated – all texts and actions available in DE/EN/TR',
        tr: 'Ders programı tam çeviri – tüm metinler ve işlemler DE/EN/TR dilinde mevcut',
      },
    ],
  },
  {
    version: '1.8.4',
    date: '2026-05-08',
    features: [
      {
        icon: '📥',
        de: 'Anwesenheitsübersicht als CSV exportieren – direkt aus dem Kurs-Detail',
        en: 'Export attendance overview as CSV – directly from course detail',
        tr: 'Devamsızlık özetini CSV olarak dışa aktar – kurs detayından doğrudan',
      },
      {
        icon: '🗑️',
        de: 'Nachrichten löschen – Nachrichten können jetzt einzeln entfernt werden',
        en: 'Delete messages – messages can now be removed individually',
        tr: 'Mesajları sil – mesajlar artık tek tek kaldırılabilir',
      },
      {
        icon: '📵',
        de: 'Offline-Banner – Hinweis wenn keine Internetverbindung besteht',
        en: 'Offline banner – notification when there is no internet connection',
        tr: 'Çevrimdışı banner – internet bağlantısı olmadığında bildirim',
      },
      {
        icon: '🙋',
        de: 'Schüler können sich für bevorstehende Stunden selbst entschuldigen',
        en: 'Students can excuse themselves for upcoming lessons',
        tr: 'Öğrenciler gelecek dersler için kendilerini mazur gösterebilir',
      },
      {
        icon: '⚙️',
        de: 'Theme & Sprache werden im Profil gespeichert – Einstellungen auf allen Geräten synchron',
        en: 'Theme & language saved to profile – settings synced across all devices',
        tr: 'Tema ve dil profile kaydedildi – ayarlar tüm cihazlarda senkronize',
      },
    ],
  },
  {
    version: '1.8.3',
    date: '2026-05-08',
    features: [
      {
        icon: '📲',
        de: 'PWA-Installationshinweis – App direkt zum Homescreen hinzufügen (Android & iOS)',
        en: 'PWA install prompt – add app directly to home screen (Android & iOS)',
        tr: 'PWA kurulum bildirimi – uygulamayı doğrudan ana ekrana ekle (Android & iOS)',
      },
      {
        icon: '🎨',
        de: 'Dynamische Statusbar-Farbe – passt sich automatisch dem gewählten Theme an',
        en: 'Dynamic status bar color – automatically adapts to the selected theme',
        tr: 'Dinamik durum çubuğu rengi – seçilen temaya otomatik uyum sağlar',
      },
      {
        icon: '⚙️',
        de: 'Einstellungen als natives Bottom Sheet auf Mobilgeräten, Tab-Bar mit Aktiv-Indikator',
        en: 'Settings as native bottom sheet on mobile, tab bar with active indicator',
        tr: 'Mobilde ayarlar için yerel alt sayfa, aktif göstergeli sekme çubuğu',
      },
    ],
  },
  {
    version: '1.8.2',
    date: '2026-05-08',
    features: [
      {
        icon: '🗺️',
        de: 'Veranstaltungsorte direkt in Google Maps öffnen – klickbarer Link in Karten & Stundenplan',
        en: 'Open event locations directly in Google Maps – clickable link in cards & schedule',
        tr: 'Etkinlik konumlarını doğrudan Google Maps\'te aç – kartlarda ve ders programında tıklanabilir bağlantı',
      },
      {
        icon: '📍',
        de: 'Strukturierte Adresseingabe (Straße, PLZ, Ort, Land) mit OpenStreetMap-Autocomplete',
        en: 'Structured address input (street, ZIP, city, country) with OpenStreetMap autocomplete',
        tr: 'Yapılandırılmış adres girişi (sokak, posta kodu, şehir, ülke) OpenStreetMap otomatik tamamlama ile',
      },
      {
        icon: '✨',
        de: 'UI-Aufwertung: Moderne StatCards mit Farbakzenten & Hover-Animationen, schlanke Scrollbar, Fokus-Ringe für Eingabefelder',
        en: 'UI upgrade: modern StatCards with color accents & hover animations, slim scrollbar, focus rings for inputs',
        tr: 'Arayüz güncellemesi: renk vurgulu & hover animasyonlu modern StatCard\'lar, ince kaydırma çubuğu, giriş alanları için odak halkaları',
      },
    ],
  },
  {
    version: '1.8.1',
    date: '2026-05-08',
    features: [
      {
        icon: '🌐',
        de: 'Unterrichtsmodus: Öffentliche Sessions – Gäste können ohne Staccato-Login per Code/QR beitreten',
        en: 'Teaching mode: public sessions – guests can join via code/QR without a Staccato login',
        tr: 'Öğretim modu: herkese açık oturumlar – misafirler Staccato girişi olmadan kod/QR ile katılabilir',
      },
      {
        icon: '⚡',
        de: 'Unterrichtsmodus: Laufende Session nach Seitenreload automatisch erkennen und fortsetzen',
        en: 'Teaching mode: automatically detect and resume an active session after page reload',
        tr: 'Öğretim modu: sayfa yenilendikten sonra aktif oturumu otomatik olarak algıla ve devam et',
      },
      {
        icon: '🔗',
        de: 'Nach dem Login landet man wieder auf der ursprünglich aufgerufenen Seite',
        en: 'After login, you are redirected back to the page you originally tried to open',
        tr: 'Giriş yaptıktan sonra açmaya çalıştığınız sayfaya geri yönlendirilirsiniz',
      },
    ],
  },
  {
    version: '1.7.1',
    date: '2026-05-06',
    features: [
      {
        icon: '📷',
        de: 'Inventar: Barcode / EAN beim Anlegen direkt per Kamera scannen',
        en: 'Inventory: scan barcode / EAN directly via camera when creating items',
        tr: 'Envanter: eşya oluştururken barkod / EAN\'ı kamera ile doğrudan tara',
      },
      {
        icon: '📦',
        de: 'Dashboard (Admin & Vorstand): neue Kachel zeigt den Gesamtwert des Inventars',
        en: 'Dashboard (admin & board): new tile shows the total value of the inventory',
        tr: 'Dashboard (yönetici & yönetim kurulu): yeni kart envanter toplam değerini gösteriyor',
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-05-05',
    features: [
      {
        icon: '📦',
        de: 'Inventar-Verwaltung: Gegenstände erfassen, kategorisieren, Zustand verfolgen und per QR-Code scannen',
        en: 'Inventory management: record items, categorise, track condition and scan via QR code',
        tr: 'Envanter yönetimi: eşyaları kaydet, kategorilere ayır, durumu takip et ve QR kodu ile tara',
      },
      {
        icon: '🔒',
        de: 'Bugfix: Datei-Upload im Repertoire und anderen Bereichen funktioniert wieder zuverlässig',
        en: 'Bugfix: file upload in repertoire and other areas works reliably again',
        tr: 'Hata düzeltme: repertuarda ve diğer alanlarda dosya yükleme yeniden güvenilir şekilde çalışıyor',
      },
    ],
  },
  {
    version: '1.6.2',
    date: '2026-05-05',
    features: [
      {
        icon: '🖱️',
        de: 'Dashboard: Veranstaltungs- und Stundenkarten sind jetzt anklickbar und führen direkt zur jeweiligen Seite',
        en: 'Dashboard: event and lesson cards are now clickable and navigate directly to the relevant page',
        tr: 'Gösterge paneli: etkinlik ve ders kartları artık tıklanabilir ve doğrudan ilgili sayfaya yönlendirir',
      },
    ],
  },
  {
    version: '1.6.1',
    date: '2026-05-05',
    features: [
      {
        icon: '🔐',
        de: 'Session-Stabilität: Login bleibt nach Browser-Neustart zuverlässig erhalten',
        en: 'Session stability: login is reliably preserved after browser restart',
        tr: 'Oturum kararlılığı: tarayıcı yeniden başlatıldıktan sonra giriş güvenilir biçimde korunur',
      },
      {
        icon: '✅',
        de: 'RSVP für Admins und bei öffentlichen Veranstaltungen für alle',
        en: 'RSVP for admins and for all on public events',
        tr: 'Yöneticiler için ve herkese açık etkinliklerde tüm kullanıcılar için RSVP',
      },
      {
        icon: '⚡',
        de: 'Schnellerer App-Start durch Code-Splitting aller Seiten',
        en: 'Faster app start through code-splitting of all pages',
        tr: 'Tüm sayfaların kod bölünmesiyle daha hızlı uygulama başlangıcı',
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-05-05',
    features: [
      {
        icon: '💬',
        de: 'Nachrichten-Modul: Broadcast, Kurs- und Direktnachrichten für alle Rollen',
        en: 'Messages module: broadcast, course and direct messages for all roles',
        tr: 'Mesaj modülü: tüm roller için yayın, kurs ve doğrudan mesajlar',
      },
      {
        icon: '📱',
        de: 'Nachrichten vollständig für Mobilgeräte optimiert',
        en: 'Messages fully optimised for mobile devices',
        tr: 'Mesajlar mobil cihazlar için tam olarak optimize edildi',
      },
    ],
  },
  {
    version: '1.5.1',
    date: '2026-05-04',
    features: [
      {
        icon: '📅',
        de: 'iCal-Kalenderabo: persönlichen Stundenplan und Events in Google, Apple & Outlook abonnieren',
        en: 'iCal calendar subscription: subscribe to your personal schedule and events in Google, Apple & Outlook',
        tr: 'iCal takvim aboneliği: kişisel ders programını ve etkinlikleri Google, Apple ve Outlook\'ta abone ol',
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-05-03',
    features: [
      {
        icon: '⚡',
        de: 'Seiten laden schneller: Daten bleiben 3 Minuten gecacht — kein erneutes Laden beim Zurücknavigieren',
        en: 'Pages load faster: data is cached for 3 minutes — no reload when navigating back',
        tr: 'Sayfalar daha hızlı yüklenir: veriler 3 dakika önbelleğe alınır — geri giderken yeniden yükleme yok',
      },
      {
        icon: '🛡️',
        de: 'Fehlermeldung statt weißem Bildschirm wenn eine Seite abstürzt',
        en: 'Error message instead of white screen when a page crashes',
        tr: 'Bir sayfa çöktüğünde beyaz ekran yerine hata mesajı',
      },
      {
        icon: '📱',
        de: 'Layout reagiert jetzt korrekt auf Bildschirmdrehung ohne Neu-laden',
        en: 'Layout now responds correctly to screen rotation without reload',
        tr: 'Düzen artık yeniden yükleme olmadan ekran döndürmeye doğru tepki veriyor',
      },
    ],
  },
  {
    version: '1.4.2',
    date: '2026-05-03',
    features: [
      {
        icon: '🔀',
        de: 'Liedtext: Freie Wahl zwischen Markdown-Formatierung und reinem Text (MD / Plain)',
        en: 'Lyrics: freely switch between Markdown formatting and plain text (MD / Plain)',
        tr: 'Şarkı sözleri: Markdown biçimlendirme ve düz metin arasında özgürce geçiş (MD / Plain)',
      },
    ],
  },
  {
    version: '1.4.1',
    date: '2026-05-03',
    features: [
      {
        icon: '⚙️',
        de: 'Schuleinstellungen: Name, Logo, Website, E-Mail, Telefon und Adresse direkt im Admin-Dashboard bearbeitbar',
        en: 'School settings: name, logo, website, email, phone and address now editable in the admin dashboard',
        tr: 'Okul ayarları: isim, logo, web sitesi, e-posta, telefon ve adres artık admin panelinde düzenlenebilir',
      },
      {
        icon: '✍️',
        de: 'Liedtext unterstützt jetzt Markdown: Abschnittstitel, Fettdruck, Trennlinien u.v.m.',
        en: 'Lyrics now support Markdown: section headings, bold text, dividers and more',
        tr: 'Şarkı sözleri artık Markdown destekler: bölüm başlıkları, kalın metin, ayırıcılar ve daha fazlası',
      },
      {
        icon: '👁',
        de: 'Liedtext-Editor mit Vorschau-Button und Markdown-Cheatsheet',
        en: 'Lyrics editor now has a preview button and a Markdown cheatsheet',
        tr: 'Şarkı sözleri editöründe önizleme butonu ve Markdown kılavuzu',
      },
      {
        icon: '🖼️',
        de: 'PDF-Export: Schullogo wird automatisch eingebettet (Logo in Schuleinstellungen hinterlegbar)',
        en: 'PDF export: school logo is automatically embedded (configurable in school settings)',
        tr: 'PDF dışa aktarma: okul logosu otomatik olarak eklenir (okul ayarlarında yapılandırılabilir)',
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-05-03',
    features: [
      {
        icon: '✏️',
        de: 'Stück-Metadaten (Titel, Komponist, Tonart, Tempo) nachträglich bearbeitbar',
        en: 'Piece metadata (title, composer, key, tempo) can now be edited',
        tr: 'Parça meta verileri (başlık, besteci, ton, tempo) artık düzenlenebilir',
      },
      {
        icon: '🔢',
        de: 'Veranstaltungs-Repertoire: Reihenfolge der Stücke per ▲/▼ sortierbar',
        en: 'Event repertoire: piece order can be rearranged with ▲/▼ buttons',
        tr: 'Etkinlik repertuarı: parça sırası ▲/▼ butonlarıyla düzenlenebilir',
      },
      {
        icon: '🎸',
        de: 'Neues Admin-Modul: Instrumente verwalten (Emoji, Mehrsprachig, Aktiv-Status)',
        en: 'New admin module: manage instruments (emoji, multilingual, active status)',
        tr: 'Yeni admin modülü: enstrümanları yönetin (emoji, çok dilli, aktif durum)',
      },
      {
        icon: '🎵',
        de: 'Kursanlage: Instrument-Auswahl zeigt jetzt nur Instrumente der eigenen Schule',
        en: "Course creation: instrument selector now shows only your school's instruments",
        tr: 'Ders oluşturma: enstrüman seçici artık yalnızca kendi okulunuzun enstrümanlarını gösterir',
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-05-03',
    features: [
      {
        icon: '📱',
        de: 'Datenladen nach Bildschirm-aus / Browser-Hintergrund zuverlässig behoben',
        en: 'Data loading after screen-off / browser background reliably fixed',
        tr: 'Ekran kapatma / tarayıcı arka planından sonra veri yükleme güvenilir şekilde düzeltildi',
      },
      {
        icon: '🔒',
        de: 'Live-Unterrichtssession bleibt beim Bildschirm-Einschalten aktiv',
        en: 'Live teaching session stays active when screen is turned back on',
        tr: 'Ekran açıldığında canlı ders oturumu aktif kalır',
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-05-03',
    features: [
      {
        icon: '📱',
        de: 'App-Refresh bei Rückkehr aus dem Hintergrund (mobile State)',
        en: 'App refresh when returning from background (mobile state)',
        tr: 'Arka plandan dönerken uygulama yenileme (mobil durum)',
      },
    ],
  },
  {
    version: '1.1.2',
    date: '2026-05-03',
    features: [
      {
        icon: '🎨',
        de: 'Login-Screen überarbeitet: animierte Noten, Farbverlauf, Mobile-Header',
        en: 'Login screen redesigned: animated notes, gradient, mobile header',
        tr: 'Giriş ekranı yenilendi: animasyonlu notalar, renk geçişi, mobil başlık',
      },
      {
        icon: '✨',
        de: '"Was ist neu?"-Anzeige beim Login und nach dem ersten Einloggen',
        en: '"What\'s new?" display on login and after first sign-in',
        tr: 'Giriş ekranında ve ilk girişten sonra "Yenilikler" gösterimi',
      },
      {
        icon: '🔍',
        de: 'Stunden: Jahr- und Monatsfilter, Status-Filter, kein Limit mehr',
        en: 'Lessons: year & month filter, status filter, no more 20-item limit',
        tr: 'Dersler: yıl & ay filtresi, durum filtresi, 20 öğe sınırı kaldırıldı',
      },
      {
        icon: '👥',
        de: 'Schülerliste: Filter nach Kurstyp (Einzel, Gruppe, Chor, Ensemble)',
        en: 'Student list: filter by course type (individual, group, choir, ensemble)',
        tr: 'Öğrenci listesi: ders türüne göre filtre (bireysel, grup, koro, topluluk)',
      },
      {
        icon: '📱',
        de: 'Mobile Stunden-Karte: Buttons in eigener Zeile, kein Überlauf mehr',
        en: 'Mobile lesson card: buttons in own row, no more overflow',
        tr: 'Mobil ders kartı: butonlar ayrı satırda, taşma sorunu giderildi',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-05-01',
    features: [
      {
        icon: '📱',
        de: 'PWA-Support: App kann jetzt auf dem Homescreen installiert werden',
        en: 'PWA support: the app can now be installed on your home screen',
        tr: 'PWA desteği: Uygulama artık ana ekrana kurulabilir',
      },
      {
        icon: '🎛️',
        de: 'Versionsnummer im mobilen Menü sichtbar',
        en: 'Version number shown in the mobile sidebar menu',
        tr: 'Mobil menüde sürüm numarası gösteriliyor',
      },
      {
        icon: '🐛',
        de: 'Diverse Bugfixes: State-Management, Navigation, Mobile-Optimierung',
        en: 'Various bug fixes: state management, navigation, mobile optimisation',
        tr: 'Çeşitli hata düzeltmeleri: durum yönetimi, navigasyon, mobil iyileştirmeler',
      },
      {
        icon: '📧',
        de: 'E-Mail-Versand (Passwort-Reset) zuverlässig repariert',
        en: 'E-mail delivery (password reset) reliably fixed',
        tr: 'E-posta gönderimi (şifre sıfırlama) güvenilir şekilde düzeltildi',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-04-01',
    features: [
      {
        icon: '🎉',
        de: 'Erster offizieller Release von Staccato',
        en: 'First official release of Staccato',
        tr: "Staccato'nun ilk resmi sürümü",
      },
      {
        icon: '🏫',
        de: 'Vollständiges Musikschul-Management: Kurse, Stunden, Anwesenheit',
        en: 'Complete music school management: courses, lessons, attendance',
        tr: 'Tam müzik okulu yönetimi: dersler, saatler, devam durumu',
      },
      {
        icon: '🎼',
        de: 'Repertoire-Verwaltung mit ChordPro, Noten-PDFs und Audio',
        en: 'Repertoire management with ChordPro, sheet music PDFs and audio',
        tr: "ChordPro, nota PDF'leri ve ses ile repertuar yönetimi",
      },
      {
        icon: '🎭',
        de: 'Events, RSVP und Live-Unterrichtsmodus',
        en: 'Events, RSVP and live teaching session mode',
        tr: 'Etkinlikler, RSVP ve canlı ders modu',
      },
    ],
  },
]
