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
        if (!res.ok || json.status !== 'success') return;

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
