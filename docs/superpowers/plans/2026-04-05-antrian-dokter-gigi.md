# Sistem Antrian Dokter Gigi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bangun sistem antrian web untuk praktik dokter gigi dengan 3 peran (pasien, resepsionis, dokter), REST API PHP, dan real-time polling.

**Architecture:** Backend PHP native sebagai REST API (`api/`), frontend HTML+JS terpisah per peran. Komunikasi via `fetch()` JSON. Autentikasi PHP Session untuk resepsionis & dokter. Pasien daftar tanpa login via QR code.

**Tech Stack:** PHP 8.5 (Laragon), MySQL (root/root), HTML5, CSS3, vanilla JS, qrcode.js (CDN)

**Server:** `http://localhost/latihan-web/` (Laragon)

---

## File Map

| File | Tanggung Jawab |
|------|----------------|
| `api/config.php` | Koneksi MySQLi, error jika gagal |
| `api/auth.php` | POST login, DELETE logout via PHP Session |
| `api/queue.php` | GET/POST/PUT/DELETE antrian hari ini |
| `assets/style.css` | Styling bersama (mobile-first) |
| `index.html` | Halaman pasien: form daftar + display antrian |
| `assets/pasien.js` | Logic pasien: submit form, polling GET setiap 3 detik |
| `resepsionis.html` | Halaman resepsionis: login, tabel antrian, QR code |
| `assets/resepsionis.js` | Logic resepsionis: login, kelola antrian, generate QR |
| `dokter.html` | Halaman dokter: login, panggil/selesaikan pasien |
| `assets/dokter.js` | Logic dokter: login, panggil berikutnya, polling |

---

## Task 1: Database Setup & api/config.php

**Files:**
- Create: `api/config.php`

- [ ] **Step 1: Buat database dan tabel via MySQL**

Jalankan SQL berikut di MySQL (bisa via phpMyAdmin Laragon atau CLI):

```sql
CREATE DATABASE IF NOT EXISTS klinik_antrian CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE klinik_antrian;

CREATE TABLE antrian (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    nomor_antrian  INT NOT NULL,
    nama           VARCHAR(100) NOT NULL,
    no_hp          VARCHAR(20) NOT NULL,
    keluhan        TEXT NOT NULL,
    status         ENUM('menunggu','dipanggil','selesai','batal') DEFAULT 'menunggu',
    tanggal        DATE NOT NULL,
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
    id        INT AUTO_INCREMENT PRIMARY KEY,
    username  VARCHAR(50) NOT NULL UNIQUE,
    password  VARCHAR(255) NOT NULL,
    role      ENUM('resepsionis','dokter') NOT NULL
);
```

- [ ] **Step 2: Seed user resepsionis dan dokter**

Jalankan SQL berikut untuk membuat akun default:

```sql
USE klinik_antrian;

INSERT INTO users (username, password, role) VALUES
('resepsionis', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'resepsionis'),
('dokter', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'dokter');
```

> Hash di atas adalah `password` — password default untuk kedua akun adalah `password`.

- [ ] **Step 3: Buat folder `api/` dan tulis `api/config.php`**

```php
<?php
$host = 'localhost';
$user = 'root';
$pass = 'root';
$db   = 'klinik_antrian';

$conn = mysqli_connect($host, $user, $pass, $db);

if (!$conn) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['status' => 'error', 'message' => 'Koneksi database gagal: ' . mysqli_connect_error()]);
    exit;
}

mysqli_set_charset($conn, 'utf8mb4');
```

- [ ] **Step 4: Verifikasi config bisa diakses**

Buka browser ke: `http://localhost/latihan-web/api/config.php`

Expected: halaman kosong (tidak ada output, tidak ada error PHP).

- [ ] **Step 5: Commit**

```bash
git init
git add api/config.php
git commit -m "feat: setup database schema dan config koneksi MySQL"
```

---

## Task 2: api/auth.php — Login & Logout

**Files:**
- Create: `api/auth.php`

- [ ] **Step 1: Tulis `api/auth.php`**

```php
<?php
session_start();
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost');
header('Access-Control-Allow-Methods: POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Credentials: true');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $username = trim(mysqli_real_escape_string($conn, $data['username'] ?? ''));
    $password = $data['password'] ?? '';

    if (empty($username) || empty($password)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Username dan password wajib diisi']);
        exit;
    }

    $result = mysqli_query($conn, "SELECT * FROM users WHERE username = '$username'");
    $user = mysqli_fetch_assoc($result);

    if (!$user || !password_verify($password, $user['password'])) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Username atau password salah']);
        exit;
    }

    $_SESSION['user_id']  = $user['id'];
    $_SESSION['username'] = $user['username'];
    $_SESSION['role']     = $user['role'];

    echo json_encode([
        'status'   => 'success',
        'role'     => $user['role'],
        'username' => $user['username']
    ]);

} elseif ($method === 'DELETE') {
    session_destroy();
    echo json_encode(['status' => 'success', 'message' => 'Logout berhasil']);

} else {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
}
```

