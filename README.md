# SÇD (2000/60/EC) ve Türkiye Su Mevzuatı — Havza Önceliklendirme Sistemi (Vercel Web Sürümü)

**🌐 Canlı Yayın:** [https://scd-havza-oncelik-msermans-projects.vercel.app](https://scd-havza-oncelik-msermans-projects.vercel.app)  
**📄 Akademik Makale ve Kullanım Kılavuzu (PDF):** [https://scd-havza-oncelik-msermans-projects.vercel.app/kilavuz](https://scd-havza-oncelik-msermans-projects.vercel.app/kilavuz)

Avrupa Birliği **2000/60/EC sayılı Su Çerçeve Direktifi (SÇD)** ve **Türkiye'nin zorunlu su yönetimi mevzuatı** kapsamında havza ve alt havzaları **4 ana başlık / 16 hukuki kritere** göre objektif olarak önceliklendiren web tabanlı karar destek sistemi.

## Canlı Bağlantılar (Vercel)
- **Uygulama:** [scd-havza-oncelik-msermans-projects.vercel.app](https://scd-havza-oncelik-msermans-projects.vercel.app)
- **Akademik Makale ve Kullanım Kılavuzu (PDF):** [`/kilavuz`](https://scd-havza-oncelik-msermans-projects.vercel.app/kilavuz)

## Vercel Web Sürümünde Neler Yapılabilir?
- **Örnek 4 Havza Yükle:** Sistemi anında örnek havza senaryosuyla test edin.
- **Manuel Havza Ekleme & Arama:** İstediğiniz kadar havza/alt havza ekleyip isimle filtreleyin.
- **Özelleştirilebilir Ağırlıklar:** Her kriter için kaydırıcı veya sayı kutusu ile ağırlık belirleyin, **%100'e Normalize Et** ile tek tıkla ölçekleyin *(ayarlar tarayıcıda `localStorage` ile saklanır)*.
- **0–5 Açıklamalı Puanlama ve Hukuki Uyarılar:** Canlı Türkçe puan etiketleri ve Madde 4(1) / Madde 7(3) / Madde 16 / Madde 3–13 uyarı bayrakları.
- **Dışa Aktarım:** Excel uyumlu **CSV (UTF-8 BOM)**, **JSON** ve **Yazdır / PDF**.

> **Önemli Not:** Vercel sürümü bulut ortamında çalıştığından doğrudan yerel **`M:`** sürücüsüne erişmez. Yerel disk/ağ (`M:\`) üzerindeki klasör ve dosyaları otomatik taramak için ayrı oluşturulan **Yerel Sürüm** (`scd-havza-oncelik-yerel`) paketini kullanabilirsiniz.

## Otomatik Dağıtım
`main` dalına yapılan her `git push`, Vercel üzerinden otomatik olarak derlenir ve yayınlanır (`vercel.json` ile `/kilavuz` → `Makale_ve_Kullanim_Kilavuzu.html` yönlendirmesi tanımlıdır).
