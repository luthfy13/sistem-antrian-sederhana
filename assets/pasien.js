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
        if (!res.ok || json.status !== 'success') return;

        // Update nomor dipanggil
        const dipanggil = json.sedang_dipanggil;
        document.getElementById('nomor-dipanggil').textContent = dipanggil ?? '—';

        const menunggu = json.total_menunggu;
        document.getElementById('info-menunggu').textContent =
            `${menunggu} pasien menunggu`;

        // Update posisi saya jika sudah daftar
        if (idSaya !== null) {
            const list = json.data;
            const antrian = list.find(r => String(r.id) === String(idSaya));
            if (antrian) {
                const posisi = list
                    .filter(r => r.status === 'menunggu')
                    .findIndex(r => String(r.id) === String(idSaya));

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