- [ ] **Step 2: Test login dengan curl — ekspektasi sukses**

```bash
curl -s -c cookies.txt -X POST http://localhost/latihan-web/api/auth.php \
  -H "Content-Type: application/json" \
  -d '{"username":"resepsionis","password":"password"}'
```

Expected output:
```json
{"status":"success","role":"resepsionis","username":"resepsionis"}
```

- [ ] **Step 3: Test login salah — ekspektasi error**

```bash
curl -s -X POST http://localhost/latihan-web/api/auth.php \
  -H "Content-Type: application/json" \
  -d '{"username":"resepsionis","password":"salah"}'
```

Expected output:
```json
{"status":"error","message":"Username atau password salah"}
```

- [ ] **Step 4: Test logout**

```bash
curl -s -b cookies.txt -X DELETE http://localhost/latihan-web/api/auth.php
```

Expected output:
```json
{"status":"success","message":"Logout berhasil"}
```

- [ ] **Step 5: Commit**

```bash
git add api/auth.php
git commit -m "feat: tambah endpoint login dan logout (api/auth.php)"
```

---

## Task 3: api/queue.php — GET & POST

**Files:**
- Create: `api/queue.php`

- [ ] **Step 1: Tulis `api/queue.php` dengan handler GET dan POST**

```php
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
    if (!isset($_SESSION['role']) || !in_array($_SESSION['role'], $roles)) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Akses ditolak. Silakan login.']);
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

    mysqli_query($conn, "
        INSERT INTO antrian (nomor_antrian, nama, no_hp, keluhan, tanggal)
        VALUES ($nomor, '$nama', '$no_hp', '$keluhan', CURDATE())
    ");

    $id = mysqli_insert_id($conn);
    echo json_encode(['status' => 'success', 'nomor_antrian' => $nomor, 'id' => $id]);

} else {
    // PUT dan DELETE akan ditambahkan di Task 4
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
}
```

- [ ] **Step 2: Test GET antrian (awalnya kosong)**

```bash
curl -s http://localhost/latihan-web/api/queue.php
```

Expected output:
```json
{"status":"success","data":[],"sedang_dipanggil":null,"total_menunggu":0}
```

- [ ] **Step 3: Test POST daftar antrian baru**

```bash
curl -s -X POST http://localhost/latihan-web/api/queue.php \
  -H "Content-Type: application/json" \
  -d '{"nama":"Budi Santoso","no_hp":"08123456789","keluhan":"Sakit gigi geraham"}'
```

Expected output:
```json
{"status":"success","nomor_antrian":1,"id":1}
```

- [ ] **Step 4: Test POST dengan field kosong — ekspektasi error**

```bash
curl -s -X POST http://localhost/latihan-web/api/queue.php \
  -H "Content-Type: application/json" \
  -d '{"nama":"","no_hp":"","keluhan":""}'
```

Expected output:
```json
{"status":"error","message":"Nama tidak boleh kosong"}
```

- [ ] **Step 5: Test GET setelah ada data**

```bash
curl -s http://localhost/latihan-web/api/queue.php
```

Expected: `data` berisi 1 pasien, `total_menunggu` = 1, `sedang_dipanggil` = null.

- [ ] **Step 6: Commit**

```bash
git add api/queue.php
git commit -m "feat: tambah endpoint GET dan POST antrian (api/queue.php)"
```

---

## Task 4: api/queue.php — PUT, DELETE, Reset

**Files:**
- Modify: `api/queue.php`

- [ ] **Step 1: Ganti blok `else` di akhir `queue.php` dengan handler PUT, DELETE, dan reset**

Ganti bagian ini:
```php
} else {
    // PUT dan DELETE akan ditambahkan di Task 4
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
}
```

Dengan:
```php
} elseif ($method === 'PUT') {
    requireRole(['resepsionis', 'dokter']);

    $id     = (int)($_GET['id'] ?? 0);
    $input  = json_decode(file_get_contents('php://input'), true);
    $status = $input['status'] ?? '';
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

    mysqli_query($conn, "
        UPDATE antrian SET status = '$status'
        WHERE id = $id AND tanggal = CURDATE()
    ");

    echo json_encode(['status' => 'success', 'message' => 'Status diperbarui']);

} elseif ($method === 'DELETE') {
    requireRole(['resepsionis']);

    // Reset semua antrian hari ini
    $action = $_GET['action'] ?? '';
    if ($action === 'reset') {
        mysqli_query($conn, "
            UPDATE antrian SET status = 'batal'
            WHERE status = 'menunggu' AND tanggal = CURDATE()
        ");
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

    mysqli_query($conn, "
        UPDATE antrian SET status = 'batal'
        WHERE id = $id AND tanggal = CURDATE()
    ");

    echo json_encode(['status' => 'success', 'message' => 'Antrian dibatalkan']);

} else {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
}
```

