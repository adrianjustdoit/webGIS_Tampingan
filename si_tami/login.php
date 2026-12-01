<?php
require_once 'cek_sesi.php';

if (isset($_GET['logout'])) {
    if (session_status() !== PHP_SESSION_ACTIVE) {
        @session_start();
    }
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }
    @session_destroy();
    header('Location: login.php');
    exit;
}

if (sudahLogin()) {
    header('Location: dashboard.php');
    exit;
}

$errorMsg = '';
$oldUser = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $usernameInput = trim((string)($_POST['username'] ?? ''));
    $passwordInput = (string)($_POST['password'] ?? '');
    $oldUser = $usernameInput;

    // Kredensial bawaan demo (sesuaikan atau hubungkan ke tabel pengguna PostgreSQL bila diperlukan)
    $akunValid = [
        'admin' => 'admin123',
        'admin@sitami.id' => 'admin123',
        'operator' => 'tampingan123'
    ];

    $keyLower = strtolower($usernameInput);
    $cocok = false;

    foreach ($akunValid as $userAkun => $passAkun) {
        if (strtolower($userAkun) === $keyLower && hash_equals($passAkun, $passwordInput)) {
            $cocok = true;
            break;
        }
    }

    if ($usernameInput === '' || $passwordInput === '') {
        $errorMsg = 'Username/Email dan Password wajib diisi.';
    } elseif ($cocok) {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            @session_start();
        }
        session_regenerate_id(true);
        $_SESSION['login_user'] = $usernameInput;
        $_SESSION['role_user'] = 'petugas';
        header('Location: dashboard.php');
        exit;
    } else {
        $errorMsg = 'Username/Email atau Password tidak sesuai.';
    }
}

function urlAset(string $namaBerkas): string
{
    return 'assets/' . rawurlencode($namaBerkas);
}

