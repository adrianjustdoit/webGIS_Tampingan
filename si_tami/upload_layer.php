<?php
require_once 'cek_sesi.php';
wajibLoginJson();

header('Content-Type: application/json; charset=utf-8');
include 'koneksi.php';

$layer = $_POST['layer'] ?? 'bidang_tanah';
$allowed_tables = ['bidang_tanah', 'penggunaan_lahan', 'jaringan_jalan', 'toponim', 'batas_admin'];

if (!in_array($layer, $allowed_tables, true)) {
    http_response_code(400);
    echo json_encode(['sukses' => false, 'pesan' => 'Layer tujuan tidak valid.']);
    exit;
}

if (!isset($_FILES['file_data']) || $_FILES['file_data']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(400);
    echo json_encode(['sukses' => false, 'pesan' => 'Berkas unggahan tidak ditemukan atau gagal diunggah.']);
    exit;
}

$maksUkuran = 5 * 1024 * 1024; // 5 MB
if (($_FILES['file_data']['size'] ?? 0) > $maksUkuran) {
    http_response_code(400);
    echo json_encode(['sukses' => false, 'pesan' => 'Ukuran berkas melebihi batas maksimum 5 MB.']);
    exit;
}

$namaAsli = $_FILES['file_data']['name'];
$tmpPath = $_FILES['file_data']['tmp_name'];
$ext = strtolower(pathinfo($namaAsli, PATHINFO_EXTENSION));

$features = [];

function parseKoordinatKML(string $teksKoord): array {
    $titik = [];
    $pasangan = preg_split('/\s+/', trim($teksKoord));
    foreach ($pasangan as $item) {
        if ($item === '') continue;
        $bagian = explode(',', $item);
        if (count($bagian) >= 2) {
            $lon = (float)trim($bagian[0]);
            $lat = (float)trim($bagian[1]);
            $titik[] = [$lon, $lat];
        }
    }
    return $titik;
}

if ($ext === 'geojson' || $ext === 'json') {
    $konten = file_get_contents($tmpPath);
    $decoded = json_decode($konten, true);
    if (!is_array($decoded)) {
        http_response_code(400);
        echo json_encode(['sukses' => false, 'pesan' => 'Isi berkas GeoJSON tidak valid.']);
        exit;
    }

    if (($decoded['type'] ?? '') === 'FeatureCollection' && is_array($decoded['features'] ?? null)) {
        $features = $decoded['features'];
    } elseif (($decoded['type'] ?? '') === 'Feature' && is_array($decoded['geometry'] ?? null)) {
        $features = [$decoded];
    } elseif (!empty($decoded['type']) && !empty($decoded['coordinates'])) {
        $features = [['type' => 'Feature', 'geometry' => $decoded, 'properties' => []]];
    }
} elseif ($ext === 'kml') {
    $xmlKonten = file_get_contents($tmpPath);
    $prevUseErrors = libxml_use_internal_errors(true);
    $xml = simplexml_load_string($xmlKonten, 'SimpleXMLElement', LIBXML_NONET);
    libxml_clear_errors();
    libxml_use_internal_errors($prevUseErrors);

    if ($xml === false) {
        http_response_code(400);
        echo json_encode(['sukses' => false, 'pesan' => 'Berkas KML tidak valid atau gagal dibaca.']);
        exit;
    }

    $placemarks = $xml->xpath('//*[local-name()="Placemark"]');
    if (is_array($placemarks)) {
        foreach ($placemarks as $pm) {
            $namaNodes = $pm->xpath('./*[local-name()="name"]');
            $descNodes = $pm->xpath('./*[local-name()="description"]');
            $namaVal = (!empty($namaNodes)) ? trim((string)$namaNodes[0]) : '';
            $ketVal = (!empty($descNodes)) ? trim(strip_tags((string)$descNodes[0])) : '';

            $props = [];
            if ($namaVal !== '') {
                $props['nama'] = $namaVal;
                $props['namobj'] = $namaVal;
                $props['toponim'] = $namaVal;
                $props['pemilik'] = $namaVal;
                $props['jalan'] = $namaVal;
            }
            if ($ketVal !== '') {
                $props['keterangan'] = $ketVal;
            }

            $geometry = null;

            $pointNodes = $pm->xpath('.//*[local-name()="Point"]/*[local-name()="coordinates"]');
            $lineNodes = $pm->xpath('.//*[local-name()="LineString"]/*[local-name()="coordinates"]');
            $polyNodes = $pm->xpath('.//*[local-name()="Polygon"]//*[local-name()="outerBoundaryIs"]//*[local-name()="coordinates"]');
            if (empty($polyNodes)) {
                $polyNodes = $pm->xpath('.//*[local-name()="Polygon"]//*[local-name()="coordinates"]');
            }

            if (!empty($pointNodes)) {
                $pts = parseKoordinatKML((string)$pointNodes[0]);
                if (!empty($pts)) {
                    $geometry = ['type' => 'Point', 'coordinates' => $pts[0]];
                }
            } elseif (!empty($lineNodes)) {
                $pts = parseKoordinatKML((string)$lineNodes[0]);
                if (count($pts) >= 2) {
                    $geometry = ['type' => 'LineString', 'coordinates' => $pts];
                }
            } elseif (!empty($polyNodes)) {
                $ring = parseKoordinatKML((string)$polyNodes[0]);
                if (count($ring) >= 3) {
                    $first = $ring[0];
                    $last = $ring[count($ring) - 1];
                    if ($first[0] !== $last[0] || $first[1] !== $last[1]) {
                        $ring[] = $first;
                    }
                    $geometry = ['type' => 'Polygon', 'coordinates' => [$ring]];
                }
            }

            if ($geometry !== null) {
                $features[] = [
                    'type' => 'Feature',
                    'geometry' => $geometry,
                    'properties' => $props
                ];
            }
        }
    }
} elseif ($ext === 'csv') {
    $handle = fopen($tmpPath, 'r');
    if ($handle !== false) {
        $header = fgetcsv($handle);
        if (is_array($header)) {
            $headerClean = array_map(function ($h) {
                return strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string)$h)));
            }, $header);

            $lonIdx = array_search('longitude', $headerClean, true);
            if ($lonIdx === false) $lonIdx = array_search('lng', $headerClean, true);
            if ($lonIdx === false) $lonIdx = array_search('lon', $headerClean, true);
            if ($lonIdx === false) $lonIdx = array_search('x', $headerClean, true);

            $latIdx = array_search('latitude', $headerClean, true);
            if ($latIdx === false) $latIdx = array_search('lat', $headerClean, true);
            if ($latIdx === false) $latIdx = array_search('y', $headerClean, true);

            if ($lonIdx === false || $latIdx === false) {
                fclose($handle);
                http_response_code(400);
                echo json_encode(['sukses' => false, 'pesan' => 'CSV harus memuat kolom koordinat longitude/latitude atau x/y.']);
                exit;
            }

            while (($row = fgetcsv($handle)) !== false) {
                if (count($row) < count($headerClean)) continue;
                $lon = (float)str_replace(',', '.', (string)($row[$lonIdx] ?? ''));
                $lat = (float)str_replace(',', '.', (string)($row[$latIdx] ?? ''));
                if ($lon == 0 && $lat == 0) continue;

                $props = [];
                foreach ($headerClean as $i => $colName) {
                    if ($i === $lonIdx || $i === $latIdx || $colName === '') continue;
                    $props[$colName] = $row[$i] ?? '';
                }

                $features[] = [
                    'type' => 'Feature',
                    'geometry' => [
                        'type' => 'Point',
                        'coordinates' => [$lon, $lat]
                    ],
                    'properties' => $props
                ];
            }
        }
        fclose($handle);
    }
} else {
    http_response_code(400);
    echo json_encode(['sukses' => false, 'pesan' => 'Format berkas didukung: .geojson, .json, .kml, atau .csv.']);
    exit;
}