- [ ] **Step 2: Test PUT update status — login dulu**

```bash
curl -s -c cookies.txt -X POST http://localhost/latihan-web/api/auth.php \
  -H "Content-Type: application/json" \
  -d '{"username":"dokter","password":"password"}'
```

- [ ] **Step 3: Test PUT set status dipanggil**

```bash
curl -s -b cookies.txt -X PUT "http://localhost/latihan-web/api/queue.php?id=1" \
  -H "Content-Type: application/json" \
  -d '{"status":"dipanggil"}'
```

Expected output:
```json
{"status":"success","message":"Status diperbarui"}
```

- [ ] **Step 4: Verifikasi GET setelah dipanggil**

```bash
curl -s http://localhost/latihan-web/api/queue.php
```

Expected: `sedang_dipanggil` = 1, `total_menunggu` = 0.

- [ ] **Step 5: Test PUT tanpa login — ekspektasi ditolak**

```bash
curl -s -X PUT "http://localhost/latihan-web/api/queue.php?id=1" \
  -H "Content-Type: application/json" \
  -d '{"status":"selesai"}'
```

Expected output:
```json
{"status":"error","message":"Akses ditolak. Silakan login."}
```

- [ ] **Step 6: Test DELETE batalkan antrian**

```bash
# Login sebagai resepsionis
curl -s -c cookies2.txt -X POST http://localhost/latihan-web/api/auth.php \
  -H "Content-Type: application/json" \
  -d '{"username":"resepsionis","password":"password"}'

# Tambah antrian dulu untuk dites
curl -s -X POST http://localhost/latihan-web/api/queue.php \
  -H "Content-Type: application/json" \
  -d '{"nama":"Test Pasien","no_hp":"08999","keluhan":"Test"}'

# Batalkan (ganti ID sesuai response di atas)
curl -s -b cookies2.txt -X DELETE "http://localhost/latihan-web/api/queue.php?id=2"
```

Expected output:
```json
{"status":"success","message":"Antrian dibatalkan"}
```

- [ ] **Step 7: Commit**

```bash
git add api/queue.php
git commit -m "feat: tambah endpoint PUT dan DELETE antrian, termasuk reset harian"
```

---

## Task 5: assets/style.css — Shared Styling

**Files:**
- Create: `assets/style.css`

- [ ] **Step 1: Buat folder `assets/` dan tulis `assets/style.css`**

```css
* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
}

body {
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    background: #f0f4f8;
    color: #333;
    min-height: 100vh;
}

.container {
    max-width: 600px;
    margin: 0 auto;
    padding: 20px;
}

h1 {
    text-align: center;
    color: #1a73e8;
    margin-bottom: 8px;
    font-size: 1.6rem;
}

.subtitle {
    text-align: center;
    color: #666;
    margin-bottom: 24px;
    font-size: 0.9rem;
}

/* Card */
.card {
    background: #fff;
    border-radius: 12px;
    padding: 24px;
    margin-bottom: 16px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.08);
}

/* Form */
.form-group {
    margin-bottom: 16px;
}

label {
    display: block;
    font-weight: 600;
    margin-bottom: 6px;
    color: #444;
    font-size: 0.9rem;
}

input, textarea, select {
    width: 100%;
    padding: 10px 14px;
    border: 1.5px solid #ddd;
    border-radius: 8px;
    font-size: 1rem;
    transition: border-color 0.2s;
    font-family: inherit;
}

input:focus, textarea:focus {
    outline: none;
    border-color: #1a73e8;
}

textarea {
    resize: vertical;
    min-height: 80px;
}

/* Buttons */
.btn {
    display: inline-block;
    padding: 12px 24px;
    border: none;
    border-radius: 8px;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.2s, transform 0.1s;
    width: 100%;
    text-align: center;
}

.btn:hover { opacity: 0.9; }
.btn:active { transform: scale(0.98); }

.btn-primary   { background: #1a73e8; color: #fff; }
.btn-success   { background: #34a853; color: #fff; }
.btn-danger    { background: #ea4335; color: #fff; }
.btn-warning   { background: #fbbc04; color: #333; }
.btn-secondary { background: #e8eaed; color: #333; }

.btn + .btn { margin-top: 10px; }

/* Alert */
.alert {
    padding: 12px 16px;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 0.9rem;
    display: none;
}

.alert.show { display: block; }
.alert-success { background: #e6f4ea; color: #1e7e34; border: 1px solid #a8d5b0; }
.alert-error   { background: #fce8e6; color: #c5221f; border: 1px solid #f5c6c6; }
.alert-info    { background: #e8f0fe; color: #1557b0; border: 1px solid #b3c9fb; }

/* Nomor antrian besar */
.nomor-besar {
    font-size: 5rem;
    font-weight: 900;
    color: #1a73e8;
    text-align: center;
    line-height: 1;
    margin: 16px 0 8px;
}

.nomor-label {
    text-align: center;
    color: #666;
    font-size: 0.9rem;
    margin-bottom: 8px;
}

/* Tabel */
table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
}

th, td {
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1px solid #eee;
}

th {
    background: #f8f9fa;
    font-weight: 600;
    color: #555;
}

tr:hover { background: #fafafa; }

/* Badge status */
.badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 0.78rem;
    font-weight: 600;
}

.badge-menunggu  { background: #fff3cd; color: #856404; }
.badge-dipanggil { background: #d1ecf1; color: #0c5460; }
.badge-selesai   { background: #d4edda; color: #155724; }
.badge-batal     { background: #f8d7da; color: #721c24; }

/* Login section */
.login-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    padding: 20px;
}

.login-card {
    background: #fff;
    border-radius: 16px;
    padding: 32px;
    width: 100%;
    max-width: 380px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.1);
}

/* Responsive */
@media (max-width: 480px) {
    .container { padding: 12px; }
    .nomor-besar { font-size: 3.5rem; }
    th, td { padding: 8px; }
}
```

