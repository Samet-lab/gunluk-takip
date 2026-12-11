# Günlük Takip

Görev, alışkanlık, hedef, finans, yatırım, sağlık, eğitim, günlük ve raporları tek yerde takip eden kişisel uygulama. Derleme gerektirmez: düz HTML, CSS ve JavaScript.

## Dosyalar

| Dosya | Görev |
| --- | --- |
| `index.html` | Sayfa iskeleti: başlık, görünüm kapsayıcıları, alt bar, ekleme paneli |
| `css/style.css` | Tüm stiller (koyu tema, açık tema `:root[data-theme="light"]`) |
| `js/app.js` | Tüm uygulama mantığı (tek IIFE, bağımlılık yok) |
| `img/icon.svg` | Uygulama simgesi |
| `manifest.webmanifest`, `sw.js` | Telefona kurulum ve çevrimdışı çalışma (isteğe bağlı) |

Uygulamada resim yok; tüm simgeler kod içinde SVG olarak çizilir. Tek dış kaynak, Google Fonts'taki DM Sans yazı tipidir. Yüklenemezse sistem yazı tipine düşer, uygulama yine çalışır.

## Çalıştırma

1. ZIP'i bir klasöre aç.
2. En basit yol: `index.html` dosyasına çift tıkla. Veriler tarayıcıda saklanır. Ancak `file://` adresinde bazı tarayıcılar kayıt alanını farklı sayabilir, bu yüzden aşağıdaki yerel sunucu yolu önerilir.
3. Yerel sunucu: klasörde `python3 -m http.server 8080` çalıştır, tarayıcıda `http://localhost:8080` aç. (Node varsa `npx serve` de olur.)
4. Telefonda kullanmak için klasörü herhangi bir statik barındırmaya (GitHub Pages, Netlify, Cloudflare Pages, kendi sunucun) yükle. Adres `https://` olmalıdır. Tarayıcı menüsünden "Ana ekrana ekle" dersen uygulama gibi açılır ve çevrimdışı çalışır.

## Veri nasıl saklanıyor

Claude içinde veri, hesabına bağlı bir veritabanı belgesinde tutuluyordu. Bu paket Claude dışında çalışır ve veriyi tarayıcının `localStorage` alanında saklar:

- Anahtar: `gunluk-takip-v1`
- Değer: tek bir JSON nesnesi (aşağıdaki şema)
- Her değişiklikte `js/app.js` içindeki `save()` bu anahtarı günceller.
- Veri yalnızca o tarayıcıda ve o adreste durur. Başka cihazla eşitlenmez. Tarayıcı verilerini temizlersen silinir.

**Önemli:** Claude'daki mevcut verilerini bu kopyaya taşımak için önce Claude'daki uygulamada Ayarlar → "Tüm veri (JSON yedek)" ile yedek indir. Sonra bu kopyada Ayarlar → "Yedekten geri yükle" ile dosyayı seç. Düzenli yedek almanı öneririm.

Claude'daki sürüm, `claude.use("db")` ile `data/users/<kullanıcı-id>/state` belgesine aynı JSON'u yazıyordu. `init()` fonksiyonu Claude yoksa otomatik olarak `localStorage` kullanır. Bu nedenle kodda başka değişiklik gerekmez.

### Veri şeması (`state`)

Tüm tarihler `YYYY-AA-GG`, saatler `SS:DD`, para tutarları kuruş (tam sayı) olarak tutulur. Yatırım fiyatları ise ₺ cinsinden ondalıklıdır.

| Alan | İçerik |
| --- | --- |
| `goals[]` | `id, title, due, done, doneAt` |
| `tasks[]` | `id, text, goalId, date, time, daily, doneOn[], pri (high/mid/low), post` |
| `habits[]` | `id, name, per (day/week/month), target, doneOn[], start` |
| `expenses[]` | `id, store, cents, date, note, cat` |
| `incomes[]` | `id, source, cents, date, note` |
| `savings[]` | `id, title, target, saved, due, log[{date,cents}]` |
| `debts[]` | `id, who, cents, dir (owe/owed), due, note, paid, paidOn` |
| `trades[]` | `id, sym, side (buy/sell), qty, price, fee, date` |
| `prices{}` | Sembol → elle girilen güncel fiyat |
| `hlog[]` | Günlük sağlık kaydı: `date, weight, water, kcal, protein, carb, fat, sleep, steps` |
| `measures[]` | `id, date, waist, chest, hip, arm, thigh` |
| `workouts[]` | `id, date, name, ex[{name, sets[{reps, kg}]}]` |
| `plan[7]` | Pazartesiden pazara antrenman programı metinleri |
| `journal[]` | `date, mood (0-5), good, bad, learned, note` |
| `sessions[]` | Çalışma kayıtları: `id, date, subject, sec` |
| `books[]` | `id, title, total, read, log[{date,pages}]` |
| `events[]` | `id, kind, title, date, done` |
| `settings` | `studyGoalMin, budgetCents, theme, mods{}, home{}, health{}` |
| `timer` | Çalışan kronometre: `subject, acc, since, date` veya `null` |

Okuma sırasında `normalize()` eksik ya da bozuk alanları düzeltir; eski sürümlerin verileri bu yüzden sorunsuz açılır.

## Bildirimler

Uygulama telefona kendi bildirimini gönderemez. Ayarlar'daki "Hatırlatıcıları takvime aktar (.ics)" düğmesi, saatli görevleri takvim dosyası olarak indirir; telefonun takvimi saati gelince bildirim verir. Gerçek anlık bildirim (web push) için bir sunucu gerekir, pakete dahil değildir.

## Cihazlar arası eşitleme (isteğe bağlı)

Claude dışında eşitleme yoktur. İstersen `js/app.js` içindeki üç yeri bir arka uca bağlayabilirsin:

1. `save()` içinde `localStorage.setItem(...)` yerine (veya yanında) JSON'u sunucuna gönder.
2. `startLocal()` içinde açılışta sunucudan oku.
3. İki cihaz aynı anda yazarsa son yazan kazanır; çakışma çözümü yoktur.

Firebase, Supabase ya da kendi küçük bir API'n bunun için yeterlidir. Belge tek parçadır ve 256 KB sınırı Claude'a özeldir; kendi sunucunda bu sınır yoktur. Ayarlar'da gösterilen "Kayıt boyutu / 256 KB" uyarısını kendi ortamında kaldırabilirsin.

## Bilinen sınırlar

- Hisse fiyatları otomatik gelmez; güncel fiyatı kendin girersin.
- Şifreli not, Excel ve PDF dışa aktarma yoktur. CSV ve JSON vardır.
- Kullanıcı hesabı yoktur; veri, kullandığın tarayıcıya aittir.