$urlBg = urlAset('latar belakang sawahkebun sayur & perbukitan.png');
$urlBadge = urlAset('badge logo SITAMI di pojok kiri atas.png');
$urlPeta = urlAset('ilustrasi peta Tampingan di sisi kiri.png');
$urlKartu = urlAset('kartu form login berwarna merah marun di sisi kanan.png');
$bgSafe = htmlspecialchars($urlBg, ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Masuk - SITAMI (Sistem Informasi Tanah Tampingan)</title>

    <style>
        * {
            box-sizing: border-box;
        }

        html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            min-height: 100vh;
            font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
            overflow-x: hidden;
        }

        .login-stage {
            position: relative;
            width: 100%;
            min-height: 100vh;
            background: url('<?= $bgSafe ?>') center center / cover no-repeat #2b3a27;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 76px 40px 32px;
        }

        .top-badge-link {
            position: fixed;
            top: 14px;
            left: 16px;
            z-index: 30;
            display: inline-block;
            line-height: 0;
        }

        .top-badge-img {
            height: 62px;
            width: auto;
            max-width: calc(100vw - 32px);
            object-fit: contain;
            display: block;
        }

        .content-grid {
            position: relative;
            z-index: 10;
            width: 100%;
            max-width: 1120px;
            display: grid;
            grid-template-columns: 1.15fr 0.85fr;
            align-items: center;
            gap: 28px;
        }

        .map-pane {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .map-pane img {
            width: 100%;
            max-width: 540px;
            height: auto;
            object-fit: contain;
            user-select: none;
            display: block;
            filter: drop-shadow(0 12px 20px rgba(0, 0, 0, 0.32));
        }

        /* Kartu Login */
        .card-pane {
            position: relative;
            width: 100%;
            max-width: 390px;
            justify-self: center;
            border-radius: 28px;
            overflow: hidden;
            box-shadow: 0 20px 44px rgba(0, 0, 0, 0.45);
            line-height: 0;
        }

        .card-bg-img {
            width: 100%;
            height: auto;
            display: block;
            user-select: none;
        }

        .card-overlay {
            position: absolute;
            inset: 0;
            line-height: 1.2;
        }

        .card-alert {
            position: absolute;
            top: 24.5%;
            left: 9%;
            right: 9%;
            background: rgba(127, 29, 29, 0.94);
            border: 1px solid #fca5a5;
            color: #fef2f2;
            font-size: 11.5px;
            padding: 5px 8px;
            border-radius: 8px;
            text-align: center;
            z-index: 5;
        }

        .field-input {
            position: absolute;
            left: 8.5%;
            width: 83%;
            height: 11.2%;
            border: none;
            border-radius: 999px;
            background: transparent !important;
            padding: 0 20px;
            font-size: 14px;
            font-weight: 600;
            color: #24060a;
            outline: none;
            box-shadow: none !important;
        }

        .field-input:focus,
        .field-input:active,
        .field-input:-webkit-autofill,
        .field-input:-webkit-autofill:hover,
        .field-input:-webkit-autofill:focus {
            background: transparent !important;
            -webkit-box-shadow: 0 0 0 1000px transparent inset !important;
            -webkit-text-fill-color: #24060a !important;
            transition: background-color 9999s ease-out 0s;
        }

        .input-username {
            top: 36.8%;
        }

        .input-password {
            top: 55.4%;
        }

        .btn-submit-invisible {
            position: absolute;
            left: 8.5%;
            top: 68.8%;
            width: 83%;
            height: 12%;
            border: none;
            border-radius: 999px;
            background: transparent;
            cursor: pointer;
            color: transparent;
            font-size: 0;
        }

        .btn-submit-invisible:focus-visible {
            outline: 2px solid #f7e3a1;
        }

        .guest-hotspot {
            position: absolute;
            left: 24%;
            top: 82.8%;
            width: 52%;
            height: 6.5%;
            display: block;
            color: transparent;
            font-size: 0;
            text-decoration: none;
        }

        .guest-hotspot:focus-visible {
            outline: 2px solid #f7e3a1;
            border-radius: 6px;
        }

        @media (max-width: 900px) {
            .login-stage {
                padding: 86px 20px 32px;
            }
            .content-grid {
                grid-template-columns: 1fr;
                gap: 20px;
            }
            .map-pane img {
                max-width: 340px;
            }
            .card-pane {
                max-width: 360px;
            }
            .top-badge-img {
                height: 52px;
            }
        }
    </style>
</head>
<body>
    <div class="login-stage">
        <a href="login.php" class="top-badge-link" title="SITAMI - Sistem Informasi Tanah Tampingan">
            <img id="badgeImg" src="<?= htmlspecialchars($urlBadge, ENT_QUOTES, 'UTF-8') ?>" alt="SITAMI - Sistem Informasi Tanah Tampingan" class="top-badge-img">
        </a>

        <main class="content-grid">
            <section class="map-pane" aria-label="Peta Wilayah Tampingan">
                <img id="petaImg" src="<?= htmlspecialchars($urlPeta, ENT_QUOTES, 'UTF-8') ?>" alt="Peta Desa Tampingan">
            </section>

            <section class="card-pane" aria-label="Formulir Login">
                <img id="kartuImg" src="<?= htmlspecialchars($urlKartu, ENT_QUOTES, 'UTF-8') ?>" alt="Kartu Login SITAMI" class="card-bg-img">

                <form method="POST" action="login.php" autocomplete="on" class="card-overlay">
                    <?php if ($errorMsg !== ''): ?>
                        <div class="card-alert"><?= htmlspecialchars($errorMsg, ENT_QUOTES, 'UTF-8') ?></div>
                    <?php endif; ?>

                    <label for="username" style="display:none;">Username/Email</label>
                    <input
                        type="text"
                        id="username"
                        name="username"
                        value="<?= htmlspecialchars($oldUser, ENT_QUOTES, 'UTF-8') ?>"
                        class="field-input input-username"
                        aria-label="Username/Email"
                        required
                    >

                    <label for="password" style="display:none;">Password</label>
                    <input
                        type="password"
                        id="password"
                        name="password"
                        class="field-input input-password"
                        aria-label="Password"
                        required
                    >

                    <button type="submit" class="btn-submit-invisible" aria-label="Login">Login</button>
                    <a href="index.php" class="guest-hotspot" aria-label="Sign in as a guest">Sign in as a guest</a>
                </form>
            </section>
        </main>
    </div>

    <script>
        (function () {
            function hapusLatarPutih(imgEl, ambangPutih) {
                if (!imgEl) return;
                const batas = typeof ambangPutih === 'number' ? ambangPutih : 235;

                function proses() {
                    if (imgEl.dataset.bgCleaned === '1') return;
                    const w = imgEl.naturalWidth;
                    const h = imgEl.naturalHeight;
                    if (!w || !h) return;

                    try {
                        const canvas = document.createElement('canvas');
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d', { willReadFrequently: true });
                        ctx.drawImage(imgEl, 0, 0);

                        const imgData = ctx.getImageData(0, 0, w, h);
                        const data = imgData.data;

                        for (let i = 0; i < data.length; i += 4) {
                            const r = data[i];
                            const g = data[i + 1];
                            const b = data[i + 2];
                            if (r >= batas && g >= batas && b >= batas) {
                                data[i + 3] = 0;
                            }
                        }

                        ctx.putImageData(imgData, 0, 0);
                        imgEl.dataset.bgCleaned = '1';
                        imgEl.src = canvas.toDataURL('image/png');
                    } catch (_) {}
                }

                if (imgEl.complete && imgEl.naturalWidth > 0) {
                    proses();
                } else {
                    imgEl.addEventListener('load', proses, { once: true });
                }
            }

            hapusLatarPutih(document.getElementById('petaImg'), 232);
        })();
    </script>
</body>
</html>