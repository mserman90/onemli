param(
    [int]$Port = 8765,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$IndexPath = Join-Path $ScriptDir "index.html"

# Su yönetimi sektöründe kullanılan genişletilmiş dosya formatları
$TextExts = @(
    ".txt", ".csv", ".tsv", ".json", ".xml", ".md", ".log", ".html", ".htm", ".yaml", ".yml", ".ini", ".cfg", ".rtf",
    # CBS / GIS (metin & XML)
    ".geojson", ".kml", ".gml", ".gpx", ".wkt", ".prj", ".sld", ".qml", ".cpg", ".asc", ".grd", ".dem", ".qgs",
    # Hidroloji / Hidrolik / Su Kalitesi Modelleme (SWMM, EPANET, HEC-RAS, HEC-HMS, MIKE, SWAT)
    ".inp", ".rpt", ".basin", ".met", ".control", ".gage", ".dat", ".out", ".res", ".sim", ".pfs", ".p01", ".g01", ".f01", ".u01", ".b01", ".h01"
)
$ZipDocExts = @(".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp", ".kmz", ".qgz", ".zip")
$BinaryMetaExts = @(".pdf", ".shp", ".dbf", ".shx", ".gpkg", ".tif", ".tiff", ".nc", ".hdf", ".mxd", ".dfs0", ".dfs1", ".dfs2", ".dfs3", ".dwg", ".dxf", ".mdb", ".accdb")
$SupportedExts = $TextExts + $ZipDocExts + $BinaryMetaExts

function Read-WaterFileText {
    param([System.IO.FileInfo]$File)
    $ext = $File.Extension.ToLowerInvariant()
    $sb = New-Object System.Text.StringBuilder
    # Dosya adı ve yolu da anahtar kelime eşleşmesine dahil edilir (ör. "İçme_Suyu_Havzası.shp")
    $null = $sb.AppendLine($File.Name)

    if ($TextExts -contains $ext) {
        if ($File.Length -le 8MB) {
            try {
                $null = $sb.AppendLine([System.IO.File]::ReadAllText($File.FullName, [System.Text.Encoding]::UTF8))
            } catch {
                try {
                    $null = $sb.AppendLine([System.IO.File]::ReadAllText($File.FullName, [System.Text.Encoding]::Default))
                } catch {}
            }
        }
    }
    elseif ($ZipDocExts -contains $ext) {
        if ($File.Length -le 25MB) {
            try {
                $zip = [System.IO.Compression.ZipFile]::OpenRead($File.FullName)
                try {
                    $entries = $zip.Entries | Where-Object {
                        $n = $_.FullName.ToLowerInvariant()
                        ($n -like "word/document*.xml") -or
                        ($n -like "xl/sharedstrings.xml") -or
                        ($n -like "xl/worksheets/*.xml") -or
                        ($n -like "ppt/slides/*.xml") -or
                        ($n -eq "content.xml") -or
                        ($n -like "*.kml") -or
                        ($n -like "*.qgs") -or
                        ($n -like "*.csv") -or
                        ($n -like "*.txt") -or
                        ($n -like "*.json") -or
                        ($n -like "*.geojson")
                    } | Select-Object -First 30

                    foreach ($entry in $entries) {
                        if ($entry.Length -gt 3MB) { continue }
                        $sr = $null
                        try {
                            $sr = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
                            $raw = $sr.ReadToEnd()
                            # XML etiketlerini boşlukla değiştir ve XML varlıklarını çöz
                            $clean = [regex]::Replace($raw, "<[^>]+>", " ")
                            $clean = [System.Net.WebUtility]::HtmlDecode($clean)
                            $null = $sb.AppendLine($clean)
                        } finally {
                            if ($null -ne $sr) { $sr.Dispose() }
                        }
                    }
                } finally {
                    $zip.Dispose()
                }
            } catch {}
        }
    }
    elseif ($ext -eq ".dbf") {
        # Shapefile (.dbf) öznitelik tablosundan okunabilir metinleri çıkar
        if ($File.Length -le 20MB) {
            try {
                $bytes = [System.IO.File]::ReadAllBytes($File.FullName)
                $txt = [System.Text.Encoding]::UTF8.GetString($bytes)
                $matches = [regex]::Matches($txt, "[\p{L}\p{N}\s\-_/.,]{4,}")
                $count = 0
                foreach ($m in $matches) {
                    $null = $sb.Append($m.Value + " ")
                    $count++
                    if ($count -gt 4000) { break }
                }
            } catch {}
        }
    }
    elseif ($ext -eq ".pdf") {
        if ($File.Length -le 20MB) {
            $extractedWithTool = $false
            $pdfToText = Get-Command pdftotext -ErrorAction SilentlyContinue
            if ($null -ne $pdfToText) {
                try {
                    $out = & $pdfToText.Source -enc UTF-8 -q $File.FullName - 2>$null
                    if ($LASTEXITCODE -eq 0 -and $out) {
                        $null = $sb.AppendLine(($out -join "`n"))
                        $extractedWithTool = $true
                    }
                } catch {}
            }
            if (-not $extractedWithTool) {
                # Harici araç yoksa PDF içinden ham metin akışlarını tara
                try {
                    $bytes = [System.IO.File]::ReadAllBytes($File.FullName)
                    $latin = [System.Text.Encoding]::GetEncoding(28591).GetString($bytes)
                    $matches = [regex]::Matches($latin, "[\p{L}\p{N}\s\(\)\-\./,%:;]{5,}")
                    $count = 0
                    foreach ($m in $matches) {
                        $null = $sb.Append($m.Value + " ")
                        $count++
                        if ($count -gt 4000) { break }
                    }
                } catch {}
            }
        }
    }
    return $sb.ToString()
}

# 16 AB SÇD (2000/60/EC) ve Türkiye Zorunlu Su Mevzuatı kriterleri ve kanıt sözlüğü
$CriteriaDefs = @(
    @{
        id = "k1_1"; cat = 1; weight = 8
        name = "Temel Tedbirler ve AB/TR Mevzuatına Uyum"
        legal = "AB: SÇD Md. 11(3)(a), Ek VI A, 91/271/EEC, 91/676/EEC, 2006/7/EC | TR: KAAY, Nitrat Yön., SKKY, Yüzme Suyu Yön."
        keywords = @("kentsel atıksu", "kentsel atiksu", "kaay", "nitrat", "içme suyu", "icme suyu", "yüzme suyu", "yuzme suyu", "skky", "2872", "çevre kanunu", "kuşlar", "habitat", "ek vi", "temel tedbir", "uyum", "direktif", "91/271", "91/676", "98/83", "2006/7", "mevzuat", "arıtma", "aritma", "deşarj standardı")
    },
    @{
        id = "k1_2"; cat = 1; weight = 10
        name = "Bozulmanın Önlenmesi (Non-Deterioration)"
        legal = "AB: SÇD Md. 4(1) | TR: Yerüstü Su Kalitesi Yön. (YSKY), Havza Koruma ve YP Yön."
        keywords = @("bozulma", "non-deterioration", "kötüleşme", "kotulesme", "madde 4(1)", "ysky", "yerüstü su kalitesi", "iyi durum", "yüksek durum", "koruma", "sınıf düşüşü", "statü kaybı", "bozulmanın önlenmesi")
    },
    @{
        id = "k1_3"; cat = 1; weight = 8
        name = "Korunan Alan Hedefleri ve Sulak Alanlar"
        legal = "AB: SÇD Md. 4(1)(c), Md. 6, Ek IV, 92/43/EEC, 2009/147/EC | TR: Sulak Alanların Korunması Yön., 2873 s. Kanun"
        keywords = @("korunan alan", "natura 2000", "hassas alan", "besin maddesi", "duyarlı alan", "sulak alan", "2873", "ek iv", "özel koruma", "sucul tür", "yüzme alanı", "sit alanı", "milli park", "ramsar", "kuş cenneti")
    },
    @{
        id = "k1_4"; cat = 1; weight = 7
        name = "İçme Suyu Kütlelerinin Özel Koruması"
        legal = "AB: SÇD Md. 7(3), (EU) 2020/2184 | TR: İçme-Kullanma Suyu Havzalarının Korunması Yön."
        keywords = @("içme suyu", "icme suyu", "insan tüketimi", "su çekimi", "madde 7", "2020/2184", "arıtma düzeyi", "baraj gölü", "kaynak suyu", "içme suyu havzası", "mutlak koruma", "kısa mesafe", "orta mesafe", "uzun mesafe", "özel hüküm")
    },
    @{
        id = "k2_1"; cat = 2; weight = 9
        name = "Mevcut Durum Sınıflandırması ve İzleme"
        legal = "AB: SÇD Md. 5, Ek V | TR: Yüzeysel ve Yeraltı Sularının İzlenmesine Dair Yön., YSKY"
        keywords = @("ekolojik durum", "kimyasal durum", "miktar durumu", "zayıf durum", "kötü durum", "orta durum", "ek v", "ysky", "sınıflandırma", "izleme", "biyolojik kalite", "fizikokimyasal", "hidromorfolojik durum")
    },
    @{
        id = "k2_2"; cat = 2; weight = 9
        name = "Hedefe Ulaşamama Riski"
        legal = "AB: SÇD Md. 5, Ek II | TR: Nehir Havza Yönetim Planı (NHYP) Teknik Usuller"
        keywords = @("risk", "risk altında", "hedefe ulaşamama", "2027", "ek ii", "nhyp", "muhtemelen risk", "yüksek risk", "kritik", "başarısızlık", "planlama dönemi", "çevresel hedef")
    },
    @{
        id = "k2_3"; cat = 2; weight = 8
        name = "Baskının Türü, Büyüklüğü ve Kaynağı"
        legal = "AB: SÇD Md. 5, Ek II, 2010/75/EU (IED) | TR: SKKY, BEKRA, Sanayi Kaynaklı Kirlilik Yön."
        keywords = @("noktasal", "yayılı", "kirlilik", "baskı", "baraj", "kanalizasyon", "taşkın", "hidromorfolojik", "su çekimi", "akış regülasyonu", "tarımsal", "sanayi", "ied", "bekra", "skky", "deşarj", "kaynakta kontrol")
    },
    @{
        id = "k2_4"; cat = 2; weight = 8
        name = "Öncelikli Maddeler ve Tehlikeli Öncelikli Maddeler"
        legal = "AB: SÇD Md. 4(1)(a)(iv), Md. 16, 2008/105/EC | TR: YSKY (EK-5), Tehlikeli Maddeler Tebliği"
        keywords = @("öncelikli madde", "tehlikeli", "2008/105", "çks", "eqs", "ağır metal", "cıva", "kadmiyum", "kurşun", "nikel", "pestisit", "pah", "madde 16", "emisyon", "kademeli azaltma", "durdurma", "mikrokirletici")
    },
    @{
        id = "k2_5"; cat = 2; weight = 6
        name = "Yeraltı Sularında Kirlilik Eğiliminin Tersine Çevrilmesi"
        legal = "AB: SÇD Md. 4(1)(b)(iii), 2006/118/EC | TR: Yeraltı Sularının Kirlenmeye Karşı Korunması Yön., 167 s. Kanun"
        keywords = @("yeraltı suyu", "yeralti suyu", "2006/118", "167 sayılı", "akifer", "trend", "eğilim", "tersine çevirme", "artış eğilimi", "nitrat artışı", "tuzlanma", "intrüzyon", "kuyular", "yeraltı kirlilik")
    },
    @{
        id = "k3_1"; cat = 3; weight = 5
        name = "Maliyet-Etkinlik Analizi"
        legal = "AB: SÇD Md. 11, Ek III | TR: Havza Yönetim Planı Tedbirler Programı"
        keywords = @("maliyet-etkin", "maliyet etkin", "ek iii", "tedbirler programı", "tedbir maliyeti", "yatırım", "bütçe", "fayda-maliyet", "optimizasyon", "en düşük maliyet", "cost-effective")
    },
    @{
        id = "k3_2"; cat = 3; weight = 4
        name = "Maliyetlerin Geri Kazanılması ve Kirleten Öder İlkesi"
        legal = "AB: SÇD Md. 9 | TR: 2872 s. Çevre Kanunu, 2560/5216/5393 s. Kanunlar (Su Tarifesi)"
        keywords = @("kirleten öder", "2872", "maliyet geri kazanım", "fiyatlandırma", "su ücreti", "tarife", "madde 9", "2560", "5216", "5393", "kaynak maliyeti", "çevresel maliyet", "sübvansiyon")
    },
    @{
        id = "k3_3"; cat = 3; weight = 4
        name = "Teknik Uygulanabilirlik ve Doğal Koşullar"
        legal = "AB: SÇD Md. 4(4)-(5) | TR: YSKY İstisna ve Süre Uzatımı Hükümleri"
        keywords = @("teknik uygulanabilir", "süre uzatımı", "doğal koşul", "iyileşme süresi", "madde 4(4)", "madde 4(5)", "daha düşük hedef", "imkansız", "imkânsız", "jeolojik", "istisna")
    },
    @{
        id = "k3_4"; cat = 3; weight = 4
        name = "Orantısız Maliyet"
        legal = "AB: SÇD Md. 4(4)-(5) | TR: YSKY Ekonomik Analiz ve İstisna Hükümleri"
        keywords = @("orantısız maliyet", "orantisiz maliyet", "muafiyet", "ekonomik yük", "sosyo-ekonomik", "maliyet aşımı", "ödeme gücü", "istisna", "revizyon")
    },
    @{
        id = "k3_5"; cat = 3; weight = 3
        name = "Üstün Kamu Yararı, Taşkın ve Yeni Modifikasyonlar"
        legal = "AB: SÇD Md. 4(7), 2007/60/EC (Taşkın) | TR: ÇED Yön., Taşkın Yönetim Planları"
        keywords = @("üstün kamu yararı", "madde 4(7)", "2007/60", "çed", "yeni modifikasyon", "fiziksel değişiklik", "hes", "baraj projesi", "taşkın koruma", "kuraklık", "alternatif", "azaltım tedbiri", "sürdürülebilir kalkınma")
    },
    @{
        id = "k4_1"; cat = 4; weight = 3
        name = "Sınıraşan Etki ve Uluslararası Koordinasyon"
        legal = "AB: SÇD Md. 3, Md. 13 | TR: İkili/Çok Taraflı Sınıraşan Su Anlaşmaları"
        keywords = @("sınıraşan", "sinirasan", "uluslararası", "komşu ülke", "ortak planlama", "madde 3", "madde 13", "transboundary", "koordinasyon", "havza anlaşması")
    },
    @{
        id = "k4_2"; cat = 4; weight = 4
        name = "Kümülatif Etki ve Odak Alt Havza Yaklaşımı"
        legal = "AB: SÇD Md. 11, Ek VII | TR: Ulusal Su Planı, 25 Nehir Havzası Yönetim Planları"
        keywords = @("kümülatif", "kumulatif", "birikimli", "odak alt havza", "alt havza", "aşağı havza", "geçiş suyu", "kıyı suyu", "delta", "ek vii", "ulusal su planı", "havza ölçekli", "sıcak nokta", "hotspot")
    }
)

function Send-Json {
    param($Response, $Data, [int]$StatusCode = 200)
    $json = $Data | ConvertTo-Json -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = "application/json; charset=utf-8"
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $Response.OutputStream.Close()
}

function Read-RequestBody {
    param($Request)
    $reader = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
    $body = $reader.ReadToEnd()
    $reader.Close()
    return $body
}

function Analyze-TargetPath {
    param(
        [string]$TargetPath,
        [string]$DisplayName
    )

    if (-not (Test-Path -LiteralPath $TargetPath)) {
        return $null
    }

    $item = Get-Item -LiteralPath $TargetPath
    $files = @()
    if ($item.PSIsContainer) {
        $files = Get-ChildItem -LiteralPath $TargetPath -Recurse -File -ErrorAction SilentlyContinue |
            Where-Object {
                ($_.FullName -notmatch "\\(\.git|node_modules)\\") -and
                ($SupportedExts -contains $_.Extension.ToLowerInvariant())
            } |
            Select-Object -First 200
    } else {
        $files = @($item)
    }

    $totalBytes = 0
    $readCount = 0
    $combinedText = New-Object System.Text.StringBuilder
    $fileNames = @()
    $matchedSamples = @{}

    foreach ($c in $CriteriaDefs) {
        $matchedSamples[$c.id] = @()
    }

    foreach ($f in $files) {
        $fileNames += $f.Name
        if ($f.Length -gt 25MB) { continue } # Çok büyük dosyaları atla
        if ($totalBytes -gt 35MB) { break }
        try {
            $ext = $f.Extension.ToLowerInvariant()
            if ($SupportedExts -contains $ext) {
                $content = Read-WaterFileText -File $f
                $totalBytes += $f.Length
                $readCount++
                $lower = $content.ToLowerInvariant()
                $null = $combinedText.Append("`n" + $lower)

                foreach ($c in $CriteriaDefs) {
                    if ($matchedSamples[$c.id].Count -lt 3) {
                        foreach ($kw in $c.keywords) {
                            if ($lower.Contains($kw)) {
                                $tag = "$($f.Name): '$kw'"
                                if ($matchedSamples[$c.id] -notcontains $tag) {
                                    $matchedSamples[$c.id] += $tag
                                    break
                                }
                            }
                        }
                    }
                }
            }
        } catch {
            # Okunamayan dosyayı sessizce atla
        }
    }

    $allText = $combinedText.ToString()
    $scores = @{}
    $evidences = @{}
    $matchCounts = @{}
    $negationPatterns = @("yoktur", "bulunmamaktadır", "bulunmamaktadir", "tespit edilmemiştir", "tespit edilmemistir", "risk altında değildir", "risk altinda degildir", "bozulma yok", "sorun yok")

    foreach ($c in $CriteriaDefs) {
        $hits = 0
        $negatedHits = 0
        $hitKeywords = @()
        foreach ($kw in $c.keywords) {
            if ($allText.Length -gt 0) {
                $idx = $allText.IndexOf($kw)
                if ($idx -ge 0) {
                    $ctxStart = [math]::Max(0, $idx - 30)
                    $ctxLen = [math]::Min($allText.Length - $ctxStart, $kw.Length + 90)
                    $ctx = $allText.Substring($ctxStart, $ctxLen)
                    $isNegated = $false
                    foreach ($np in $negationPatterns) {
                        if ($ctx.Contains($np)) { $isNegated = $true; break }
                    }
                    if ($isNegated) {
                        $negatedHits++
                    } else {
                        $hits++
                        if ($hitKeywords.Count -lt 4) { $hitKeywords += $kw }
                    }
                }
            }
        }

        # Objektif 0-5 arası taslak puanlama (metin/veri kanıt yoğunluğuna göre)
        $score = $null
        if ($hits -eq 0 -and $negatedHits -gt 0) { $score = 0 }
        elseif ($hits -eq 1) { $score = 1 }
        elseif ($hits -le 3 -and $hits -gt 0) { $score = 2 }
        elseif ($hits -le 5 -and $hits -gt 0) { $score = 3 }
        elseif ($hits -le 8 -and $hits -gt 0) { $score = 4 }
        elseif ($hits -gt 8) { $score = 5 }

        $scores[$c.id] = $score
        $matchCounts[$c.id] = $hits
        if ($hitKeywords.Count -gt 0) {
            $sampleStr = ($matchedSamples[$c.id] -join "; ")
            $negNote = if ($negatedHits -gt 0) { " ($negatedHits olumsuz bağlam hariç tutuldu)" } else { "" }
            $evidences[$c.id] = "$hits anahtar terim eşleşti ($($hitKeywords -join ', '))$negNote" + $(if ($sampleStr) { " | Kaynak: $sampleStr" } else { "" })
        } elseif ($negatedHits -gt 0) {
            $evidences[$c.id] = "Terimler yalnızca olumsuz bağlamda geçti ($negatedHits eşleşme hariç tutuldu)"
        } else {
            $evidences[$c.id] = "Dosyalarda doğrudan eşleşen kanıt bulunamadı (uzman değerlendirmesi önerilir)"
        }
    }

    return @{
        name = if ($DisplayName) { $DisplayName } else { $item.Name }
        path = $TargetPath
        isFolder = $item.PSIsContainer
        totalFilesFound = $files.Count
        filesAnalyzed = $readCount
        fileList = ($fileNames | Select-Object -First 25)
        scores = $scores
        matchCounts = $matchCounts
        evidences = $evidences
    }
}

$Listener = $null
$Prefix = ""
for ($p = $Port; $p -le ($Port + 20); $p++) {
    try {
        $tryListener = New-Object System.Net.HttpListener
        $tryPrefix = "http://localhost:$p/"
        $tryListener.Prefixes.Add($tryPrefix)
        $tryListener.Start()
        $Listener = $tryListener
        $Prefix = $tryPrefix
        $Port = $p
        break
    } catch {
        if ($null -ne $tryListener) {
            try { $tryListener.Close() } catch {}
        }
    }
}
if ($null -eq $Listener) {
    Write-Host "Uygun boş port bulunamadı ($Port..$($Port+20))." -ForegroundColor Red
    exit 1
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  SÇD (2000/60/EC) Havza Önceliklendirme Sistemi Başlatıldı" -ForegroundColor Green
Write-Host "  Adres: $Prefix" -ForegroundColor Yellow
Write-Host "  Kapatmak için bu pencereyi kapatın veya Ctrl+C basın." -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan

if (-not $NoBrowser) {
    Start-Process $Prefix
}

try {
    while ($Listener.IsListening) {
        $Context = $Listener.GetContext()
        $Request = $Context.Request
        $Response = $Context.Response
        $UrlPath = $Request.Url.AbsolutePath

        try {
            if ($UrlPath -eq "/" -or $UrlPath -eq "/index.html") {
                if (Test-Path -LiteralPath $IndexPath) {
                    $bytes = [System.IO.File]::ReadAllBytes($IndexPath)
                    $Response.StatusCode = 200
                    $Response.ContentType = "text/html; charset=utf-8"
                    $Response.ContentLength64 = $bytes.Length
                    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
                    $Response.OutputStream.Close()
                } else {
                    Send-Json $Response @{ error = "index.html bulunamadı" } 404
                }
            }
            elseif ($UrlPath -eq "/scoring.js") {
                $ScoringPath = Join-Path $ScriptDir "scoring.js"
                if (Test-Path -LiteralPath $ScoringPath) {
                    $bytes = [System.IO.File]::ReadAllBytes($ScoringPath)
                    $Response.StatusCode = 200
                    $Response.ContentType = "application/javascript; charset=utf-8"
                    $Response.ContentLength64 = $bytes.Length
                    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
                    $Response.OutputStream.Close()
                } else {
                    Send-Json $Response @{ error = "scoring.js bulunamadı" } 404
                }
            }
            elseif ($UrlPath -eq "/kilavuz" -or $UrlPath -eq "/Makale_ve_Kullanim_Kilavuzu.html") {
                $ManualPath = Join-Path $ScriptDir "Makale_ve_Kullanim_Kilavuzu.html"
                if (Test-Path -LiteralPath $ManualPath) {
                    $bytes = [System.IO.File]::ReadAllBytes($ManualPath)
                    $Response.StatusCode = 200
                    $Response.ContentType = "text/html; charset=utf-8"
                    $Response.ContentLength64 = $bytes.Length
                    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
                    $Response.OutputStream.Close()
                } else {
                    Send-Json $Response @{ error = "Makale_ve_Kullanim_Kilavuzu.html bulunamadı" } 404
                }
            }
            elseif ($UrlPath -eq "/api/drives") {
                $drives = Get-PSDrive -PSProvider FileSystem | ForEach-Object {
                    @{
                        name = $_.Name
                        root = $_.Root
                        description = $_.Description
                        isM = ($_.Name -eq "M")
                    }
                }
                Send-Json $Response @{
                    drives = @($drives)
                    hasM = (Test-Path "M:\")
                    defaultPath = if (Test-Path "M:\") { "M:\" } else { "C:\" }
                }
            }
            elseif ($UrlPath -eq "/api/browse") {
                $reqPath = $Request.QueryString["path"]
                if ([string]::IsNullOrWhiteSpace($reqPath)) {
                    $reqPath = if (Test-Path "M:\") { "M:\" } else { "C:\" }
                }
                if (-not (Test-Path -LiteralPath $reqPath)) {
                    Send-Json $Response @{ error = "Klasör bulunamadı: $reqPath" } 404
                } else {
                    $parent = Split-Path -Path $reqPath -Parent
                    $dirs = Get-ChildItem -LiteralPath $reqPath -Directory -ErrorAction SilentlyContinue |
                        Sort-Object Name | Select-Object -First 200 |
                        ForEach-Object {
                            @{ name = $_.Name; path = $_.FullName; type = "folder" }
                        }
                    $files = Get-ChildItem -LiteralPath $reqPath -File -ErrorAction SilentlyContinue |
                        Sort-Object Name | Select-Object -First 200 |
                        ForEach-Object {
                            @{
                                name = $_.Name
                                path = $_.FullName
                                type = "file"
                                ext = $_.Extension.ToLowerInvariant()
                                sizeKB = [math]::Round($_.Length / 1KB, 1)
                                supported = ($SupportedExts -contains $_.Extension.ToLowerInvariant())
                            }
                        }
                    Send-Json $Response @{
                        currentPath = $reqPath
                        parentPath = $parent
                        folders = @($dirs)
                        files = @($files)
                    }
                }
            }
            elseif ($UrlPath -eq "/api/pick-folder" -and $Request.HttpMethod -eq "POST") {
                $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
                $dlg.Description = "Değerlendirilecek havza klasörünü seçin (M: sürücüsü)"
                if (Test-Path "M:\") { $dlg.SelectedPath = "M:\" }
                $topForm = New-Object System.Windows.Forms.Form
                $topForm.TopMost = $true
                $res = $dlg.ShowDialog($topForm)
                $topForm.Dispose()
                if ($res -eq [System.Windows.Forms.DialogResult]::OK) {
                    Send-Json $Response @{ selected = $true; path = $dlg.SelectedPath }
                } else {
                    Send-Json $Response @{ selected = $false; path = "" }
                }
            }
            elseif ($UrlPath -eq "/api/pick-file" -and $Request.HttpMethod -eq "POST") {
                $dlg = New-Object System.Windows.Forms.OpenFileDialog
                $dlg.Title = "Değerlendirilecek havza dosyasını seçin"
                if (Test-Path "M:\") { $dlg.InitialDirectory = "M:\" }
                $dlg.Filter = "Su Yönetimi Dosyaları (*.csv;*.xlsx;*.docx;*.pdf;*.geojson;*.kml;*.kmz;*.shp;*.gpkg;*.inp;*.rpt;*.json;*.xml;*.txt;*.zip;*.qgz)|*.csv;*.tsv;*.txt;*.json;*.xml;*.md;*.xlsx;*.docx;*.pptx;*.odt;*.ods;*.pdf;*.geojson;*.kml;*.kmz;*.gml;*.gpx;*.shp;*.dbf;*.gpkg;*.tif;*.tiff;*.nc;*.qgz;*.qgs;*.inp;*.rpt;*.basin;*.met;*.control;*.gage;*.dat;*.out;*.asc;*.grd;*.dem;*.zip|Tüm Dosyalar (*.*)|*.*"
                $topForm = New-Object System.Windows.Forms.Form
                $topForm.TopMost = $true
                $res = $dlg.ShowDialog($topForm)
                $topForm.Dispose()
                if ($res -eq [System.Windows.Forms.DialogResult]::OK) {
                    Send-Json $Response @{ selected = $true; path = $dlg.FileName }
                } else {
                    Send-Json $Response @{ selected = $false; path = "" }
                }
            }
            elseif ($UrlPath -eq "/api/drive" -and $Request.HttpMethod -eq "POST") {
                $body = Read-RequestBody $Request
                $payload = $body | ConvertFrom-Json
                $action = if ($payload.action) { [string]$payload.action } else { "analyze" }
                $folderId = [string]$payload.folderId
                if ($folderId -match "/folders/([a-zA-Z0-9_-]+)") { $folderId = $Matches[1] }
                elseif ($folderId -match "[?&]id=([a-zA-Z0-9_-]+)") { $folderId = $Matches[1] }
                if ([string]::IsNullOrWhiteSpace($folderId)) { $folderId = "19tlYdxRd11kXmrU1J7GJIqcA4FJwWSH7" }
                $mode = if ($payload.mode) { [string]$payload.mode } else { "subfolders" }
                $apiKey = if ($payload.apiKey) { [string]$payload.apiKey } else { [string]$env:GOOGLE_DRIVE_API_KEY }
                $accessToken = if ($payload.accessToken) { [string]$payload.accessToken } else { [string]$env:GOOGLE_DRIVE_ACCESS_TOKEN }

                $gdriveCmd = Get-Command gdrive -ErrorAction SilentlyContinue
                $useCli = [string]::IsNullOrWhiteSpace($apiKey) -and [string]::IsNullOrWhiteSpace($accessToken) -and ($null -ne $gdriveCmd)

                if (-not $useCli -and [string]::IsNullOrWhiteSpace($apiKey) -and [string]::IsNullOrWhiteSpace($accessToken)) {
                    Send-Json $Response @{ error = "Google Drive erişimi için API Anahtarı, OAuth Token veya yerel gdrive oturumu gereklidir." } 400
                } else {
                    function Get-DriveChildrenLocal {
                        param([string]$Fid)
                        if ($useCli) {
                            $raw = & $gdriveCmd.Source readonly ls $Fid --json 2>$null
                            if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($raw)) { return @() }
                            $parsed = $raw | ConvertFrom-Json
                            return @($parsed)
                        } else {
                            $q = [Uri]::EscapeDataString("'$Fid' in parents and trashed = false")
                            $u = "https://www.googleapis.com/drive/v3/files?q=$q&fields=files(id,name,mimeType,size)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true"
                            $headers = @{}
                            if ($accessToken) { $headers["Authorization"] = "Bearer $accessToken" }
                            else { $u += "&key=" + [Uri]::EscapeDataString($apiKey) }
                            $resp = Invoke-RestMethod -Uri $u -Headers $headers -Method Get
                            return @($resp.files)
                        }
                    }

                    function Get-DriveFolderNameLocal {
                        param([string]$Fid)
                        if ($useCli) {
                            $raw = & $gdriveCmd.Source readonly info $Fid --json 2>$null
                            if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($raw)) {
                                return ($raw | ConvertFrom-Json).name
                            }
                            return $Fid
                        } else {
                            $u = "https://www.googleapis.com/drive/v3/files/${Fid}?fields=id,name&supportsAllDrives=true"
                            $headers = @{}
                            if ($accessToken) { $headers["Authorization"] = "Bearer $accessToken" }
                            else { $u += "&key=" + [Uri]::EscapeDataString($apiKey) }
                            $resp = Invoke-RestMethod -Uri $u -Headers $headers -Method Get
                            return $resp.name
                        }
                    }

                    if ($action -eq "list") {
                        $fname = Get-DriveFolderNameLocal $folderId
                        $children = Get-DriveChildrenLocal $folderId
                        $folders = @($children | Where-Object { $_.mimeType -eq "application/vnd.google-apps.folder" } | ForEach-Object { @{ id = $_.id; name = $_.name } })
                        $files = @($children | Where-Object { $_.mimeType -ne "application/vnd.google-apps.folder" } | ForEach-Object { @{ id = $_.id; name = $_.name; mimeType = $_.mimeType; sizeKB = if ($_.size) { [math]::Round([double]$_.size / 1024, 1) } else { 0 } } })
                        Send-Json $Response @{ folderId = $folderId; folderName = $fname; folders = $folders; files = $files }
                    } else {
                        $targets = @()
                        if ($mode -eq "subfolders") {
                            $children = Get-DriveChildrenLocal $folderId
                            $targets = @($children | Where-Object { $_.mimeType -eq "application/vnd.google-apps.folder" } | Select-Object -First 25)
                        } else {
                            $fname = Get-DriveFolderNameLocal $folderId
                            $targets = @(@{ id = $folderId; name = $fname })
                        }

                        $negPatterns = @("yoktur", "bulunmamaktadır", "bulunmamaktadir", "tespit edilmemiştir", "tespit edilmemistir", "risk altında değildir", "risk altinda degildir", "bozulma yok", "sorun yok")
                        $results = @()
                        foreach ($t in $targets) {
                            $tChildren = Get-DriveChildrenLocal $t.id
                            $tFiles = @($tChildren | Where-Object { $_.mimeType -ne "application/vnd.google-apps.folder" })
                            $allText = (($tFiles | ForEach-Object { $_.name }) -join "`n").ToLowerInvariant()
                            $scores = @{}
                            $evidences = @{}
                            $matchCounts = @{}
                            foreach ($c in $CriteriaDefs) {
                                $hits = 0; $negHits = 0; $hitKws = @()
                                foreach ($kw in $c.keywords) {
                                    $idx = $allText.IndexOf($kw)
                                    if ($idx -ge 0) {
                                        $ctxStart = [math]::Max(0, $idx - 30)
                                        $ctxLen = [math]::Min($allText.Length - $ctxStart, $kw.Length + 90)
                                        $ctx = $allText.Substring($ctxStart, $ctxLen)
                                        $isNeg = $false
                                        foreach ($np in $negPatterns) { if ($ctx.Contains($np)) { $isNeg = $true; break } }
                                        if ($isNeg) { $negHits++ } else { $hits++; if ($hitKws.Count -lt 4) { $hitKws += $kw } }
                                    }
                                }
                                $sc = $null
                                if ($hits -eq 0 -and $negHits -gt 0) { $sc = 0 }
                                elseif ($hits -eq 1) { $sc = 1 }
                                elseif ($hits -le 3 -and $hits -gt 0) { $sc = 2 }
                                elseif ($hits -le 5 -and $hits -gt 0) { $sc = 3 }
                                elseif ($hits -le 8 -and $hits -gt 0) { $sc = 4 }
                                elseif ($hits -gt 8) { $sc = 5 }
                                $scores[$c.id] = $sc
                                $matchCounts[$c.id] = $hits
                                if ($hitKws.Count -gt 0) { $evidences[$c.id] = "$hits anahtar terim eşleşti ($($hitKws -join ', '))" }
                                else { $evidences[$c.id] = "Drive dosya adlarında doğrudan eşleşme yok (uzman değerlendirmesi önerilir)" }
                            }
                            $results += @{
                                name = $t.name
                                path = "Google Drive • $($t.id)"
                                isFolder = $true
                                totalFilesFound = $tFiles.Count
                                filesAnalyzed = $tFiles.Count
                                fileList = @($tFiles | Select-Object -First 25 | ForEach-Object { $_.name })
                                scores = $scores
                                matchCounts = $matchCounts
                                evidences = $evidences
                            }
                        }
                        Send-Json $Response @{ count = $results.Count; basins = @($results) }
                    }
                }
            }
            elseif ($UrlPath -eq "/api/analyze" -and $Request.HttpMethod -eq "POST") {
                $body = Read-RequestBody $Request
                $payload = $body | ConvertFrom-Json
                $targetPath = [string]$payload.path
                $mode = [string]$payload.mode # "single" | "subfolders"

                if ([string]::IsNullOrWhiteSpace($targetPath) -or -not (Test-Path -LiteralPath $targetPath)) {
                    Send-Json $Response @{ error = "Geçerli bir klasör veya dosya yolu belirtilmedi: $targetPath" } 400
                } else {
                    $results = @()
                    $item = Get-Item -LiteralPath $targetPath
                    if ($mode -eq "subfolders" -and $item.PSIsContainer) {
                        $subDirs = Get-ChildItem -LiteralPath $targetPath -Directory -ErrorAction SilentlyContinue |
                            Where-Object { $_.Name -notin @(".git", "node_modules", ".vscode", "__pycache__") -and -not $_.Name.StartsWith(".") } |
                            Sort-Object Name
                        foreach ($sd in $subDirs) {
                            $res = Analyze-TargetPath -TargetPath $sd.FullName -DisplayName $sd.Name
                            if ($null -ne $res) { $results += $res }
                        }
                    } else {
                        $res = Analyze-TargetPath -TargetPath $targetPath -DisplayName $item.Name
                        if ($null -ne $res) { $results += $res }
                    }
                    Send-Json $Response @{
                        count = $results.Count
                        basins = @($results)
                    }
                }
            }
            else {
                Send-Json $Response @{ error = "Bilinmeyen endpoint: $UrlPath" } 404
            }
        } catch {
            Send-Json $Response @{ error = $_.Exception.Message } 500
        }
    }
} finally {
    $Listener.Stop()
    $Listener.Close()
}