- [ ] **Step 2: Commit**

```bash
git add assets/style.css
git commit -m "feat: tambah shared CSS styling"
```

---

## Task 6: index.html + assets/pasien.js — Halaman Pasien

**Files:**
- Create: `index.html`
- Create: `assets/pasien.js`

- [ ] **Step 1: Tulis `index.html`**

```html
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Daftar Antrian — Klinik Gigi</title>
    <link rel="stylesheet" href="assets/style.css">
</head>
<body>
    <div class="container">
        <h1>🦷 Klinik Dokter Gigi</h1>
        <p class="subtitle">Daftar antrian online</p>

        <!-- Nomor antrian yang sedang dipanggil -->
        <div class="card" id="display-antrian">
            <p class="nomor-label">Sedang Dipanggil</p>
            <div class="nomor-besar" id="nomor-dipanggil">—</div>
            <p class="nomor-label" id="info-menunggu">Memuat data antrian...</p>
        </div>

        <!-- Nomor antrian pasien setelah daftar -->
        <div class="card" id="card-nomor-saya" style="display:none;">
            <p class="nomor-label">Nomor Antrian Anda</p>
            <div class="nomor-besar" id="nomor-saya" style="color:#34a853;">—</div>
            <p class="nomor-label" id="posisi-saya"></p>
        </div>

        <!-- Form pendaftaran -->
        <div class="card" id="card-form">
            <h2 style="margin-bottom:16px; font-size:1.1rem;">Isi Form Pendaftaran</h2>
            <div id="alert-form" class="alert"></div>
            <form id="form-daftar">
                <div class="form-group">
                    <label for="nama">Nama Lengkap</label>
                    <input type="text" id="nama" placeholder="Masukkan nama lengkap" required>
                </div>
                <div class="form-group">
                    <label for="no_hp">Nomor HP</label>
                    <input type="tel" id="no_hp" placeholder="Contoh: 08123456789" required>
                </div>
                <div class="form-group">
                    <label for="keluhan">Keluhan / Keperluan</label>
                    <textarea id="keluhan" placeholder="Ceritakan keluhan Anda..." required></textarea>
                </div>
                <button type="submit" class="btn btn-primary">Ambil Nomor Antrian</button>
            </form>
        </div>
    </div>

    <script src="assets/pasien.js"></script>
</body>
</html>
```

- [ ] **Step 2: Tulis `assets/pasien.js`**

