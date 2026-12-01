<?php
$host     = "localhost";
$port     = "5432";
$dbname   = "si_tami";
$user     = "postgres";
$password = "170806"; // Password sesuai konfigurasi Anda

$conn = pg_connect("host=$host port=$port dbname=$dbname user=$user password=$password");

if (!$conn) {
    echo json_encode(["status" => "error", "message" => "Koneksi ke database gagal"]);
    exit;
}
?>