<?php
session_start();
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Credentials: true');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function requireRole($roles) {
    if (!isset($_SESSION['role'])) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Silakan login terlebih dahulu.']);
        exit;
    }
    if (!in_array($_SESSION['role'], $roles)) {
        http_response_code(403);
        echo json_encode(['status' => 'error', 'message' => 'Akses ditolak. Peran tidak sesuai.']);
        exit;
    }
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $result = mysqli_query($conn, "
        SELECT id, nomor_antrian, nama, keluhan, status, created_at
        FROM antrian
        WHERE tanggal = CURDATE()
        ORDER BY nomor_antrian ASC
    ");

    $data = [];
    while ($row = mysqli_fetch_assoc($result)) {
        $data[] = $row;
    }

    $dipanggil = null;
    foreach ($data as $row) {
        if ($row['status'] === 'dipanggil') {
            $dipanggil = (int)$row['nomor_antrian'];
            break;
        }
    }

    $total_menunggu = count(array_filter($data, fn($r) => $r['status'] === 'menunggu'));

    echo json_encode([
        'status'           => 'success',
        'data'             => $data,
        'sedang_dipanggil' => $dipanggil,
        'total_menunggu'   => $total_menunggu
    ]);

} elseif ($method === 'POST') {
    $input   = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Body JSON tidak valid']);
        exit;
    }
    $nama    = trim(mysqli_real_escape_string($conn, $input['nama']    ?? ''));
    $no_hp   = trim(mysqli_real_escape_string($conn, $input['no_hp']   ?? ''));
    $keluhan = trim(mysqli_real_escape_string($conn, $input['keluhan'] ?? ''));

    if (empty($nama)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Nama tidak boleh kosong']);
        exit;
    }
    if (empty($no_hp)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Nomor HP tidak boleh kosong']);
        exit;
    }
    if (empty($keluhan)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Keluhan tidak boleh kosong']);
        exit;
    }

    $res    = mysqli_query($conn, "SELECT MAX(nomor_antrian) AS max_no FROM antrian WHERE tanggal = CURDATE()");
    $row    = mysqli_fetch_assoc($res);
    $nomor  = ($row['max_no'] ?? 0) + 1;

    $ok = mysqli_query($conn, "
        INSERT INTO antrian (nomor_antrian, nama, no_hp, keluhan, tanggal)
        VALUES ($nomor, '$nama', '$no_hp', '$keluhan', CURDATE())
    ");
    if (!$ok) {
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'Gagal menyimpan data antrian']);
        exit;
    }

    $id = mysqli_insert_id($conn);
    echo json_encode(['status' => 'success', 'nomor_antrian' => $nomor, 'id' => $id]);

} elseif ($method === 'PUT') {
    requireRole(['resepsionis', 'dokter']);

    $id     = (int)($_GET['id'] ?? 0);
    $input  = json_decode(file_get_contents('php://input'), true);
    $status = is_array($input) ? ($input['status'] ?? '') : '';
    $allowed = ['menunggu', 'dipanggil', 'selesai', 'batal'];

    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'ID tidak valid']);
        exit;
    }
    if (!in_array($status, $allowed)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Status tidak valid']);
        exit;
    }

    // Jika set dipanggil, reset dulu yang sedang dipanggil ke menunggu
    if ($status === 'dipanggil') {
        mysqli_query($conn, "
            UPDATE antrian SET status = 'menunggu'
            WHERE status = 'dipanggil' AND tanggal = CURDATE()
        ");
    }

    $ok = mysqli_query($conn, "
        UPDATE antrian SET status = '$status'
        WHERE id = $id AND tanggal = CURDATE()
    ");

    if (!$ok) {
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'Gagal memperbarui status']);
        exit;
    }

    echo json_encode(['status' => 'success', 'message' => 'Status diperbarui']);

} elseif ($method === 'DELETE') {
    requireRole(['resepsionis']);

    // Reset semua antrian hari ini
    $action = $_GET['action'] ?? '';
    if ($action === 'reset') {
        $ok = mysqli_query($conn, "
            UPDATE antrian SET status = 'batal'
            WHERE status = 'menunggu' AND tanggal = CURDATE()
        ");
        if (!$ok) {
            http_response_code(500);
            echo json_encode(['status' => 'error', 'message' => 'Gagal reset antrian']);
            exit;
        }
        echo json_encode(['status' => 'success', 'message' => 'Antrian hari ini direset']);
        exit;
    }

    // Batalkan satu antrian by ID
    $id = (int)($_GET['id'] ?? 0);
    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'ID tidak valid']);
        exit;
    }

    $ok = mysqli_query($conn, "
        UPDATE antrian SET status = 'batal'
        WHERE id = $id AND tanggal = CURDATE()
    ");

    if (!$ok) {
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'Gagal membatalkan antrian']);
        exit;
    }

    echo json_encode(['status' => 'success', 'message' => 'Antrian dibatalkan']);

} else {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
}