```javascript
const API_QUEUE = 'api/queue.php';

let nomorSaya = null;
let idSaya    = null;

// --- Polling real-time ---
function startPolling() {
    fetchAntrian();
    setInterval(fetchAntrian, 3000);
}

async function fetchAntrian() {
    try {
        const res  = await fetch(API_QUEUE);
        const json = await res.json();
        if (json.status !== 'success') return;

        // Update nomor dipanggil
        const dipanggil = json.sedang_dipanggil;
        document.getElementById('nomor-dipanggil').textContent = dipanggil ?? '—';

        const menunggu = json.total_menunggu;
        document.getElementById('info-menunggu').textContent =
            `${menunggu} pasien menunggu`;

        // Update posisi saya jika sudah daftar
        if (idSaya !== null) {
            const list = json.data;
            const antrian = list.find(r => r.id == idSaya);
            if (antrian) {
                const posisi = list
                    .filter(r => r.status === 'menunggu')
                    .findIndex(r => r.id == idSaya);

                const cardNomor = document.getElementById('card-nomor-saya');
                cardNomor.style.display = 'block';

                if (antrian.status === 'dipanggil') {
                    document.getElementById('posisi-saya').textContent = '🔔 Giliran Anda! Silakan masuk.';
                } else if (antrian.status === 'selesai') {
                    document.getElementById('posisi-saya').textContent = '✅ Selesai. Terima kasih!';
                } else if (antrian.status === 'batal') {
                    document.getElementById('posisi-saya').textContent = '❌ Antrian Anda dibatalkan.';
                } else {
                    document.getElementById('posisi-saya').textContent =
                        posisi === 0 ? 'Anda berikutnya!' : `Posisi Anda: ke-${posisi + 1}`;
                }
            }
        }
    } catch (e) {
        document.getElementById('info-menunggu').textContent = 'Gagal memuat data antrian.';
    }
}

// --- Form daftar ---
document.getElementById('form-daftar').addEventListener('submit', async function(e) {
    e.preventDefault();

    const nama    = document.getElementById('nama').value.trim();
    const no_hp   = document.getElementById('no_hp').value.trim();
    const keluhan = document.getElementById('keluhan').value.trim();
    const alert   = document.getElementById('alert-form');

    alert.className = 'alert';
    alert.textContent = '';

    try {
        const res  = await fetch(API_QUEUE, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nama, no_hp, keluhan })
        });
        const json = await res.json();

        if (json.status === 'success') {
            nomorSaya = json.nomor_antrian;
            idSaya    = json.id;

            // Tampilkan nomor antrian
            document.getElementById('nomor-saya').textContent  = nomorSaya;
            document.getElementById('card-nomor-saya').style.display = 'block';
            document.getElementById('card-form').style.display = 'none';

            fetchAntrian();
        } else {
            alert.className   = 'alert alert-error show';
            alert.textContent = json.message;
        }
    } catch (err) {
        alert.className   = 'alert alert-error show';
        alert.textContent = 'Terjadi kesalahan. Coba lagi.';
    }
});

// Mulai polling saat halaman dibuka
startPolling();
```

- [ ] **Step 3: Verifikasi di browser**

Buka `http://localhost/latihan-web/index.html`

Checklist:
- [ ] Halaman tampil tanpa error di console
- [ ] Nomor dipanggil ter-update (atau tampil `—` jika kosong)
- [ ] Form bisa disubmit, nomor antrian muncul setelah daftar
- [ ] Setelah daftar, form hilang dan nomor antrian tampil

- [ ] **Step 4: Commit**

```bash
git add index.html assets/pasien.js
git commit -m "feat: halaman pasien dengan form daftar dan polling real-time"
```

---

## Task 7: resepsionis.html + assets/resepsionis.js — Halaman Resepsionis

**Files:**
- Create: `resepsionis.html`
- Create: `assets/resepsionis.js`

- [ ] **Step 1: Tulis `resepsionis.html`**

```html
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Resepsionis — Klinik Gigi</title>
    <link rel="stylesheet" href="assets/style.css">
    <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
</head>
<body>

    <!-- Login -->
    <div class="login-wrapper" id="section-login">
        <div class="login-card">
            <h1 style="margin-bottom:8px;">🦷 Klinik Gigi</h1>
            <p class="subtitle">Login Resepsionis</p>
            <div id="alert-login" class="alert"></div>
            <form id="form-login">
                <div class="form-group">
                    <label>Username</label>
                    <input type="text" id="username" value="resepsionis" required>
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" id="password" value="password" required>
                </div>
                <button type="submit" class="btn btn-primary">Login</button>
            </form>
        </div>
    </div>

    <!-- Dashboard -->
    <div class="container" id="section-dashboard" style="display:none;">
        <h1>🦷 Panel Resepsionis</h1>
        <p class="subtitle" id="info-user"></p>

        <div id="alert-dashboard" class="alert"></div>

        <!-- QR Code -->
        <div class="card" style="text-align:center;">
            <p style="font-weight:600; margin-bottom:12px;">QR Code Pendaftaran Pasien</p>
            <div id="qrcode" style="display:inline-block;"></div>
            <p style="font-size:0.8rem; color:#888; margin-top:8px;">
                Pasien scan QR ini untuk daftar antrian
            </p>
        </div>

        <!-- Kontrol -->
        <div class="card" style="display:flex; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-warning" id="btn-refresh" style="width:auto; flex:1;">
                🔄 Refresh
            </button>
            <button class="btn btn-danger" id="btn-reset" style="width:auto; flex:1;">
                🗑 Reset Antrian Hari Ini
            </button>
            <button class="btn btn-secondary" id="btn-logout" style="width:auto; flex:1;">
                Logout
            </button>
        </div>

        <!-- Tabel antrian -->
        <div class="card" style="overflow-x:auto;">
            <p style="font-weight:600; margin-bottom:12px;">
                Daftar Antrian Hari Ini
                <span id="badge-total" style="color:#1a73e8;"></span>
            </p>
            <table>
                <thead>
                    <tr>
                        <th>No</th>
                        <th>Nama</th>
                        <th>Keluhan</th>
                        <th>Status</th>
                        <th>Aksi</th>
                    </tr>
                </thead>
                <tbody id="tabel-antrian">
                    <tr><td colspan="5" style="text-align:center; color:#888;">Memuat...</td></tr>
                </tbody>
            </table>
        </div>
    </div>

    <script src="assets/resepsionis.js"></script>
</body>
</html>
```

