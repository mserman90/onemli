(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ScdScoring = factory();
  }
}(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CATEGORIES = {
    1: { name: "1. Hukuki Zorunluluk ve Statü Kriterleri", color: "#0f766e", cls: "cat-1" },
    2: { name: "2. Durum, Risk ve Baskı–Etki Kriterleri", color: "#b45309", cls: "cat-2" },
    3: { name: "3. Ekonomik, Teknik ve Uygulanabilirlik Kriterleri", color: "#4338ca", cls: "cat-3" },
    4: { name: "4. Mekânsal, Havza Ölçekli ve Sınıraşan Kriterler", color: "#0369a1", cls: "cat-4" }
  };

  const CRITERIA = [
    { id: "k1_1", cat: 1, defaultWeight: 8, name: "Temel Tedbirler ve AB/TR Mevzuatına Uyum", legal: "AB: SÇD Md. 11(3)(a), Ek VI A, 91/271/EEC, 91/676/EEC, 2006/7/EC | TR: KAAY, Nitrat Yön., SKKY, Yüzme Suyu Yön.", desc: "Kentsel Atıksu, Nitrat, İçme Suyu, Yüzme Suyu ve SKKY deşarj standartlarından doğan yükümlülüklerin eksiksiz uygulanması (pazarlık konusu yapılmayan asgari taban)." },
    { id: "k1_2", cat: 1, defaultWeight: 10, name: "Bozulmanın Önlenmesi (Non-Deterioration)", legal: "AB: SÇD Md. 4(1) | TR: Yerüstü Su Kalitesi Yön. (YSKY), Havza Koruma ve YP Yön.", desc: "Mevcut durumun kötüleşmesini engellemek bağlayıcıdır; iyi veya yüksek durumdaki kütlelerin korunması, bozulmuş kütlelerin iyileştirilmesinden önce gelir." },
    { id: "k1_3", cat: 1, defaultWeight: 8, name: "Korunan Alan Hedefleri ve Sulak Alanlar", legal: "AB: SÇD Md. 4(1)(c), Md. 6, Ek IV, 92/43/EEC, 2009/147/EC | TR: Sulak Alanların Korunması Yön., 2873 s. Kanun", desc: "İçme suyu temin, ekonomik sucul tür, yüzme suyu, besin maddelerine duyarlı alanlar, sulak alanlar ve Natura 2000 alanlarının özel mevzuat hedefleri." },
    { id: "k1_4", cat: 1, defaultWeight: 7, name: "İçme Suyu Kütlelerinin Özel Koruması", legal: "AB: SÇD Md. 7(3), (EU) 2020/2184 | TR: İçme-Kullanma Suyu Havzalarının Korunması Yön.", desc: "İnsan tüketimi için su çekilen veya planlanan kütlelerde arıtma düzeyini azaltacak şekilde kalite bozulmasının ve koruma bandı ihlallerinin önlenmesi." },

    { id: "k2_1", cat: 2, defaultWeight: 9, name: "Mevcut Durum Sınıflandırması ve İzleme", legal: "AB: SÇD Md. 5, Ek V | TR: Yüzeysel ve Yeraltı Sularının İzlenmesine Dair Yön., YSKY", desc: "Yüzeysel sularda ekolojik ve kimyasal durum; yeraltı sularında miktar ve kimyasal durumun mevcut izleme seviyesi." },
    { id: "k2_2", cat: 2, defaultWeight: 9, name: "Hedefe Ulaşamama Riski", legal: "AB: SÇD Md. 5, Ek II | TR: Nehir Havza Yönetim Planı (NHYP) Teknik Usuller", desc: "İyi durumun altında olan veya planlama dönemi sonuna (ör. 2027) kadar hedefe ulaşamayacağı öngörülen risk altındaki kütleler." },
    { id: "k2_3", cat: 2, defaultWeight: 8, name: "Baskının Türü, Büyüklüğü ve Kaynağı", legal: "AB: SÇD Md. 5, Ek II, 2010/75/EU (IED) | TR: SKKY, BEKRA, Sanayi Kaynaklı Kirlilik Yön.", desc: "Noktasal/yayılı kirlilik, hidromorfolojik değişimler ve su çekimi baskılarının şiddeti; kaynakta kontrol (IED/BEKRA) önceliklidir." },
    { id: "k2_4", cat: 2, defaultWeight: 8, name: "Öncelikli Maddeler ve Tehlikeli Öncelikli Maddeler", legal: "AB: SÇD Md. 4(1)(a)(iv), Md. 16, 2008/105/EC | TR: YSKY (EK-5), Tehlikeli Maddeler Tebliği", desc: "Öncelikli maddelerin Çevre Kalite Standartlarına (ÇKS/EQS) uyumu; tehlikeli öncelikli maddelerin emisyon, deşarj ve kayıplarının durdurulması." },
    { id: "k2_5", cat: 2, defaultWeight: 6, name: "Yeraltı Sularında Kirlilik Eğiliminin Tersine Çevrilmesi", legal: "AB: SÇD Md. 4(1)(b)(iii), 2006/118/EC | TR: Yeraltı Sularının Kirlenmeye Karşı Korunması Yön., 167 s. Kanun", desc: "Yeraltı sularında belirgin ve sürekli artış eğilimlerinin (nitrat, tuzlanma vb.) tespit edilerek tersine çevrilmesi (trend reversal)." },

    { id: "k3_1", cat: 3, defaultWeight: 5, name: "Maliyet-Etkinlik Analizi", legal: "AB: SÇD Md. 11, Ek III | TR: Havza Yönetim Planı Tedbirler Programı", desc: "Aynı çevresel/ekolojik kazanımı en düşük toplam maliyetle sağlayan tedbirler programı kombinasyonunun seçilmesi." },
    { id: "k3_2", cat: 3, defaultWeight: 4, name: "Maliyetlerin Geri Kazanılması ve Kirleten Öder İlkesi", legal: "AB: SÇD Md. 9 | TR: 2872 s. Çevre Kanunu, 2560/5216/5393 s. Kanunlar (Su Tarifesi)", desc: "Çevresel ve kaynak maliyetleri dâhil geri kazanım, verimli su fiyatlandırması ve 2872 sayılı Kanun kapsamında kirleten öder ilkesi." },
    { id: "k3_3", cat: 3, defaultWeight: 4, name: "Teknik Uygulanabilirlik ve Doğal Koşullar", legal: "AB: SÇD Md. 4(4)-(5) | TR: YSKY İstisna ve Süre Uzatımı Hükümleri", desc: "Teknik imkânsızlık veya doğal iyileşme süresinin planlama dönemini aşması hâlinde süre uzatımı / düşük hedef gerekçelendirmesi." },
    { id: "k3_4", cat: 3, defaultWeight: 4, name: "Orantısız Maliyet", legal: "AB: SÇD Md. 4(4)-(5) | TR: YSKY Ekonomik Analiz ve İstisna Hükümleri", desc: "Tedbir maliyetinin çevresel ve sosyo-ekonomik faydalara kıyasla orantısız yüksek olması hâlinde muafiyet değerlendirmesi." },
    { id: "k3_5", cat: 3, defaultWeight: 3, name: "Üstün Kamu Yararı, Taşkın ve Yeni Modifikasyonlar", legal: "AB: SÇD Md. 4(7), 2007/60/EC (Taşkın) | TR: ÇED Yön., Taşkın Yönetim Planları", desc: "Sürdürülebilir kalkınma/üstün kamu yararı, taşkın/kuraklık yönetimi ve ÇED kapsamında daha iyi çevresel alternatif olmaması şartıyla istisna işletilmesi." },

    { id: "k4_1", cat: 4, defaultWeight: 3, name: "Sınıraşan Etki ve Uluslararası Koordinasyon", legal: "AB: SÇD Md. 3, Md. 13 | TR: İkili/Çok Taraflı Sınıraşan Su Anlaşmaları", desc: "Uluslararası nehir havzalarında komşu ülke su kütlelerini etkileyen tedbirlerin ortak planlanması ve koordinasyonu." },
    { id: "k4_2", cat: 4, defaultWeight: 4, name: "Kümülatif Etki ve Odak Alt Havza Yaklaşımı", legal: "AB: SÇD Md. 11, Ek VII | TR: Ulusal Su Planı, 25 Nehir Havzası Yönetim Planları", desc: "Aşağı havza, göl, geçiş ve kıyı suları üzerindeki birikimli etkiler ile baskıların yoğunlaştığı odak alt havzaların önceliklendirilmesi." }
  ];

  const PRESET_LABELS = {
    balanced: "Dengeli SÇD (Varsayılan)",
    legal: "Hukuki Zorunluluk Odaklı",
    risk: "Kirlilik ve Risk Odaklı",
    econ: "Ekonomik / Uygulanabilirlik",
    drinking: "İçme Suyu Koruması (Md. 7(3))",
    groundwater: "Kuraklık & Yeraltı Suyu",
    transboundary: "Sınıraşan & Kümülatif Etki",
    natura: "Korunan Alan / Sulak Alan"
  };

  function computeDefaultWeights() {
    const out = {};
    CRITERIA.forEach(c => { out[c.id] = c.defaultWeight; });
    return out;
  }

  function computeNormalizedWeights(weightsObj) {
    const total = CRITERIA.reduce((a, c) => a + (Number(weightsObj[c.id]) || 0), 0);
    if (total <= 0) return null;
    const out = {};
    let running = 0;
    CRITERIA.forEach((c, idx) => {
      if (idx === CRITERIA.length - 1) {
        out[c.id] = Math.max(0, Math.round((100 - running) * 10) / 10);
      } else {
        const nw = Math.round(((Number(weightsObj[c.id]) || 0) / total) * 1000) / 10;
        out[c.id] = nw;
        running += nw;
      }
    });
    return out;
  }

  function computePresetWeights(mode) {
    const catMult = {
      balanced:      { 1: 1,   2: 1,   3: 1,   4: 1 },
      legal:         { 1: 2.0, 2: 1.0, 3: 0.6, 4: 0.8 },
      risk:          { 1: 1.0, 2: 2.2, 3: 0.6, 4: 1.0 },
      econ:          { 1: 1.0, 2: 1.0, 3: 2.4, 4: 0.8 },
      drinking:      { 1: 1.5, 2: 1.1, 3: 0.7, 4: 0.8 },
      groundwater:   { 1: 1.0, 2: 1.4, 3: 0.8, 4: 1.0 },
      transboundary: { 1: 1.0, 2: 1.0, 3: 0.7, 4: 3.0 },
      natura:        { 1: 1.6, 2: 1.1, 3: 0.6, 4: 1.2 }
    }[mode] || { 1: 1, 2: 1, 3: 1, 4: 1 };

    const critBoost = {
      drinking:      { k1_4: 2.8, k1_2: 1.5, k2_4: 1.6 },
      groundwater:   { k2_5: 3.2, k2_3: 1.6, k3_3: 1.4 },
      transboundary: { k4_1: 3.5, k4_2: 2.0 },
      natura:        { k1_3: 3.0, k1_2: 1.8, k2_1: 1.5 }
    }[mode] || {};

    const raw = {};
    CRITERIA.forEach(c => {
      const boost = critBoost[c.id] || 1;
      raw[c.id] = Math.round(c.defaultWeight * catMult[c.cat] * boost * 10) / 10;
    });
    return computeNormalizedWeights(raw);
  }

  function getRecommendedMeasures(scores) {
    const s = scores || {};
    const list = [];
    if ((s.k1_1 || 0) >= 4) list.push("İleri Biyolojik AAT ve KAAY Uyum Yatırımları");
    if ((s.k1_2 || 0) >= 4) list.push("Bozulmayı Önleme İzleme ve Erken Uyarı Protokolü (YSKY)");
    if ((s.k1_3 || 0) >= 4) list.push("Korunan Alan / Sulak Alan Tampon Bölge Eylemleri");
    if ((s.k1_4 || 0) >= 4) list.push("İçme Suyu Havzası Özel Hüküm ve Koruma Bandı Denetimi");
    if ((s.k2_3 || 0) >= 4) list.push("İyi Tarım / Nitrat Eylem Planı ve Noktasal Deşarj Kontrolü");
    if ((s.k2_4 || 0) >= 4) list.push("Öncelikli/Tehlikeli Madde Kaynakta Azaltım (IED / BEKRA)");
    if ((s.k2_5 || 0) >= 4) list.push("Yeraltı Suyu Kirlilik Eğilimi Tersine Çevirme Programı");
    if ((s.k4_2 || 0) >= 4) list.push("Odak Alt Havza (Hotspot) Bütünleşik Eylem Paketi");
    if (list.length === 0) list.push("Mevcut iyi durumun korunması ve rutin izleme (SÇD Ek V)");
    return list;
  }

  function calcBasinMetrics(basin, weightsObj) {
    const scores = (basin && basin.scores) || {};
    const totalWeight = CRITERIA.reduce((acc, c) => acc + (Number(weightsObj[c.id]) || 0), 0) || 1;
    let weightedSum = 0;
    let filledCount = 0;
    const catSums = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const catMax = { 1: 0, 2: 0, 3: 0, 4: 0 };

    CRITERIA.forEach(c => {
      const w = Number(weightsObj[c.id]) || 0;
      catMax[c.cat] += w;
      const raw = scores[c.id];
      const isAssessed = raw !== null && raw !== undefined && raw !== "" && !Number.isNaN(Number(raw));
      if (isAssessed) {
        const s = Math.max(0, Math.min(5, Number(raw)));
        weightedSum += (s / 5) * w;
        catSums[c.cat] += (s / 5) * w;
        filledCount++;
      }
    });

    const totalScore = (weightedSum / totalWeight) * 100;
    const catPct = {};
    [1, 2, 3, 4].forEach(cat => {
      catPct[cat] = catMax[cat] > 0 ? (catSums[cat] / catMax[cat]) * 100 : 0;
    });

    const alerts = [];
    if ((Number(scores.k1_2) || 0) >= 4) alerts.push({ text: "Bozulma Riski (Md. 4(1))", cls: "tag-danger" });
    if ((Number(scores.k2_4) || 0) >= 4) alerts.push({ text: "Tehlikeli Madde (Md. 16)", cls: "tag-danger" });
    if ((Number(scores.k1_4) || 0) >= 4) alerts.push({ text: "İçme Suyu Koruması (Md. 7(3))", cls: "tag-warn" });
    if ((Number(scores.k4_1) || 0) >= 4) alerts.push({ text: "Sınıraşan Etki (Md. 3/13)", cls: "tag-warn" });
    if (alerts.length === 0) alerts.push({ text: "Kritik ihlal bayrağı yok", cls: "tag-ok" });

    const completenessPct = (filledCount / CRITERIA.length) * 100;

    return { totalScore, catPct, alerts, filledCount, completenessPct };
  }

  function computeSensitivityMatrix(basinList) {
    if (!Array.isArray(basinList) || basinList.length === 0) return { presets: [], rows: [] };
    const presetKeys = Object.keys(PRESET_LABELS);
    const presetWeights = {};
    presetKeys.forEach(k => { presetWeights[k] = computePresetWeights(k); });

    const matrix = basinList.map((b, idx) => ({
      idx,
      name: b.name || `Havza ${idx + 1}`,
      winCount: 0,
      ranksByPreset: {},
      scoresByPreset: {}
    }));

    presetKeys.forEach(k => {
      const ranked = basinList
        .map((b, idx) => ({ idx, score: calcBasinMetrics(b, presetWeights[k]).totalScore }))
        .sort((a, b) => b.score - a.score);
      ranked.forEach((entry, rankIdx) => {
        const row = matrix[entry.idx];
        row.ranksByPreset[k] = rankIdx + 1;
        row.scoresByPreset[k] = entry.score;
        if (rankIdx === 0) row.winCount++;
      });
    });

    matrix.forEach(row => {
      const ranks = Object.values(row.ranksByPreset);
      row.avgRank = ranks.reduce((a, b) => a + b, 0) / ranks.length;
      row.minRank = Math.min(...ranks);
      row.maxRank = Math.max(...ranks);
    });

    matrix.sort((a, b) => a.avgRank - b.avgRank || b.winCount - a.winCount);
    return { presets: presetKeys, rows: matrix };
  }

  const CRITERIA_KEYWORDS = {
    k1_1: ["kentsel atıksu", "kentsel atiksu", "kaay", "nitrat", "içme suyu", "icme suyu", "yüzme suyu", "yuzme suyu", "skky", "2872", "çevre kanunu", "kuşlar", "habitat", "ek vi", "temel tedbir", "uyum", "direktif", "91/271", "91/676", "98/83", "2006/7", "mevzuat", "arıtma", "aritma", "deşarj standardı"],
    k1_2: ["bozulma", "non-deterioration", "kötüleşme", "kotulesme", "madde 4(1)", "ysky", "yerüstü su kalitesi", "iyi durum", "yüksek durum", "koruma", "sınıf düşüşü", "statü kaybı", "bozulmanın önlenmesi"],
    k1_3: ["korunan alan", "natura 2000", "hassas alan", "besin maddesi", "duyarlı alan", "sulak alan", "2873", "ek iv", "özel koruma", "sucul tür", "yüzme alanı", "sit alanı", "milli park", "ramsar", "kuş cenneti"],
    k1_4: ["içme suyu", "icme suyu", "insan tüketimi", "su çekimi", "madde 7", "2020/2184", "arıtma düzeyi", "baraj gölü", "kaynak suyu", "içme suyu havzası", "mutlak koruma", "kısa mesafe", "orta mesafe", "uzun mesafe", "özel hüküm"],
    k2_1: ["ekolojik durum", "kimyasal durum", "miktar durumu", "zayıf durum", "kötü durum", "orta durum", "ek v", "ysky", "sınıflandırma", "izleme", "biyolojik kalite", "fizikokimyasal", "hidromorfolojik durum"],
    k2_2: ["risk", "risk altında", "hedefe ulaşamama", "2027", "ek ii", "nhyp", "muhtemelen risk", "yüksek risk", "kritik", "başarısızlık", "planlama dönemi", "çevresel hedef"],
    k2_3: ["noktasal", "yayılı", "kirlilik", "baskı", "baraj", "kanalizasyon", "taşkın", "hidromorfolojik", "su çekimi", "akış regülasyonu", "tarımsal", "sanayi", "ied", "bekra", "skky", "deşarj", "kaynakta kontrol"],
    k2_4: ["öncelikli madde", "tehlikeli", "2008/105", "çks", "eqs", "ağır metal", "cıva", "kadmiyum", "kurşun", "nikel", "pestisit", "pah", "madde 16", "emisyon", "kademeli azaltma", "durdurma", "mikrokirletici"],
    k2_5: ["yeraltı suyu", "yeralti suyu", "2006/118", "167 sayılı", "akifer", "trend", "eğilim", "tersine çevirme", "artış eğilimi", "nitrat artışı", "tuzlanma", "intrüzyon", "kuyular", "yeraltı kirlilik"],
    k3_1: ["maliyet-etkin", "maliyet etkin", "ek iii", "tedbirler programı", "tedbir maliyeti", "yatırım", "bütçe", "fayda-maliyet", "optimizasyon", "en düşük maliyet", "cost-effective"],
    k3_2: ["kirleten öder", "2872", "maliyet geri kazanım", "fiyatlandırma", "su ücreti", "tarife", "madde 9", "2560", "5216", "5393", "kaynak maliyeti", "çevresel maliyet", "sübvansiyon"],
    k3_3: ["teknik uygulanabilir", "süre uzatımı", "doğal koşul", "iyileşme süresi", "madde 4(4)", "madde 4(5)", "daha düşük hedef", "imkansız", "imkânsız", "jeolojik", "istisna"],
    k3_4: ["orantısız maliyet", "orantisiz maliyet", "muafiyet", "ekonomik yük", "sosyo-ekonomik", "maliyet aşımı", "ödeme gücü", "istisna", "revizyon"],
    k3_5: ["üstün kamu yararı", "madde 4(7)", "2007/60", "çed", "yeni modifikasyon", "fiziksel değişiklik", "hes", "baraj projesi", "taşkın koruma", "kuraklık", "alternatif", "azaltım tedbiri", "sürdürülebilir kalkınma"],
    k4_1: ["sınıraşan", "sinirasan", "uluslararası", "komşu ülke", "ortak planlama", "madde 3", "madde 13", "transboundary", "koordinasyon", "havza anlaşması"],
    k4_2: ["kümülatif", "kumulatif", "birikimli", "odak alt havza", "alt havza", "aşağı havza", "geçiş suyu", "kıyı suyu", "delta", "ek vii", "ulusal su planı", "havza ölçekli", "sıcak nokta", "hotspot"]
  };

  const NEGATION_PATTERNS = [
    "yoktur", "bulunmamaktadır", "bulunmamaktadir",
    "tespit edilmemiştir", "tespit edilmemistir",
    "risk altında değildir", "risk altinda degildir",
    "bozulma yok", "sorun yok"
  ];

  function scoreTextByCriteria(fileEntries) {
    const entries = Array.isArray(fileEntries) ? fileEntries : [];
    const combined = entries.map(e => `${e.name || ""}\n${e.text || ""}`.toLowerCase()).join("\n");
    const scores = {};
    const evidences = {};
    const matchCounts = {};

    CRITERIA.forEach(c => {
      const kws = CRITERIA_KEYWORDS[c.id] || [];
      let hits = 0;
      let negatedHits = 0;
      const hitKeywords = [];
      const samples = [];

      kws.forEach(kw => {
        if (!combined) return;
        const idx = combined.indexOf(kw);
        if (idx >= 0) {
          const sentStart = Math.max(0, combined.lastIndexOf(".", idx) + 1, idx - 30);
          const nextDot = combined.indexOf(".", idx + kw.length);
          const sentEnd = nextDot >= 0 ? Math.min(nextDot + 1, idx + kw.length + 60) : idx + kw.length + 60;
          const ctx = combined.slice(sentStart, sentEnd);
          const isNegated = NEGATION_PATTERNS.some(np => ctx.includes(np));
          if (isNegated) {
            negatedHits++;
          } else {
            hits++;
            if (hitKeywords.length < 4) hitKeywords.push(kw);
            if (samples.length < 3) {
              const matchedFile = entries.find(e => (`${e.name || ""}\n${e.text || ""}`.toLowerCase()).includes(kw));
              if (matchedFile) {
                const tag = `${matchedFile.name}: '${kw}'`;
                if (!samples.includes(tag)) samples.push(tag);
              }
            }
          }
        }
      });

      let score = null;
      if (hits === 0 && negatedHits > 0) score = 0;
      else if (hits === 1) score = 1;
      else if (hits > 1 && hits <= 3) score = 2;
      else if (hits > 3 && hits <= 5) score = 3;
      else if (hits > 5 && hits <= 8) score = 4;
      else if (hits > 8) score = 5;

      scores[c.id] = score;
      matchCounts[c.id] = hits;
      if (hitKeywords.length > 0) {
        const negNote = negatedHits > 0 ? ` (${negatedHits} olumsuz bağlam hariç tutuldu)` : "";
        const sampleStr = samples.length > 0 ? ` | Kaynak: ${samples.join("; ")}` : "";
        evidences[c.id] = `${hits} anahtar terim eşleşti (${hitKeywords.join(", ")})${negNote}${sampleStr}`;
      } else if (negatedHits > 0) {
        evidences[c.id] = `Terimler yalnızca olumsuz bağlamda geçti (${negatedHits} eşleşme hariç tutuldu)`;
      } else {
        evidences[c.id] = "Dosyalarda doğrudan eşleşen kanıt bulunamadı (uzman değerlendirmesi önerilir)";
      }
    });

    return { scores, evidences, matchCounts };
  }

  const TURKISH_BASINS = [
    { name: "Meriç-Ergene Havzası", patterns: ["meric", "meriç", "ergene"] },
    { name: "Marmara Havzası", patterns: ["marmara"] },
    { name: "Susurluk Havzası", patterns: ["susurluk"] },
    { name: "Kuzey Ege Havzası", patterns: ["kuzey ege"] },
    { name: "Gediz Havzası", patterns: ["gediz"] },
    { name: "Küçük Menderes Havzası", patterns: ["kucuk menderes", "küçük menderes"] },
    { name: "Büyük Menderes Havzası", patterns: ["buyuk menderes", "büyük menderes"] },
    { name: "Batı Akdeniz Havzası", patterns: ["bati akdeniz", "batı akdeniz"] },
    { name: "Antalya Havzası", patterns: ["antalya"] },
    { name: "Burdur Havzası", patterns: ["burdur"] },
    { name: "Akarçay Havzası", patterns: ["akarcay", "akarçay"] },
    { name: "Sakarya Havzası", patterns: ["sakarya"] },
    { name: "Batı Karadeniz Havzası", patterns: ["bati karadeniz", "batı karadeniz"] },
    { name: "Yeşilırmak Havzası", patterns: ["yesilirmak", "yeşilırmak"] },
    { name: "Kızılırmak Havzası", patterns: ["kizilirmak", "kızılırmak"] },
    { name: "Konya Kapalı Havzası", patterns: ["konya"] },
    { name: "Doğu Akdeniz Havzası", patterns: ["dogu akdeniz", "doğu akdeniz"] },
    { name: "Seyhan Havzası", patterns: ["seyhan"] },
    { name: "Asi Havzası", patterns: ["asi havza", "asi nehri", "asi kyp", "asi nhyp"] },
    { name: "Ceyhan Havzası", patterns: ["ceyhan"] },
    { name: "Fırat-Dicle Havzası", patterns: ["firat", "fırat", "dicle"] },
    { name: "Doğu Karadeniz Havzası", patterns: ["dogu karadeniz", "doğu karadeniz"] },
    { name: "Çoruh Havzası", patterns: ["coruh", "çoruh"] },
    { name: "Aras Havzası", regex: /(?:^|[^a-z0-9])aras(?:coruh|[^a-z0-9]|$)/ },
    { name: "Van Gölü Havzası", patterns: ["van golu", "van gölü"] }
  ];

  function detectBasinName(fileName) {
    const norm = String(fileName || "")
      .toLowerCase()
      .replace(/ı/g, "i")
      .replace(/İ/g, "i")
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c");
    for (const b of TURKISH_BASINS) {
      if (b.regex) {
        if (b.regex.test(norm)) return b.name;
      } else if (b.patterns.some(p => norm.includes(p.replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")))) {
        return b.name;
      }
    }
    return null;
  }

  return {
    CATEGORIES,
    CRITERIA,
    CRITERIA_KEYWORDS,
    PRESET_LABELS,
    TURKISH_BASINS,
    computeDefaultWeights,
    computeNormalizedWeights,
    computePresetWeights,
    getRecommendedMeasures,
    calcBasinMetrics,
    computeSensitivityMatrix,
    scoreTextByCriteria,
    detectBasinName
  };
}));
