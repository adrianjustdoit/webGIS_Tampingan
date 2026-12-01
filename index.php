<?php
require_once 'cek_sesi.php';
$terlogin = sudahLogin();
$namaUser = $terlogin ? $_SESSION['login_user'] : '';
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sistem Informasi Pertanahan - Desa Tampingan</title>

    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />

    <style>
        html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            font-family: 'Segoe UI', Arial, sans-serif;
            overflow: hidden;
        }
        #map {
            width: 100vw;
            height: 100vh;
            background: #e2e8f0;
        }
        .info-box {
            position: absolute;
            top: 12px;
            left: 60px;
            z-index: 1000;
            background: rgba(255, 255, 255, 0.96);
            padding: 8px 14px;
            border-radius: 6px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            border-left: 4px solid #1e3a8a;
            display: flex;
            align-items: center;
            gap: 14px;
        }
        .auth-bar {
            font-size: 11px;
            border-left: 1px solid #cbd5e1;
            padding-left: 12px;
        }
        .auth-bar a {
            color: #1e3a8a;
            font-weight: 600;
            text-decoration: none;
        }
        .tool-panel {
            position: absolute;
            top: 78px;
            left: 12px;
            z-index: 1000;
            background: rgba(255, 255, 255, 0.96);
            padding: 10px 12px;
            border-radius: 6px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            width: 245px;
            max-height: calc(100vh - 340px);
            overflow-y: auto;
            font-size: 12px;
            color: #0f172a;
        }
        .tool-section + .tool-section {
            margin-top: 10px;
            padding-top: 9px;
            border-top: 1px solid #e2e8f0;
        }
        .tool-panel h4 {
            margin: 0 0 7px 0;
            font-size: 12px;
            color: #1e3a8a;
        }
        .tool-row {
            display: flex;
            gap: 6px;
            margin-top: 4px;
        }
        .tool-panel input,
        .tool-panel select {
            width: 100%;
            box-sizing: border-box;
            padding: 4px 6px;
            font-size: 11px;
            border: 1px solid #cbd5e1;
            border-radius: 4px;
            margin-bottom: 5px;
            background: #ffffff;
            color: #0f172a;
        }
        .file-hint {
            font-size: 10px;
            color: #64748b;
            margin: -2px 0 6px 0;
            line-height: 1.35;
        }
        .tool-panel button {
            flex: 1;
            padding: 5px 8px;
            font-size: 11px;
            font-weight: 600;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            background: #1e3a8a;
            color: #ffffff;
        }
        .tool-panel button.active-mode {
            background: #15803d;
        }
        .tool-panel button.secondary {
            background: #64748b;
        }
        .tool-panel button.print-btn {
            background: #0f766e;
        }
        .tool-panel button.download-btn {
            background: #0369a1;
        }
        .search-results {
            margin-top: 6px;
            max-height: 125px;
            overflow-y: auto;
            border: 1px solid #e2e8f0;
            border-radius: 4px;
            background: #f8fafc;
            display: none;
        }
        .search-item {
            padding: 5px 7px;
            border-bottom: 1px solid #e2e8f0;
            font-size: 11px;
            cursor: pointer;
        }
        .search-item:last-child {
            border-bottom: none;
        }
        .search-item:hover {
            background: #e0e7ff;
        }
        .legend-box {
            background: rgba(255, 255, 255, 0.96);
            padding: 8px 12px;
            border-radius: 6px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            font-size: 11px;
            line-height: 1.45;
            color: #0f172a;
            max-width: 245px;
            max-height: 240px;
            overflow-y: auto;
        }
        .legend-group + .legend-group {
            margin-top: 6px;
            padding-top: 6px;
            border-top: 1px solid #e2e8f0;
        }
        .legend-title {
            font-weight: 700;
            color: #1e3a8a;
            margin-bottom: 3px;
            font-size: 11px;
        }
        .legend-item {
            display: flex;
            align-items: center;
            gap: 6px;
            margin: 2px 0;
        }
        .legend-swatch {
            display: inline-block;
            width: 12px;
            height: 12px;
            flex-shrink: 0;
            border-radius: 2px;
        }
        .legend-line {
            display: inline-block;
            width: 14px;
            height: 0;
            flex-shrink: 0;
        }
        .legend-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-weight: 700;
            font-size: 11px;
            color: #1e3a8a;
        }
        .legend-toggle-btn {
            background: #e2e8f0;
            color: #0f172a;
            border: none;
            border-radius: 4px;
            padding: 2px 6px;
            font-size: 10px;
            font-weight: 700;
            cursor: pointer;
            line-height: 1.2;
        }
        .legend-toggle-btn:hover {
            background: #cbd5e1;
        }
        .legend-body {
            margin-top: 6px;
        }
        .legend-box.collapsed {
            padding: 6px 10px;
            max-height: none;
            overflow: visible;
        }
        .legend-box.collapsed .legend-body {
            display: none;
        }
        .custom-toponim-marker {
            background: transparent;
            border: none;
        }
        .toponim-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: rgba(255, 255, 255, 0.94);
            padding: 1.5px 6px;
            border-radius: 8px;
            border: 1px solid #94a3b8;
            box-shadow: 0 1px 3px rgba(0,0,0,0.25);
            white-space: nowrap;
            max-width: 130px;
            overflow: hidden;
            text-overflow: ellipsis;
            font-size: 9px;
            font-weight: 600;
            color: #0f172a;
            line-height: 1.2;
        }
        .toponim-badge i {
            font-size: 10px;
            flex-shrink: 0;
        }
        .attr-table {
            border-collapse: collapse;
            width: 100%;
            font-size: 11px;
        }
        .attr-table td {
            padding: 3px 6px;
            border-bottom: 1px solid #e2e8f0;
            vertical-align: top;
        }
        .attr-table td:first-child {
            font-weight: 600;
            color: #334155;
            width: 45%;
        }

        @media print {
            .tool-panel,
            .auth-bar,
            .leaflet-control-layers,
            .leaflet-control-zoom,
            .leaflet-popup-pane {
                display: none !important;
            }
            html, body, #map {
                width: 100%;
                height: 100%;
            }
        }
    </style>