- [ ] **Step 2: Tulis `assets/resepsionis.js`**

```javascript
const API_AUTH  = 'api/auth.php';
const API_QUEUE = 'api/queue.php';
const URL_PASIEN = 'http://localhost/latihan-web/index.html';

let pollingTimer = null;

// --- Auth ---
document.getElementById('form-login').addEventListener('submit', async function(e) {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();
    const alert    = document.getElementById('alert-login');

    try {
        const res  = await fetch(API_AUTH, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const json = await res.json();

        if (json.status === 'success' && json.role === 'resepsionis') {
            document.getElementById('section-login').style.display    = 'none';
            document.getElementById('section-dashboard').style.display = 'block';
            document.getElementById('info-user').textContent = `Login sebagai: ${json.username}`;
            generateQR();
            startPolling();
        } else if (json.status === 'success' && json.role !== 'resepsionis') {
            showAlert('alert-login', 'error', 'Akun ini bukan resepsionis.');
        } else {
            showAlert('alert-login', 'error', json.message);
        }
    } catch {
        showAlert('alert-login', 'error', 'Gagal menghubungi server.');
    }
});

document.getElementById('btn-logout').addEventListener('click', async function() {
    await fetch(API_AUTH, { method: 'DELETE', credentials: 'include' });
    clearInterval(pollingTimer);
    document.getElementById('section-dashboard').style.display = 'none';
    document.getElementById('section-login').style.display    = 'flex';
});

// --- QR Code ---
function generateQR() {
    const container = document.getElementById('qrcode');
    container.innerHTML = '';
    new QRCode(container, {
        text: URL_PASIEN,
        width: 180,
        height: 180,
        colorDark: '#1a73e8',
        colorLight: '#ffffff'
    });
}

// --- Polling ---
function startPolling() {
    fetchAntrian();
    pollingTimer = setInterval(fetchAntrian, 3000);
}

async function fetchAntrian() {
    try {
        const res  = await fetch(API_QUEUE, { credentials: 'include' });
        const json = await res.json();
        if (json.status !== 'success') return;
        renderTabel(json.data);
        document.getElementById('badge-total').textContent =
            `(${json.data.length} total, ${json.total_menunggu} menunggu)`;
    } catch {
        // silent fail pada polling
    }
}

function renderTabel(data) {
    const tbody = document.getElementById('tabel-antrian');
    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#888;">Belum ada antrian hari ini.</td></tr>';
        return;
    }

    tbody.innerHTML = data.map(row => `
        <tr>
            <td><strong>${row.nomor_antrian}</strong></td>
            <td>${escapeHtml(row.nama)}</td>
            <td>${escapeHtml(row.keluhan)}</td>
            <td><span class="badge badge-${row.status}">${row.status}</span></td>
            <td>
                ${row.status === 'menunggu'
                    ? `<button class="btn btn-danger" style="width:auto; padding:6px 12px; font-size:0.8rem;"
                         onclick="batalAntrian(${row.id})">Batal</button>`
                    : '—'}
            </td>
        </tr>
    `).join('');
}

async function batalAntrian(id) {
    if (!confirm('Batalkan antrian ini?')) return;
    try {
        const res  = await fetch(`${API_QUEUE}?id=${id}`, {
            method: 'DELETE',
            credentials: 'include'
        });
        const json = await res.json();
        if (json.status === 'success') {
            fetchAntrian();
        } else {
            showAlert('alert-dashboard', 'error', json.message);
        }
    } catch {
        showAlert('alert-dashboard', 'error', 'Gagal membatalkan antrian.');
    }
}

document.getElementById('btn-refresh').addEventListener('click', fetchAntrian);

document.getElementById('btn-reset').addEventListener('click', async function() {
    if (!confirm('Reset semua antrian hari ini? Semua antrian menunggu akan dibatalkan.')) return;
    try {
        const res  = await fetch(`${API_QUEUE}?action=reset`, {
            method: 'DELETE',
            credentials: 'include'
        });
        const json = await res.json();
        if (json.status === 'success') {
            showAlert('alert-dashboard', 'success', 'Antrian hari ini berhasil direset.');
            fetchAntrian();
        } else {
            showAlert('alert-dashboard', 'error', json.message);
        }
    } catch {
        showAlert('alert-dashboard', 'error', 'Gagal reset antrian.');
    }
});

// --- Helpers ---
function showAlert(id, type, msg) {
    const el = document.getElementById(id);
    el.className   = `alert alert-${type} show`;
    el.textContent = msg;
    setTimeout(() => { el.className = 'alert'; }, 4000);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
```

- [ ] **Step 3: Verifikasi di browser**

Buka `http://localhost/latihan-web/resepsionis.html`

