# SÇD (2000/60/EC) Havza Önceliklendirme ve Karar Destek Sistemi

2000/60/EC sayılı Su Çerçeve Direktifi (SÇD) kapsamında **M:** sürücüsündeki klasör veya dosyaları tarayarak 4 ana başlık ve 16 hukuki kritere göre havza/alt havza önceliklerini objektif olarak belirleyen, ek kurulum gerektirmeyen (yerel PowerShell + web arayüzü) değerlendirme yazılımıdır.

## Başlatma
`Baslat.bat` dosyasına çift tıklayın. Tarayıcınızda otomatik olarak `http://localhost:8765/` adresi açılır.

## Özellikler
- **M: Sürücüsü Tarayıcısı ve Yerel Seçim:** `M: Gözat` ile uygulama içinden veya `Klasör Seç...` / `Dosya Seç...` ile doğrudan Windows penceresinden seçim yapabilirsiniz.
- **İki Tarama Modu:**
  - *Tek Havza (Klasör / Dosya)*: Seçili klasör veya dosyayı tek havza olarak değerlendirir.
  - *Alt Klasörleri Ayrı Havza Olarak Tara*: Örneğin `M:\Havzalar` altındaki her alt klasörü ayrı bir havza olarak puanlayıp sıralar.
- **16 SÇD Kriteri ve Hukuki Dayanak:**
  1. Hukuki Zorunluluk ve Statü Kriterleri (4 kriter)
  2. Durum, Risk ve Baskı–Etki Kriterleri (5 kriter)
  3. Ekonomik, Teknik ve Uygulanabilirlik Kriterleri (5 kriter)
  4. Mekânsal, Havza Ölçekli ve Sınıraşan Kriterler (2 kriter)
- **Kanıt Tabanlı Taslak Puanlama + Uzman Düzenlemesi:** `.csv`, `.json`, `.txt`, `.xml`, `.md`, `.geojson`, `.tsv` dosyaları taranarak 0–5 arası taslak puanlar ve kaynak kanıtları üretilir; tüm puan ve ağırlıklar arayüzden düzenlenebilir.
- **Dışa Aktarım:** Sonuçlar **CSV (Excel uyumlu UTF-8)**, **JSON** veya **Yazdır / PDF** olarak alınabilir.
