<?php
error_reporting(0);
header('Content-Type: application/json');
include 'koneksi.php';

$layer = isset($_GET['layer']) ? $_GET['layer'] : 'bidang_tanah';
$allowed_tables = ['bidang_tanah', 'penggunaan_lahan', 'jaringan_jalan', 'toponim', 'batas_admin'];

if (!in_array($layer, $allowed_tables)) {
    echo json_encode(["type" => "FeatureCollection", "features" => []]);
    exit;
}

$col_check = pg_query($conn, "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '$layer' AND column_name IN ('geom', 'geometry', 'wkb_geometry', 'the_geom') LIMIT 1");
$geom_col = 'geom';
if ($col_check && pg_num_rows($col_check) > 0) {
    $row = pg_fetch_assoc($col_check);
    $geom_col = $row['column_name'];
}

$query = "SELECT jsonb_build_object(
    'type',     'FeatureCollection',
    'features', COALESCE(jsonb_agg(features.feature), '[]'::jsonb)
)
FROM (
  SELECT jsonb_build_object(
    'type',       'Feature',
    'geometry',   ST_AsGeoJSON(
                    CASE 
                      WHEN ST_SRID($geom_col) = 4326 OR ST_SRID($geom_col) = 0 THEN ST_Force2D($geom_col)
                      ELSE ST_Transform(ST_Force2D($geom_col), 4326)
                    END
                  )::jsonb,
    'properties', to_jsonb(inputs) - '$geom_col'
  ) AS feature
  FROM (SELECT * FROM public.$layer WHERE $geom_col IS NOT NULL) inputs
) features;";

$result = pg_query($conn, $query);

if ($result) {
    $geojson = pg_fetch_result($result, 0, 0);
    echo $geojson ? $geojson : json_encode(["type" => "FeatureCollection", "features" => []]);
} else {
    echo json_encode(["type" => "FeatureCollection", "features" => []]);
}
?>