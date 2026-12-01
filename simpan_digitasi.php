<?php
ob_start();
ini_set('display_errors', '0');

require_once 'cek_sesi.php';
wajibLoginJson();

include 'koneksi.php';

function kirimJson($statusCode, $data) {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if (!$conn) {
    kirimJson(500, ['sukses' => false, 'pesan' => 'Koneksi basis data PostgreSQL gagal.']);
}

$rawInput = file_get_contents('php://input');
$payload = json_decode($rawInput, true);

if (!is_array($payload)) {
    kirimJson(400, ['sukses' => false, 'pesan' => 'Format permintaan JSON tidak valid.']);
}

$layer = $payload['layer'] ?? 'bidang_tanah';
$allowed_tables = ['bidang_tanah', 'penggunaan_lahan', 'jaringan_jalan', 'toponim', 'batas_admin'];

if (!in_array($layer, $allowed_tables, true)) {
    kirimJson(400, ['sukses' => false, 'pesan' => 'Layer tujuan tidak diizinkan.']);
}

$geometry = $payload['geometry'] ?? null;
$atribut = is_array($payload['properties'] ?? null) ? $payload['properties'] : [];

if (!is_array($geometry) || empty($geometry['type']) || empty($geometry['coordinates'])) {
    kirimJson(400, ['sukses' => false, 'pesan' => 'Geometri hasil digitasi belum valid.']);
}

$atributLower = [];
foreach ($atribut as $k => $v) {
    $atributLower[strtolower(trim((string)$k))] = $v;
}

$geomCol = 'geom';
$targetSrid = 4326;
$geomTypeDb = '';
$hasZ = false;

$resGeomMeta = pg_query_params(
    $conn,
    "SELECT f_geometry_column, srid, type, coord_dimension
     FROM geometry_columns
     WHERE f_table_schema = 'public' AND f_table_name = $1
     LIMIT 1",
    [$layer]
);

if ($resGeomMeta && pg_num_rows($resGeomMeta) > 0) {
    $rowMeta = pg_fetch_assoc($resGeomMeta);
    if (!empty($rowMeta['f_geometry_column'])) {
        $geomCol = $rowMeta['f_geometry_column'];
    }
    if (!empty($rowMeta['srid']) && (int)$rowMeta['srid'] > 0) {
        $targetSrid = (int)$rowMeta['srid'];
    }
    $geomTypeDb = strtoupper((string)($rowMeta['type'] ?? ''));
    $coordDim = (int)($rowMeta['coord_dimension'] ?? 2);

    if ($coordDim >= 3 || preg_match('/Z(M)?$/', $geomTypeDb)) {
        $hasZ = true;
    }
}

$geomExpr = 'ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)';
if ($targetSrid !== 4326) {
    $geomExpr = 'ST_Transform(' . $geomExpr . ', ' . $targetSrid . ')';
}
if (strpos($geomTypeDb, 'MULTI') !== false) {
    $geomExpr = 'ST_Multi(' . $geomExpr . ')';
}
$geomExpr = $hasZ
    ? 'ST_Force3DZ(' . $geomExpr . ', 0)'
    : 'ST_Force2D(' . $geomExpr . ')';

$resCols = pg_query_params(
    $conn,
    "SELECT column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1",
    [$layer]
);

$kolomInsert = ['"' . str_replace('"', '', $geomCol) . '"'];
$placeholder = [$geomExpr];
$params = [json_encode($geometry)];
$idx = 2;

if ($resCols) {
    while ($col = pg_fetch_assoc($resCols)) {
        $namaCol = $col['column_name'];
        $namaLower = strtolower($namaCol);
        $tipeCol = strtolower($col['data_type']);

        if ($namaLower === strtolower($geomCol) || in_array($namaLower, ['id', 'gid', 'fid'], true)) {
            continue;
        }

        if (!array_key_exists($namaLower, $atributLower)) {
            continue;
        }

        $nilai = $atributLower[$namaLower];
        if ($nilai === '' || $nilai === null) {
            continue;
        }

        if (in_array($tipeCol, ['integer', 'bigint', 'smallint'], true)) {
            if (!is_numeric($nilai)) {
                continue;
            }
            $nilai = (int)$nilai;
        } elseif (in_array($tipeCol, ['numeric', 'double precision', 'real'], true)) {
            $bersihAngka = str_replace(',', '.', (string)$nilai);
            if (!is_numeric($bersihAngka)) {
                continue;
            }
            $nilai = (float)$bersihAngka;
        } else {
            $nilai = (string)$nilai;
        }

        $kolomInsert[] = '"' . str_replace('"', '', $namaCol) . '"';
        $placeholder[] = '$' . $idx;
        $params[] = $nilai;
        $idx++;
    }
}

$sql = sprintf(
    'INSERT INTO public."%s" (%s) VALUES (%s) RETURNING 1',
    str_replace('"', '', $layer),
    implode(', ', $kolomInsert),
    implode(', ', $placeholder)
);

$result = @pg_query_params($conn, $sql, $params);

if ($result && pg_num_rows($result) > 0) {
    kirimJson(200, [
        'sukses' => true,
        'pesan' => 'Data hasil digitasi berhasil disimpan ke basis data.'
    ]);
} else {
    $errDb = pg_last_error($conn) ?: 'Kesalahan tidak diketahui saat eksekusi INSERT.';
    kirimJson(500, [
        'sukses' => false,
        'pesan' => 'Gagal menyimpan ke PostgreSQL: ' . $errDb
    ]);
}