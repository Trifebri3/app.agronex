<?php

namespace Database\Seeders;

use App\Models\EducationEnrollment;
use App\Models\EducationEvent;
use App\Models\EducationMaterial;
use App\Models\Expert;
use App\Models\Farm;
use App\Models\MentoringRequest;
use App\Models\User;
use Illuminate\Database\Seeder;

class MentoringAndEducationSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Tim Ahli AGRONEX
        $expertsData = [
            [
                'name' => 'Dr. Ir. Hendra Wijaya, M.Agr',
                'title' => 'Agronomis Senior · Hortikultura & Nutrisi Tanaman',
                'specialty' => 'agronomy',
                'bio' => 'Berpengalaman 15+ tahun mendampingi kebun cabai, tomat, melon, dan greenhouse komersial di Jawa Barat & Jawa Timur.',
                'service_modes' => ['field_visit', 'online'],
                'region' => 'Bandung Raya, Lembang, Ciwidey, Garut',
                'available_days' => [1, 2, 3, 4, 5, 6],
                'available_hours' => ['09:00', '11:00', '14:00', '16:00'],
                'rating' => 4.95,
                'completed_sessions_count' => 142,
            ],
            [
                'name' => 'Rina Kartika, S.P., M.Si',
                'title' => 'Spesialis Perlindungan Tanaman & PHT (Hama/Penyakit)',
                'specialty' => 'pest_disease',
                'bio' => 'Ahli diagnosa serangan hama trips, kutu kebul, antraknosa, layu fusarium, dan strategi Pengendalian Hama Terpadu ramah lingkungan.',
                'service_modes' => ['field_visit', 'online'],
                'region' => 'Jawa Barat, Jawa Tengah & Online Nasional',
                'available_days' => [1, 2, 3, 4, 5],
                'available_hours' => ['08:30', '10:30', '13:30', '15:30'],
                'rating' => 4.92,
                'completed_sessions_count' => 118,
            ],
            [
                'name' => 'Fajar Pratama, S.T.',
                'title' => 'IoT System & Smart Irrigation Engineer',
                'specialty' => 'iot_automation',
                'bio' => 'Spesialis pemasangan SoilSense, WaterSense, kalibrasi probe EC/pH, instalasi katup solenoid drip irrigation, dan panel tenaga surya.',
                'service_modes' => ['field_visit', 'online'],
                'region' => 'Bandung, Bogor, Malang & Support Online',
                'available_days' => [1, 2, 3, 4, 5, 6],
                'available_hours' => ['09:00', '11:00', '14:00', '16:30'],
                'rating' => 4.98,
                'completed_sessions_count' => 96,
            ],
            [
                'name' => 'Dedi Suryana, M.P.',
                'title' => 'Praktisi Pertanian Regeneratif, Kesehatan Tanah & Bisnis Tani',
                'specialty' => 'regenerative_soil',
                'bio' => 'Pendamping transisi pemulihan kesuburan tanah, pembuatan trichokompos, efisiensi biaya pupuk/buruh, dan analisa kelayakan usaha tani.',
                'service_modes' => ['field_visit', 'online'],
                'region' => 'Jawa Barat & Konsultasi Online',
                'available_days' => [1, 2, 3, 4, 5, 6],
                'available_hours' => ['09:00', '13:00', '15:00'],
                'rating' => 4.90,
                'completed_sessions_count' => 84,
            ],
        ];

        $experts = [];
        foreach ($expertsData as $item) {
            $experts[$item['specialty']] = Expert::query()->updateOrCreate(
                ['name' => $item['name']],
                $item,
            );
        }

        // 2. Seminar, Pelatihan & Sekolah Lapang
        $eventsData = [
            [
                'title' => 'Webinar Nasional: Membaca Data Sensor Tanah (pH, EC & Kelembapan) untuk Hemat Pupuk 30%',
                'event_type' => 'seminar',
                'delivery_mode' => 'online',
                'speaker_name' => 'Dr. Ir. Hendra Wijaya, M.Agr',
                'speaker_title' => 'Agronomis Senior Platform TERRA',
                'summary' => 'Pelajari cara menerjemahkan pembacaan sensor SoilSense dan WaterSense menjadi jadwal pemupukan yang presisi tanpa pemborosan.',
                'syllabus' => "1. Mengapa pemupukan berbasis kalender sering boros.\n2. Cara membaca hubungan pH tanah dan ketersediaan hara NPK.\n3. Simulasi penurunan biaya belanja pupuk pada kebun cabai & tomat.",
                'starts_at' => now()->addDays(4)->setTime(19, 0),
                'ends_at' => now()->addDays(4)->setTime(21, 0),
                'location_or_link' => 'https://meet.agronex.id/webinar-sensor-pupuk',
                'capacity' => 250,
                'enrolled_count' => 68,
                'is_free' => true,
                'price_idr' => 0,
            ],
            [
                'title' => 'Pelatihan Praktik Lapangan: Instalasi Irigasi Tetes & Mixer Fertigasi AB-Mix Otomatis',
                'event_type' => 'training',
                'delivery_mode' => 'hybrid',
                'speaker_name' => 'Fajar Pratama, S.T.',
                'speaker_title' => 'IoT & Smart Irrigation Engineer',
                'summary' => 'Workshop hands-on pemasangan katup solenoid 12V, konfigurasi ambang batas kelembapan otomatis, dan tombol pengaman E-Stop.',
                'syllabus' => "1. Perhitungan debit emitter drip dan tekanan pompa.\n2. Wiring relay opto-isolated & pengaman fail-safe durasi.\n3. Integrasi token perangkat ke APP AGRONEX.",
                'starts_at' => now()->addDays(9)->setTime(9, 0),
                'ends_at' => now()->addDays(9)->setTime(15, 0),
                'location_or_link' => 'Kebun Percontohan AGRONEX Lembang + Live Zoom',
                'capacity' => 45,
                'enrolled_count' => 24,
                'is_free' => true,
                'price_idr' => 0,
            ],
            [
                'title' => 'Sekolah Lapang Pertanian Regeneratif: Pemulihan Tanah Andosol & Pengendalian Layu Fusarium',
                'event_type' => 'field_school',
                'delivery_mode' => 'offline',
                'speaker_name' => 'Dedi Suryana, M.P. & Rina Kartika, M.Si',
                'speaker_title' => 'Tim Ahli Tanah & Perlindungan Tanaman',
                'summary' => 'Pendampingan langsung pembuatan trichokompos, manajemen drainase bedengan musim hujan, dan deteksi dini hama lewat kamera AI.',
                'syllabus' => "1. Uji cepat kesehatan mikroba & pH tanah di lapangan.\n2. Formulasi kompos matang & agen hayati Trichoderma.\n3. Praktek pemetaan polygon blok dan pencatatan biaya per m².",
                'starts_at' => now()->addDays(14)->setTime(8, 30),
                'ends_at' => now()->addDays(14)->setTime(14, 0),
                'location_or_link' => 'Sentra Hortikultura Ciwidey, Kabupaten Bandung',
                'capacity' => 40,
                'enrolled_count' => 19,
                'is_free' => true,
                'price_idr' => 0,
            ],
            [
                'title' => 'Klinik Bisnis Tani: Analisa Biaya Produksi, Upah Buruh & Strategi Margin Panen',
                'event_type' => 'webinar',
                'delivery_mode' => 'online',
                'speaker_name' => 'Dedi Suryana, M.P.',
                'speaker_title' => 'Praktisi Manajemen Usaha Tani',
                'summary' => 'Cara menggunakan fitur Buku Kas & Analisa Keuangan APP AGRONEX untuk memantau biaya per hektare, rasio upah buruh, dan ROI per siklus tanam.',
                'syllabus' => "1. Klasifikasi pos biaya pupuk, buruh, bibit, dan energi.\n2. Membaca grafik biaya per plot dan menentukan titik impas (BEP).\n3. Studi kasus peningkatan laba bersih kebun hortikultura.",
                'starts_at' => now()->addDays(20)->setTime(19, 30),
                'ends_at' => now()->addDays(20)->setTime(21, 0),
                'location_or_link' => 'https://meet.agronex.id/klinik-bisnis-tani',
                'capacity' => 300,
                'enrolled_count' => 51,
                'is_free' => true,
                'price_idr' => 0,
            ],
        ];

        $firstEvent = null;
        foreach ($eventsData as $ev) {
            $created = EducationEvent::query()->updateOrCreate(['title' => $ev['title']], $ev);
            $firstEvent ??= $created;
        }

        // 3. Perpustakaan Materi & Informasi Edukasi
        $materials = [
            [
                'title' => 'Panduan Lengkap Kalibrasi & Perawatan Sensor SoilSense dan WaterSense',
                'material_type' => 'module',
                'category' => 'iot_otomasi',
                'author_name' => 'Fajar Pratama, S.T.',
                'estimated_minutes' => 10,
                'tags' => ['sensor', 'kalibrasi', 'ph', 'ec', 'iot'],
                'summary' => 'Langkah praktis menjaga akurasi probe pH, EC, dan kelembapan tanah agar data telemetri selalu andal untuk rekomendasi ACRE.',
                'content' => "### 1. Mengapa Kalibrasi Sensor Sangat Penting?\nPembacaan sensor pH dan EC dapat mengalami pergeseran (drift) seiring penumpukan garam mineral atau pengeringan elektroda. Pembacaan yang meleset dapat menyebabkan kelebihan atau kekurangan dosis pupuk.\n\n### 2. Jadwal Kalibrasi yang Disarankan\n- **Sensor pH Air/Larutan:** Kalibrasi 2 titik (buffer pH 4.01 dan pH 6.86/7.00) setiap 2–4 minggu.\n- **Sensor EC/TDS:** Kalibrasi dengan larutan standar 1413 µS/cm setiap 1 bulan.\n- **Probe Kelembapan Tanah:** Periksa konsistensi kontak tanah setiap habis olah lahan.\n\n### 3. Prosedur Pembersihan Aman\n1. Bilas ujung probe menggunakan air bersih/aquades setelah digunakan.\n2. Jangan menggosok bola kaca elektroda pH dengan kain kasar.\n3. Simpan elektroda pH dalam kondisi lembap dengan larutan KCl 3M.",
            ],
            [
                'title' => 'Manajemen Irigasi Tetes Berbasis Kelembapan Tanah untuk Cabai & Tomat',
                'material_type' => 'sop_sheet',
                'category' => 'budidaya',
                'author_name' => 'Dr. Ir. Hendra Wijaya, M.Agr',
                'estimated_minutes' => 8,
                'tags' => ['irigasi', 'cabai', 'tomat', 'drip'],
                'summary' => 'SOP penentuan ambang batas kelembapan tanah dan durasi penyiraman pagi/siang agar akar tidak kekurangan air maupun tergenang.',
                'content' => "### Prinsip Dasar Irigasi Presisi\nTanaman hortikultura seperti cabai dan tomat sangat sensitif terhadap fluktuasi air ekstrem. Kekurangan air saat pembungaan memicu kerontokan bunga, sedangkan kelebihan air memicu busuk akar.\n\n### Acuan Praktis di APP AGRONEX\n1. Pasang sensor SoilSense pada kedalaman zona akar aktif (15–20 cm).\n2. Atur jadwal otomatis ambang batas pada menu **Otomasi & Fertigasi**: aktifkan katup selama 5–8 menit jika kelembapan turun di bawah 42%.\n3. Selalu aktifkan batas pengaman durasi (`max_duration_seconds`) untuk mencegah kebocoran air bila sensor terputus.",
            ],
            [
                'title' => 'Mengenal Pertanian Regeneratif: Meningkatkan Bahan Organik & Mikroba Tanah',
                'material_type' => 'article',
                'category' => 'regeneratif',
                'author_name' => 'Dedi Suryana, M.P.',
                'estimated_minutes' => 12,
                'tags' => ['regeneratif', 'kompos', 'tanah', 'mulsa'],
                'summary' => 'Strategi terukur mengembalikan kesehatan tanah melalui kompos matang, mulsa organik, rotasi tanaman, dan pengurangan input kimia berlebih.',
                'content' => "### Apa Itu Pertanian Regeneratif Berbasis Data?\nPertanian regeneratif bukan berarti menolak teknologi, melainkan memanfaatkan data sensor dan catatan historis untuk memulihkan kesuburan biologi tanah sambil menjaga produktivitas ekonomi petani.\n\n### 4 Pilar Praktis di Lapangan\n1. **Minimalkan Gangguan Tanah Berlebih:** Olah tanah seperlunya dan pertahankan struktur agregat.\n2. **Jaga Penutup Tanah (Mulsa):** Gunakan mulsa jerami atau tanaman penutup untuk menekan penguapan air.\n3. **Tambahkan Bahan Organik Terfermentasi:** Aplikasikan kompos matang (C/N rasio seimbang) diperkaya Trichoderma.\n4. **Pantau Tren pH & EC Tanah:** Gunakan Mode Regeneratif pada **Rekomendasi ACRE** untuk menyeimbangkan nutrisi jangka panjang.",
            ],
            [
                'title' => 'Deteksi Dini Hama Trips, Kutu Kebul & Antraknosa dengan Kamera Diagnosa AI',
                'material_type' => 'video_guide',
                'category' => 'hama_penyakit',
                'author_name' => 'Rina Kartika, S.P., M.Si',
                'estimated_minutes' => 7,
                'tags' => ['hama', 'penyakit', 'kamera ai', 'pht'],
                'summary' => 'Teknik memotret gejala daun dan buah agar Vision AI memberikan analisa awal yang akurat sebelum melakukan tindakan pengendalian PHT.',
                'content' => "### Tips Pengambilan Foto untuk Kamera Diagnosa TERRA\n- Ambil foto di pencahayaan alami (pagi/sore), hindari bayangan tajam menutupi bercak daun.\n- Foto dari jarak 15–25 cm dengan fokus tajam pada bagian bawah dan atas daun.\n- Sertakan catatan singkat umur tanaman (HST) dan riwayat cuaca/hujan terakhir.\n\n### Tindak Lanjut Pengendalian Hama Terpadu (PHT)\nJika tingkat risiko sedang/tinggi, lakukan verifikasi langsung pada minimal 10 titik sampel blok sebelum memutuskan aplikasi pengendali hayati atau konsultasi melalui menu **Pendampingan Ahli**.",
            ],
            [
                'title' => 'Cara Menghitung Biaya Produksi per Hektare & Titik Impas (BEP) Usaha Tani',
                'material_type' => 'module',
                'category' => 'bisnis_tani',
                'author_name' => 'Dedi Suryana, M.P.',
                'estimated_minutes' => 9,
                'tags' => ['keuangan', 'biaya pupuk', 'upah buruh', 'roi'],
                'summary' => 'Panduan mencatat belanja pupuk, upah buruh harian (HOK), bibit, dan hasil panen secara disiplin agar margin keuntungan terukur per blok.',
                'content' => "### Mengapa Banyak Kebun Merasa Panen Bagus tapi Kas Tipis?\nSering kali biaya harian kecil seperti upah buruh sisipan, perekat pestisida, BBM/listrik pompa, dan ongkos angkut tidak tercatat.\n\n### Langkah Analisa di APP AGRONEX\n1. Petakan polygon tiap blok di menu **Lahan & Plot** agar luas m² dan hektare akurat.\n2. Catat setiap belanja pupuk, upah buruh, dan penjualan panen di tab **Keuangan & Analisa**.\n3. Evaluasi rasio **Biaya per m² per Blok** dan **Struktur Biaya per Kategori** setiap akhir bulan untuk menekan pos biaya yang kurang efisien.",
            ],
            [
                'title' => 'Formulasi Nutrisi Hidroponik AB-Mix & Pengendalian pH/EC yang Aman',
                'material_type' => 'sop_sheet',
                'category' => 'budidaya',
                'author_name' => 'Dr. Ir. Hendra Wijaya, M.Agr',
                'estimated_minutes' => 11,
                'tags' => ['hidroponik', 'ab-mix', 'fertigasi', 'ec'],
                'summary' => 'Aturan emas pencampuran pekatan A dan B, waktu homogenisasi tangki, serta batas keamanan dosis otomatis agar akar tidak terbakar.',
                'content' => "### Aturan Wajib Pencampuran Stok A dan Stok B\nJangan pernah mencampurkan pekatan A (kalsium nitrat) dan pekatan B (fosfat/sulfat) secara langsung dalam bentuk konsentrat karena akan membentuk endapan kalsium sulfat yang tidak dapat diserap tanaman.\n\n### Prosedur Dosing Otomatis yang Aman\n1. Pastikan pompa sirkulasi/pengaduk aktif saat dosing berlangsung.\n2. Berikan jeda homogenisasi 2–5 menit sebelum sensor WaterSense membaca EC ulang.\n3. Tetapkan batas maksimal durasi dosing di sistem fertigasi sebagai pengaman anti-overdose.",
            ],
        ];

        foreach ($materials as $mat) {
            EducationMaterial::query()->updateOrCreate(
                ['title' => $mat['title']],
                array_merge($mat, ['published_at' => now()->subDays(3)]),
            );
        }

        // 4. Contoh Jadwal Pendampingan & Pendaftaran Seminar untuk akun dummy1
        $dummy1 = User::query()->where('email', 'dummy1@agronex.id')->first();
        if ($dummy1 !== null) {
            $farm1 = Farm::query()->where('owner_id', $dummy1->id)->first();
            if ($farm1 !== null && MentoringRequest::query()->where('user_id', $dummy1->id)->count() === 0) {
                MentoringRequest::query()->create([
                    'ticket_code' => 'AGX-MNT-261201',
                    'user_id' => $dummy1->id,
                    'farm_id' => $farm1->id,
                    'expert_id' => $experts['agronomy']->id,
                    'service_mode' => 'field_visit',
                    'topic_category' => 'agronomy',
                    'title' => 'Pendampingan Lapangan Evaluasi Fase Pembungaan Cabai Blok A',
                    'description' => 'Mohon pendampingan pengecekan keseragaman bakal bunga cabai (34 HST) dan penyesuaian dosis kalium & kalsium.',
                    'preferred_date' => now()->addDays(2)->toDateString(),
                    'scheduled_at' => now()->addDays(2)->setTime(9, 0),
                    'duration_minutes' => 90,
                    'location_address' => $farm1->location ?? 'Lembang, Bandung Barat',
                    'status' => 'scheduled',
                    'auto_scheduled' => true,
                    'expert_notes' => 'Jadwal kunjungan lapangan otomatis dikonfirmasi. Tim ahli akan membawa pH/EC meter pembanding untuk verifikasi kalibrasi SoilSense.',
                ]);

                MentoringRequest::query()->create([
                    'ticket_code' => 'AGX-MNT-261202',
                    'user_id' => $dummy1->id,
                    'farm_id' => $farm1->id,
                    'expert_id' => $experts['iot_automation']->id,
                    'service_mode' => 'online',
                    'topic_category' => 'iot_automation',
                    'title' => 'Konsultasi Online Kalibrasi Sensor WaterSense & Jadwal Fertigasi AB-Mix',
                    'description' => 'Review target EC 2.0 mS/cm pada Greenhouse B serta penyiapan aturan fail-safe pompa.',
                    'preferred_date' => now()->addDays(1)->toDateString(),
                    'scheduled_at' => now()->addDays(1)->setTime(14, 0),
                    'duration_minutes' => 60,
                    'meeting_link' => 'https://meet.agronex.id/konsultasi/AGX-MNT-261202',
                    'status' => 'scheduled',
                    'auto_scheduled' => true,
                    'expert_notes' => 'Tautan ruang konsultasi online telah aktif otomatis sesuai jadwal.',
                ]);
            }

            if ($firstEvent !== null) {
                EducationEnrollment::query()->firstOrCreate(
                    ['event_id' => $firstEvent->id, 'user_id' => $dummy1->id],
                    ['status' => 'registered', 'registered_at' => now()->subDay()],
                );
            }
        }
    }
}