Checklist:
- [ ] Form login tampil, bisa login dengan `resepsionis` / `password`
- [ ] QR code muncul setelah login
- [ ] Tabel antrian tampil dan auto-refresh setiap 3 detik
- [ ] Tombol Batal berfungsi (ubah status ke `batal`)
- [ ] Tombol Reset Antrian berfungsi
- [ ] Tombol Logout berfungsi

- [ ] **Step 4: Commit**

```bash
git add resepsionis.html assets/resepsionis.js
git commit -m "feat: halaman resepsionis dengan kelola antrian dan QR code generator"
```

---

## Task 8: dokter.html + assets/dokter.js — Halaman Dokter

**Files:**
- Create: `dokter.html`
- Create: `assets/dokter.js`

- [ ] **Step 1: Tulis `dokter.html`**

```html
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dokter — Klinik Gigi</title>
    <link rel="stylesheet" href="assets/style.css">
</head>
<body>

    <!-- Login -->
    <div class="login-wrapper" id="section-login">
        <div class="login-card">
            <h1 style="margin-bottom:8px;">🦷 Klinik Gigi</h1>
            <p class="subtitle">Login Dokter</p>
            <div id="alert-login" class="alert"></div>
            <form id="form-login">
                <div class="form-group">
                    <label>Username</label>
                    <input type="text" id="username" value="dokter" required>
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" id="password" value="password" required>
                </div>
                <button type="submit" class="btn btn-primary">Login</button>
            </form>
        </div>
    </div>

    <!-- Dashboard -->
    <div class="container" id="section-dashboard" style="display:none;">
        <h1>🦷 Panel Dokter</h1>
        <p class="subtitle" id="info-user"></p>

        <!-- Pasien sedang dipanggil -->
        <div class="card" style="text-align:center;">
            <p class="nomor-label">Pasien Sekarang</p>
            <div class="nomor-besar" id="nomor-sekarang">—</div>
            <p style="font-size:1.1rem; font-weight:600; color:#333; min-height:28px;" id="nama-sekarang"></p>
            <p style="color:#666; font-size:0.9rem; min-height:20px;" id="keluhan-sekarang"></p>
        </div>

        <!-- Tombol aksi -->
        <div class="card" style="display:flex; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-primary" id="btn-panggil" style="flex:1;">
                📢 Panggil Berikutnya
            </button>
            <button class="btn btn-success" id="btn-selesai" style="flex:1;" disabled>
                ✅ Selesai
            </button>
        </div>

        <div id="alert-dashboard" class="alert"></div>

        <!-- Daftar menunggu -->
        <div class="card">
            <p style="font-weight:600; margin-bottom:12px;">
                Antrian Menunggu
                <span id="badge-menunggu" style="color:#1a73e8;"></span>
            </p>
            <table>
                <thead>
                    <tr>
                        <th>No</th>
                        <th>Nama</th>
                        <th>Keluhan</th>
                    </tr>
                </thead>
                <tbody id="tabel-menunggu">
                    <tr><td colspan="3" style="text-align:center; color:#888;">Memuat...</td></tr>
                </tbody>
            </table>
        </div>

        <button class="btn btn-secondary" id="btn-logout">Logout</button>
    </div>

    <script src="assets/dokter.js"></script>
</body>
</html>
```

- [ ] **Step 2: Tulis `assets/dokter.js`**

