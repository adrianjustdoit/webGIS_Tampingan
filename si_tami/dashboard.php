<?php
require_once 'cek_sesi.php';

if (!sudahLogin()) {
    header('Location: login.php');
    exit;
}

$namaUser = htmlspecialchars((string)($_SESSION['login_user'] ?? 'Pengguna'), ENT_QUOTES, 'UTF-8');
$roleUser = htmlspecialchars((string)($_SESSION['role_user'] ?? 'Petugas'), ENT_QUOTES, 'UTF-8');

function urlAsetDashboard(string $namaBerkas): string
{
    return 'assets/' . rawurlencode($namaBerkas);
}

$urlBadge = urlAsetDashboard('badge logo SITAMI di pojok kiri atas.png');
$urlBg = urlAsetDashboard('latar belakang sawahkebun sayur & perbukitan.png');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dashboard - SITAMI (Sistem Informasi Tanah Tampingan)</title>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />

    <style>
        :root {
            --maroon-main: #35080f;
            --maroon-dark: #210408;
            --gold-accent: #cfa463;
            --cream-bg: rgba(248, 244, 236, 0.96);
            --card-bg: rgba(255, 255, 255, 0.96);
            --text-dark: #0f172a;
            --text-muted: #475569;
            --border-soft: #e2e8f0;
        }

        * {
            box-sizing: border-box;
        }

        html, body {
            margin: 0;
            padding: 0;
            min-height: 100vh;
            font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
            color: var(--text-dark);
            background:
                linear-gradient(180deg, rgba(16, 26, 18, 0.45) 0%, rgba(16, 26, 18, 0.62) 100%),
                url('<?= htmlspecialchars($urlBg, ENT_QUOTES, 'UTF-8') ?>') center center / cover no-repeat,
                linear-gradient(135deg, #273824 0%, #3d5434 100%);
        }

        .topbar {
            position: sticky;
            top: 0;
            z-index: 20;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px;
            padding: 12px 24px;
            background: rgba(255, 255, 255, 0.95);
            border-bottom: 3px solid var(--maroon-main);
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
        }

        .brand-wrap {
            display: flex;
            align-items: center;
            gap: 12px;
            text-decoration: none;
            color: var(--text-dark);
        }

        .brand-img {
            height: 46px;
            width: auto;
            object-fit: contain;
        }

        .brand-text-group h1 {
            margin: 0;
            font-family: 'Cinzel', Georgia, serif;
            font-size: 18px;
            font-weight: 800;
            color: var(--maroon-main);
            line-height: 1.1;
        }

        .brand-text-group small {
            font-size: 11.5px;
            color: var(--text-muted);
        }

        .topbar-actions {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }

        .user-pill {
            font-size: 12px;
            background: #f1f5f9;
            padding: 7px 12px;
            border-radius: 999px;
            border: 1px solid #cbd5e1;
        }

        .btn-nav {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 8px 14px;
            border-radius: 8px;
            font-size: 12px;
            font-weight: 700;
            text-decoration: none;
            border: none;
            cursor: pointer;
            transition: opacity 0.15s ease, transform 0.1s ease;
        }

        .btn-nav:hover {
            opacity: 0.92;
        }

        .btn-map {
            background: var(--maroon-main);
            color: #f8fafc;
        }

        .btn-logout {
            background: #dc2626;
            color: #ffffff;
        }

        .dashboard-container {
            max-width: 1160px;
            margin: 28px auto;
            padding: 0 20px 36px;
        }

        .welcome-banner {
            background: var(--cream-bg);
            border-left: 6px solid var(--gold-accent);
            border-radius: 12px;
            padding: 20px 24px;
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.22);
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 16px;
            margin-bottom: 24px;
        }

        .welcome-banner h2 {
            margin: 0 0 4px 0;
            font-size: 20px;
            color: var(--maroon-main);
        }

        .welcome-banner p {
            margin: 0;
            font-size: 13px;
            color: var(--text-muted);
        }

        .section-title {
            margin: 0 0 12px 0;
            font-size: 14px;
            font-weight: 700;
            color: #ffffff;
            text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
            letter-spacing: 0.3px;
        }

        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
            gap: 14px;
            margin-bottom: 26px;
        }

        .stat-card {
            background: var(--card-bg);
            border-radius: 12px;
            padding: 16px 18px;
            box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
            border-top: 4px solid var(--maroon-main);
        }

        .stat-label {
            font-size: 11.5px;
            font-weight: 600;
            color: var(--text-muted);
            margin-bottom: 6px;
        }

        .stat-value {
            font-size: 24px;
            font-weight: 800;
            color: var(--text-dark);
        }

        .stat-sub {
            font-size: 11px;
            color: #64748b;
            margin-top: 4px;
        }

        .shortcuts-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
            gap: 16px;
        }

        .shortcut-card {
            background: var(--card-bg);
            border-radius: 12px;
            padding: 18px;
            box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 12px;
        }

        .shortcut-head {
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .shortcut-icon {
            width: 38px;
            height: 38px;
            border-radius: 9px;
            background: rgba(53, 8, 15, 0.1);
            color: var(--maroon-main);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            flex-shrink: 0;
        }

        .shortcut-card h3 {
            margin: 0;
            font-size: 14px;
            color: var(--text-dark);
        }

        .shortcut-card p {
            margin: 0;
            font-size: 12px;
            color: var(--text-muted);
            line-height: 1.45;
        }

        .shortcut-link {
            align-self: flex-start;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 12px;
            font-weight: 700;
            color: var(--maroon-main);
            text-decoration: none;
        }

        .shortcut-link:hover {
            text-decoration: underline;
        }
    </style>
</head>
<body>
    <header class="topbar">
        <a href="dashboard.php" class="brand-wrap">
            <img
                src="<?= htmlspecialchars($urlBadge, ENT_QUOTES, 'UTF-8') ?>"
                alt="SITAMI"
                class="brand-img"
                onerror="this.style.display='none';"
            >
            <div class="brand-text-group">
                <h1>SITAMI DASHBOARD</h1>
                <small>Sistem Informasi Tanah Tampingan &bull; Kec. Tegalrejo, Kab. Magelang</small>
            </div>
        </a>

        <div class="topbar-actions">
            <span class="user-pill">
                <i class="fa-solid fa-user-check"></i> <b><?= $namaUser ?></b> (<?= $roleUser ?>)
            </span>
            <a href="index.php" class="btn-nav btn-map">
                <i class="fa-solid fa-map-location-dot"></i> Buka Peta Interaktif
            </a>
            <a href="login.php?logout=1" class="btn-nav btn-logout">
                <i class="fa-solid fa-right-from-bracket"></i> Keluar
            </a>
        </div>
    </header>

    <main class="dashboard-container">
        <section class="welcome-banner">
            <div>
                <h2>Selamat datang kembali, <?= $namaUser ?>!</h2>
                <p>Pantau ringkasan data spasial pertanahan Desa Tampingan lalu lanjutkan ke peta untuk digitasi, unggah berkas, atau unduh data.</p>
            </div>
            <a href="index.php" class="btn-nav btn-map" style="padding:10px 18px; font-size:13px;">
                <i class="fa-solid fa-draw-polygon"></i> Masuk ke Workspace Peta
            </a>
        </section>

        <h3 class="section-title"><i class="fa-solid fa-database"></i> Ringkasan Unsur Spasial Basis Data</h3>
        <section class="stats-grid" id="gridStatistikLayer">
            <div class="stat-card" data-layer="bidang_tanah">
                <div class="stat-label">Bidang Tanah (Persil)</div>
                <div class="stat-value" id="count-bidang_tanah">...</div>
                <div class="stat-sub">Poligon hak &amp; penguasaan tanah</div>
            </div>
            <div class="stat-card" data-layer="penggunaan_lahan">
                <div class="stat-label">Penggunaan Lahan</div>
                <div class="stat-value" id="count-penggunaan_lahan">...</div>
                <div class="stat-sub">Poligon tutupan / penggunaan lahan</div>
            </div>
            <div class="stat-card" data-layer="jaringan_jalan">
                <div class="stat-label">Jaringan Jalan</div>
                <div class="stat-value" id="count-jaringan_jalan">...</div>
                <div class="stat-sub">Garis akses &amp; jalan desa</div>
            </div>
            <div class="stat-card" data-layer="toponim">
                <div class="stat-label">Toponimi &amp; Sarana</div>
                <div class="stat-value" id="count-toponim">...</div>
                <div class="stat-sub">Titik fasilitas &amp; nama tempat</div>
            </div>
            <div class="stat-card" data-layer="batas_admin">
                <div class="stat-label">Batas Administrasi</div>
                <div class="stat-value" id="count-batas_admin">...</div>
                <div class="stat-sub">Batas wilayah administratif</div>
            </div>
        </section>

        <h3 class="section-title"><i class="fa-solid fa-bolt"></i> Pintasan Fitur Utama</h3>
        <section class="shortcuts-grid">
            <div class="shortcut-card">
                <div class="shortcut-head">
                    <span class="shortcut-icon"><i class="fa-solid fa-draw-polygon"></i></span>
                    <h3>Digitasi &amp; Unduh Unsur</h3>
                </div>
                <p>Gambar unsur titik, garis, atau poligon baru di peta, simpan ke PostgreSQL, atau unduh hasil digitasi dalam format GeoJSON dan KML.</p>
                <a href="index.php" class="shortcut-link">Buka fitur digitasi <i class="fa-solid fa-arrow-right"></i></a>
            </div>

            <div class="shortcut-card">
                <div class="shortcut-head">
                    <span class="shortcut-icon"><i class="fa-solid fa-file-arrow-up"></i></span>
                    <h3>Unggah &amp; Impor Berkas</h3>
                </div>
                <p>Impor data spasial dari berkas .geojson, .kml, atau .csv ke layer basis data yang dipilih secara langsung.</p>
                <a href="index.php" class="shortcut-link">Buka fitur unggah <i class="fa-solid fa-arrow-right"></i></a>
            </div>

            <div class="shortcut-card">
                <div class="shortcut-head">
                    <span class="shortcut-icon"><i class="fa-solid fa-magnifying-glass"></i></span>
                    <h3>Pencarian Luas &amp; Ekspor</h3>
                </div>
                <p>Saring bidang tanah berdasarkan rentang luas (m²), ukur jarak/luas, serta unduh data layer ke GeoJSON atau CSV.</p>
                <a href="index.php" class="shortcut-link">Buka analisis &amp; ekspor <i class="fa-solid fa-arrow-right"></i></a>
            </div>
        </section>
    </main>

    <script>
        (function () {
            const daftarLayer = [
                'bidang_tanah',
                'penggunaan_lahan',
                'jaringan_jalan',
                'toponim',
                'batas_admin'
            ];

            daftarLayer.forEach((namaLayer) => {
                const el = document.getElementById(`count-${namaLayer}`);
                if (!el) return;

                fetch(`get_geojson.php?layer=${encodeURIComponent(namaLayer)}`)
                    .then((res) => res.json())
                    .then((data) => {
                        const jumlah = data && Array.isArray(data.features) ? data.features.length : 0;
                        el.textContent = jumlah.toLocaleString('id-ID');
                    })
                    .catch(() => {
                        el.textContent = '-';
                    });
            });
        })();
    </script>
</body>
</html>