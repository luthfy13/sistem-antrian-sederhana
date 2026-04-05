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
        if (!res.ok || json.status !== 'success') return;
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
                         data-id="${parseInt(row.id, 10)}" data-action="batal">Batal</button>`
                    : '—'}
            </td>
        </tr>
    `).join('');
}

// Event delegation for Batal button clicks
document.getElementById('tabel-antrian').addEventListener('click', function(e) {
    const btn = e.target.closest('button[data-action="batal"]');
    if (!btn) return;
    const id = parseInt(btn.dataset.id, 10);
    if (id > 0) batalAntrian(id);
});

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