```javascript
const API_AUTH  = 'api/auth.php';
const API_QUEUE = 'api/queue.php';

let pollingTimer      = null;
let idDipanggil       = null;
let antriansMenunggu  = [];

// --- Auth ---
document.getElementById('form-login').addEventListener('submit', async function(e) {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    try {
        const res  = await fetch(API_AUTH, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const json = await res.json();

        if (json.status === 'success' && json.role === 'dokter') {
            document.getElementById('section-login').style.display    = 'none';
            document.getElementById('section-dashboard').style.display = 'block';
            document.getElementById('info-user').textContent = `Login sebagai: ${json.username}`;
            startPolling();
        } else if (json.status === 'success' && json.role !== 'dokter') {
            showAlert('alert-login', 'error', 'Akun ini bukan dokter.');
        } else {
            showAlert('alert-login', 'error', json.message);
        }
    } catch {
        showAlert('alert-login', 'error', 'Gagal menghubungi server.');
    }
});

document.getElementById('btn-logout').addEventListener('click', async function() {
    await fetch(API_AUTH, { method: 'DELETE', credentials: 'include' });
    clearInterval(pollingTimer);
    document.getElementById('section-dashboard').style.display = 'none';
    document.getElementById('section-login').style.display    = 'flex';
});

// --- Polling ---
function startPolling() {
    fetchAntrian();
    pollingTimer = setInterval(fetchAntrian, 3000);
}

async function fetchAntrian() {
    try {
        const res  = await fetch(API_QUEUE, { credentials: 'include' });
        const json = await res.json();
        if (json.status !== 'success') return;

        const data = json.data;

        // Pasien sedang dipanggil
        const dipanggil = data.find(r => r.status === 'dipanggil');
        if (dipanggil) {
            idDipanggil = dipanggil.id;
            document.getElementById('nomor-sekarang').textContent  = dipanggil.nomor_antrian;
            document.getElementById('nama-sekarang').textContent   = dipanggil.nama;
            document.getElementById('keluhan-sekarang').textContent = dipanggil.keluhan;
            document.getElementById('btn-selesai').disabled        = false;
        } else {
            idDipanggil = null;
            document.getElementById('nomor-sekarang').textContent  = '—';
            document.getElementById('nama-sekarang').textContent   = '';
            document.getElementById('keluhan-sekarang').textContent = '';
            document.getElementById('btn-selesai').disabled        = true;
        }

        // Tabel menunggu
        antriansMenunggu = data.filter(r => r.status === 'menunggu');
        renderTabelMenunggu(antriansMenunggu);
        document.getElementById('badge-menunggu').textContent =
            `(${antriansMenunggu.length} pasien)`;

    } catch {
        // silent fail
    }
}

function renderTabelMenunggu(list) {
    const tbody = document.getElementById('tabel-menunggu');
    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#888;">Tidak ada antrian menunggu.</td></tr>';
        return;
    }
    tbody.innerHTML = list.map(row => `
        <tr>
            <td><strong>${row.nomor_antrian}</strong></td>
            <td>${escapeHtml(row.nama)}</td>
            <td>${escapeHtml(row.keluhan)}</td>
        </tr>
    `).join('');
}

// --- Tombol Panggil Berikutnya ---
document.getElementById('btn-panggil').addEventListener('click', async function() {
    if (antriansMenunggu.length === 0) {
        showAlert('alert-dashboard', 'info', 'Tidak ada pasien yang menunggu.');
        return;
    }

    const berikutnya = antriansMenunggu[0];

    try {
        const res  = await fetch(`${API_QUEUE}?id=${berikutnya.id}`, {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'dipanggil' })
        });
        const json = await res.json();
        if (json.status === 'success') {
            fetchAntrian();
        } else {
            showAlert('alert-dashboard', 'error', json.message);
        }
    } catch {
        showAlert('alert-dashboard', 'error', 'Gagal memanggil pasien.');
    }
});

// --- Tombol Selesai ---
document.getElementById('btn-selesai').addEventListener('click', async function() {
    if (!idDipanggil) return;

    try {
        const res  = await fetch(`${API_QUEUE}?id=${idDipanggil}`, {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'selesai' })
        });
        const json = await res.json();
        if (json.status === 'success') {
            fetchAntrian();
        } else {
            showAlert('alert-dashboard', 'error', json.message);
        }
    } catch {
        showAlert('alert-dashboard', 'error', 'Gagal mengubah status.');
    }
});

// --- Helpers ---
function showAlert(id, type, msg) {
    const el = document.getElementById(id);
    el.className   = `alert alert-${type} show`;
    el.textContent = msg;
    setTimeout(() => { el.className = 'alert'; }, 4000);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
```

- [ ] **Step 3: Verifikasi di browser**

Buka `http://localhost/latihan-web/dokter.html`

Checklist:
- [ ] Form login tampil, bisa login dengan `dokter` / `password`
- [ ] Setelah login, tampil panel dokter dengan nomor pasien sekarang
- [ ] Tombol "Panggil Berikutnya" memanggil pasien pertama dari antrian `menunggu`
- [ ] Nomor & nama pasien ter-update di display besar
- [ ] Tombol "Selesai" menjadi aktif saat ada pasien dipanggil
- [ ] Setelah klik Selesai, pasien hilang dari display dan tabel menunggu

- [ ] **Step 4: Test integrasi lengkap (3 tab browser)**

1. Tab 1: `http://localhost/latihan-web/index.html` — daftar sebagai pasien
2. Tab 2: `http://localhost/latihan-web/resepsionis.html` — login resepsionis, lihat tabel
3. Tab 3: `http://localhost/latihan-web/dokter.html` — login dokter, panggil pasien
4. Verifikasi: Tab 1 (pasien) otomatis update nomor dipanggil tanpa refresh

- [ ] **Step 5: Commit akhir**

```bash
git add dokter.html assets/dokter.js
git commit -m "feat: halaman dokter dengan panggil/selesai antrian dan polling real-time"
```

---

## Ringkasan Akun Default

| Role | Username | Password |
|------|----------|----------|
| Resepsionis | `resepsionis` | `password` |
| Dokter | `dokter` | `password` |

## URL Akses

| Halaman | URL |
|---------|-----|
| Pasien (QR Code) | `http://localhost/latihan-web/index.html` |
| Resepsionis | `http://localhost/latihan-web/resepsionis.html` |
| Dokter | `http://localhost/latihan-web/dokter.html` |
