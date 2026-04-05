<?php
$host = 'localhost';
$user = 'root';
$pass = 'root';
$db   = 'klinik_antrian';

$conn = mysqli_connect($host, $user, $pass, $db);

if (!$conn) {
    http_response_code(500);
    header('Content-Type: application/json');
    error_log('DB connection failed: ' . mysqli_connect_error());
    echo json_encode(['status' => 'error', 'message' => 'Database tidak tersedia. Hubungi administrator.']);
    exit;
}

mysqli_set_charset($conn, 'utf8mb4');