</head>
<body>

    <div class="info-box">
        <div>
            <h3 style="margin:0; font-size:15px;">Web GIS Pertanahan</h3>
            <small style="color:#475569;">Desa Tampingan, Kec. Tegalrejo, Kab. Magelang</small>
        </div>
        <div class="auth-bar">
            <?php if ($terlogin): ?>
                <div>Pengguna: <b><?= htmlspecialchars($namaUser, ENT_QUOTES, 'UTF-8') ?></b></div>
                <a href="login.php?logout=1"><i class="fa-solid fa-right-from-bracket"></i> Keluar</a>
            <?php else: ?>
                <a href="login.php"><i class="fa-solid fa-right-to-bracket"></i> Masuk</a>
            <?php endif; ?>
        </div>
    </div>

    <div class="tool-panel">
        <div class="tool-section">
            <h4><i class="fa-solid fa-ruler-combined"></i> Garis Ukur</h4>
            <div class="tool-row">
                <button type="button" id="btnUkurJarak">Ukur Jarak</button>
                <button type="button" id="btnUkurLuas">Ukur Luas</button>
            </div>
            <div class="tool-row">
                <button type="button" class="secondary" id="btnHapusUkur">Hapus Garis</button>
            </div>
            <div id="hasilUkur" style="margin-top:6px; font-size:11px; color:#0f172a;"></div>
        </div>

        <div class="tool-section">
            <h4><i class="fa-solid fa-magnifying-glass"></i> Cari Luas Lahan (m²)</h4>
            <input type="number" id="luasMin" placeholder="Luas minimum (m²), mis. 100" min="0" step="any">
            <input type="number" id="luasMax" placeholder="Luas maksimum (m²), mis. 1000" min="0" step="any">
            <div class="tool-row">
                <button type="button" id="btnCariLuas">Cari</button>
                <button type="button" class="secondary" id="btnResetLuas">Reset</button>
            </div>
            <div id="infoCariLuas" style="margin-top:6px; font-size:11px; color:#334155;"></div>
            <div id="hasilCariLuas" class="search-results"></div>
        </div>

        <div class="tool-section">
            <h4><i class="fa-solid fa-draw-polygon"></i> Digitasi Unsur</h4>
            <select id="pilihLayerDigitasi">
                <option value="bidang_tanah">Bidang Tanah (Poligon)</option>
                <option value="penggunaan_lahan">Penggunaan Lahan (Poligon)</option>
                <option value="jaringan_jalan">Jaringan Jalan (Garis)</option>
                <option value="toponim">Toponimi &amp; Sarana (Titik)</option>
            </select>
            <input type="text" id="namaDigitasi" placeholder="Nama / Pemilik / Keterangan">
            <input type="text" id="jenisHakDigitasi" placeholder="Jenis Hak / Penggunaan (opsional)">
            <div class="tool-row">
                <button type="button" id="btnMulaiDigitasi">Gambar</button>
                <button type="button" id="btnSimpanDigitasi">Simpan</button>
            </div>
            <div class="tool-row">
                <button type="button" class="download-btn" id="btnUnduhDigitasiGeoJSON">Unduh GeoJSON</button>
                <button type="button" class="download-btn" id="btnUnduhDigitasiKML">Unduh KML</button>
            </div>
            <div class="tool-row">
                <button type="button" class="secondary" id="btnBatalDigitasi">Batal</button>
            </div>
            <div id="infoDigitasi" style="margin-top:5px; font-size:11px; color:#334155;"></div>
        </div>

        <div class="tool-section">
            <h4><i class="fa-solid fa-file-arrow-up"></i> Unggah File</h4>
            <select id="pilihLayerUnggah">
                <option value="bidang_tanah">Bidang Tanah (Persil)</option>
                <option value="penggunaan_lahan">Penggunaan Lahan (PGT 2019)</option>
                <option value="jaringan_jalan">Jaringan Jalan</option>
                <option value="toponim">Toponimi &amp; Sarana</option>
                <option value="batas_admin">Batas Admin Desa</option>
            </select>
            <input type="file" id="inputFileUnggah" accept=".geojson,.json,.kml,.csv">
            <div class="file-hint">Format didukung: .geojson, .kml, .csv (maks. 5 MB)</div>
            <div class="tool-row">
                <button type="button" id="btnUnggahFile">Unggah</button>
            </div>
            <div id="infoUnggah" style="margin-top:5px; font-size:11px; color:#334155;"></div>
        </div>

        <div class="tool-section">
            <h4><i class="fa-solid fa-print"></i> Cetak &amp; Unduh Data</h4>
            <select id="pilihLayerEkspor">
                <option value="bidang_tanah">Bidang Tanah (Persil)</option>
                <option value="penggunaan_lahan">Penggunaan Lahan (PGT 2019)</option>
                <option value="jaringan_jalan">Jaringan Jalan</option>
                <option value="batas_admin">Batas Admin Desa</option>
                <option value="toponim">Toponimi &amp; Sarana</option>
            </select>
            <div class="tool-row">
                <button type="button" id="btnUnduhGeoJSON">GeoJSON</button>
                <button type="button" class="secondary" id="btnUnduhCSV">CSV</button>
            </div>
            <div class="tool-row">
                <button type="button" class="print-btn" id="btnCetakPeta"><i class="fa-solid fa-file-pdf"></i> Cetak Peta</button>
            </div>
            <div id="infoEkspor" style="margin-top:5px; font-size:11px; color:#334155;"></div>
        </div>
    </div>

    <div id="map"></div>

    <script>
        window.APP_AUTH = {
            loggedIn: <?= $terlogin ? 'true' : 'false' ?>,
            user: <?= json_encode($namaUser) ?>
        };
    </script>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script src="app.js?v=20261201l"></script>
</body>
</html>