if (count($features) === 0) {
    http_response_code(400);
    echo json_encode(['sukses' => false, 'pesan' => 'Tidak ada fitur spasial yang dapat diimpor dari berkas.']);
    exit;
}

$resGeomCol = pg_query_params(
    $conn,
    "SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
       AND column_name IN ('geom', 'geometry', 'wkb_geometry', 'the_geom')
     LIMIT 1",
    [$layer]
);

$geomCol = 'geom';
if ($resGeomCol && pg_num_rows($resGeomCol) > 0) {
    $rowGeom = pg_fetch_assoc($resGeomCol);
    $geomCol = $rowGeom['column_name'];
}

$resCols = pg_query_params(
    $conn,
    "SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1",
    [$layer]
);

$tableCols = [];
if ($resCols) {
    while ($c = pg_fetch_assoc($resCols)) {
        if ($c['column_name'] === $geomCol || in_array($c['column_name'], ['id', 'gid', 'fid'], true)) {
            continue;
        }
        $tableCols[$c['column_name']] = strtolower($c['data_type']);
    }
}

$berhasil = 0;
pg_query($conn, 'BEGIN');

foreach ($features as $fitur) {
    $geom = $fitur['geometry'] ?? null;
    $props = is_array($fitur['properties'] ?? null) ? $fitur['properties'] : [];
    if (!is_array($geom) || empty($geom['type']) || empty($geom['coordinates'])) {
        continue;
    }

    $kolomInsert = [$geomCol];
    $placeholder = ["ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))"];
    $params = [json_encode($geom)];
    $idx = 2;

    foreach ($props as $k => $v) {
        $kLower = strtolower(trim((string)$k));
        if (!isset($tableCols[$kLower]) || $v === '' || $v === null) {
            continue;
        }
        $tipe = $tableCols[$kLower];
        if (in_array($tipe, ['integer', 'bigint', 'smallint'], true)) {
            $val = (int)$v;
        } elseif (in_array($tipe, ['numeric', 'double precision', 'real'], true)) {
            $val = (float)str_replace(',', '.', (string)$v);
        } else {
            $val = (string)$v;
        }

        $kolomInsert[] = '"' . str_replace('"', '', $kLower) . '"';
        $placeholder[] = '$' . $idx;
        $params[] = $val;
        $idx++;
    }

    $sql = sprintf(
        'INSERT INTO public."%s" (%s) VALUES (%s)',
        str_replace('"', '', $layer),
        implode(', ', $kolomInsert),
        implode(', ', $placeholder)
    );

    $ins = @pg_query_params($conn, $sql, $params);
    if ($ins) {
        $berhasil++;
    }
}

pg_query($conn, 'COMMIT');

if ($berhasil > 0) {
    echo json_encode([
        'sukses' => true,
        'pesan' => "Berhasil mengimpor {$berhasil} fitur ke layer {$layer}."
    ]);
} else {
    http_response_code(400);
    echo json_encode([
        'sukses' => false,
        'pesan' => 'Tidak ada fitur yang berhasil masuk ke basis data. Periksa kesesuaian geometri dan kolom atribut.'
    ]);
}
?>