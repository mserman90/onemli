# SÇD (2000/60/EC) ve Türkiye Su Mevzuatı — Havza Önceliklendirme Sistemi (Vercel Web Sürümü)

**🌐 Canlı Yayın:** [https://scd-havza-oncelik-msermans-projects.vercel.app](https://scd-havza-oncelik-msermans-projects.vercel.app)  
**📄 Akademik Makale ve Kullanım Kılavuzu (PDF):** [https://scd-havza-oncelik-msermans-projects.vercel.app/kilavuz](https://scd-havza-oncelik-msermans-projects.vercel.app/kilavuz)

Avrupa Birliği **2000/60/EC sayılı Su Çerçeve Direktifi (SÇD)** ve **Türkiye'nin zorunlu su yönetimi mevzuatı** kapsamında havza ve alt havzaları **4 ana başlık / 16 hukuki kritere** göre objektif olarak önceliklendiren web tabanlı karar destek sistemi.

## Canlı Bağlantılar (Vercel)
- **Uygulama:** [scd-havza-oncelik-msermans-projects.vercel.app](https://scd-havza-oncelik-msermans-projects.vercel.app)
- **Akademik Makale ve Kullanım Kılavuzu (PDF):** [`/kilavuz`](https://scd-havza-oncelik-msermans-projects.vercel.app/kilavuz)

## Özellikler (Web ve Yerel Sürüm)
- **Örnek 4 Havza Yükle:** Sistemi anında örnek havza senaryosuyla test edin.
- **Manuel Havza Ekleme & Arama:** İstediğiniz kadar havza/alt havza ekleyip isimle filtreleyin, yeniden adlandırın.
- **Özelleştirilebilir Ağırlıklar:** Her kriter için kaydırıcı veya sayı kutusu ile ağırlık belirleyin, **%100'e Normalize Et** ile tek tıkla ölçekleyin *(ayarlar ve havzalar tarayıcıda `localStorage` ile saklanır)*.
- **0–5 Açıklamalı Puanlama, Uzman Notları ve Hukuki Uyarılar:** Canlı Türkçe puan etiketleri, kriter bazlı uzman gerekçe notları ve Madde 4(1) / Madde 7(3) / Madde 16 / Madde 3–13 uyarı bayrakları.
- **Karşılaştırma Grafikleri:** 4 ana başlık için çubuk grafik ve ilk 4 havza için SVG radar (örümcek) grafiği.
- **Dışa Aktarım:** Excel uyumlu **CSV (UTF-8 BOM)**, **JSON** (içe/dışa aktarım) ve **Yazdır / PDF**.
- **Yerel Disk / `M:\` Sürücüsü Taraması:** `Baslat.bat` (`server.ps1`) ile çalıştırıldığında yerel tarama paneli otomatik açılır; `.pdf` (varsa `pdftotext` ile), `.docx`, `.xlsx`, `.dbf`, `.geojson`, `.csv` gibi su yönetimi ve CBS dosyalarından anahtar kelime kanıtları çıkarır.

## Geliştirme ve Test
- **Puanlama Motoru:** [scoring.js](scoring.js) (tarayıcı ve Node.js uyumlu UMD modülü)
- **Birim Testleri:**
  ```bash
  node --test tests/scoring.test.js
  ```

## Otomatik Dağıtım
`main` dalına yapılan her `git push`, Vercel üzerinden otomatik olarak derlenir ve yayınlanır (`vercel.json` ile `/kilavuz` → `Makale_ve_Kullanim_Kilavuzu.html` yönlendirmesi tanımlıdır).
