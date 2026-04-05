# Sistem Antrian Dokter Gigi — Design Doc

**Tanggal:** 2026-04-05
**Status:** Disetujui
**Teknologi:** PHP 8.5 + MySQL (native) + HTML/CSS/JS

---

## Ringkasan

Sistem antrian berbasis web untuk praktik dokter gigi dengan 1 dokter. Pasien mendaftar antrian dengan scan QR code yang dipasang di klinik. Resepsionis dan dokter login untuk mengelola antrian. Antrian diperbarui secara real-time via AJAX polling.

---

## Arsitektur

**Pendekatan:** REST API (PHP) + Frontend (HTML/JS) terpisah.

```
latihan-web/
├── api/
│   ├── config.php        ← Koneksi database MySQL
│   ├── queue.php         ← Endpoint CRUD antrian
│   └── auth.php          ← Endpoint login/logout
├── index.html            ← Halaman pasien (QR code → form daftar + display antrian)
├── resepsionis.html      ← Halaman resepsionis (kelola antrian + tampilkan QR)
├── dokter.html           ← Halaman dokter (panggil/selesaikan pasien)
└── assets/
    ├── pasien.js         ← Logic JS untuk index.html (form daftar + polling)
    ├── resepsionis.js    ← Logic JS untuk resepsionis.html (kelola antrian + QR)
    ├── dokter.js         ← Logic JS untuk dokter.html (panggil/selesai)
    └── style.css         ← Styling bersama
```

**Alur data:**
1. Frontend memanggil endpoint PHP via `fetch()` (JSON)
2. PHP memproses, query MySQL, return JSON
3. Frontend polling `GET api/queue.php` setiap 3 detik untuk update real-time

---

## Database

**Database name:** `klinik_antrian`
**Host:** localhost | **User:** root | **Password:** root

### Tabel `antrian`

```sql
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
```

### Tabel `users`

```sql
CREATE TABLE users (
    id        INT AUTO_INCREMENT PRIMARY KEY,
    username  VARCHAR(50) NOT NULL UNIQUE,
    password  VARCHAR(255) NOT NULL,
    role      ENUM('resepsionis','dokter') NOT NULL
);
```

**Catatan:** Nomor antrian dihitung per hari berdasarkan `tanggal = CURDATE()`. Setiap hari baru nomor mulai dari 1 otomatis.

---

## API Endpoints

### `api/queue.php`

| Method | Parameter | Akses | Fungsi |
|--------|-----------|-------|--------|
| GET | — | Semua | Ambil daftar antrian hari ini |
| POST | body JSON | Pasien | Daftar antrian baru |
| PUT | `?id={id}` + body JSON | Resepsionis/Dokter | Update status antrian |
| DELETE | `?id={id}` | Resepsionis | Batalkan antrian |

**Contoh response GET:**
```json
{
  "status": "success",
  "data": [
    {
      "id": 1,
      "nomor_antrian": 1,
      "nama": "Budi Santoso",
      "keluhan": "Sakit gigi",
      "status": "dipanggil"
    }
  ],
  "sedang_dipanggil": 1,
  "total_menunggu": 4
}
```

**Contoh response error:**
```json
{
  "status": "error",
  "message": "Nama tidak boleh kosong"
}
```

### `api/auth.php`

| Method | Fungsi |
|--------|--------|
| POST | Login (username + password), set PHP session |
| DELETE | Logout, destroy session |

---

## Halaman Frontend

### `index.html` — Pasien (via QR Code)
- Form pendaftaran: nama, nomor HP, keluhan
- Setelah daftar: tampilkan nomor antrian yang diterima
- Display real-time: nomor sedang dipanggil + posisi antrian pasien
- AJAX polling setiap 3 detik

### `resepsionis.html` — Resepsionis
- Form login (username + password)
- Tabel daftar antrian hari ini (semua status)
- Aksi per baris: batalkan antrian
- Tombol reset antrian harian
- Tampilkan QR code yang mengarah ke `index.html` (pakai library qrcode.js via CDN)

### `dokter.html` — Dokter
- Form login (username + password)
- Tampilan besar: nomor & nama pasien sedang dipanggil
- Tombol "Panggil Berikutnya" — ambil antrian `menunggu` pertama → set `dipanggil`
- Tombol "Selesai" — set status `dipanggil` → `selesai`
- Daftar preview antrian menunggu
- AJAX polling setiap 3 detik

---

## QR Code

QR code di-generate di sisi frontend menggunakan **qrcode.js** (CDN). QR code berisi URL `http://localhost/latihan-web/index.html` (URL Laragon lokal). URL ini di-hardcode di `resepsionis.js` dan bisa diubah jika server dipindah. QR code dicetak/ditempel di meja resepsionis atau ruang tunggu.

---

## Error Handling

- Semua response API menggunakan format JSON konsisten: `{"status": "success/error", ...}`
- Validasi input di frontend (HTML `required`) dan di backend PHP
- Koneksi database gagal → HTTP 500 + pesan error JSON
- Aksi yang butuh login tapi tidak ada session → HTTP 401

---

## Keamanan

- Password disimpan dengan `password_hash()`, diverifikasi dengan `password_verify()`
- Input di-sanitasi dengan `mysqli_real_escape_string()` (cegah SQL injection)
- Autentikasi via PHP Session (`session_start()`)
- Pasien tidak punya session → tidak bisa akses endpoint update/delete
- CORS header dibatasi untuk `localhost`

---

## Batasan Scope

- 1 dokter, 1 antrian tunggal
- Tidak ada notifikasi SMS/WhatsApp
- Tidak ada riwayat pasien lintas hari (hanya hari ini)
- Tidak ada fitur appointment/booking jadwal
