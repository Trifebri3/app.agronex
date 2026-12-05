<?php

namespace Database\Seeders;

use App\Models\AiModel;
use App\Models\AiProvider;
use App\Models\KnowledgeCategory;
use App\Models\KnowledgeDocument;
use App\Models\LocalKnowledgeRecord;
use Illuminate\Database\Seeder;

class KnowledgeAndAiSeeder extends Seeder
{
    public function run(): void
    {
        $gemini = AiProvider::query()->firstOrCreate(
            ['provider_code' => 'GEMINI'],
            [
                'provider_name' => 'Google Gemini API',
                'base_url' => 'https://generativelanguage.googleapis.com/v1beta',
                'status' => 'active',
            ],
        );

        AiModel::query()->firstOrCreate(
            ['provider_id' => $gemini->id, 'model_name' => 'gemini-3.5-flash-lite'],
            [
                'model_type' => 'multimodal',
                'capabilities' => ['text', 'structured_json', 'vision'],
                'status' => 'active',
            ],
        );

        AiProvider::query()->firstOrCreate(
            ['provider_code' => 'OPENAI'],
            ['provider_name' => 'OpenAI API', 'base_url' => 'https://api.openai.com/v1', 'status' => 'standby'],
        );

        AiProvider::query()->firstOrCreate(
            ['provider_code' => 'ANTHROPIC'],
            ['provider_name' => 'Anthropic Claude API', 'base_url' => 'https://api.anthropic.com/v1', 'status' => 'standby'],
        );

        $catIrrigation = KnowledgeCategory::query()->firstOrCreate(
            ['slug' => 'irigasi-fertigasi'],
            ['name' => 'Irigasi & Fertigasi Presisi', 'description' => 'Panduan pengaturan kadar air, EC, pH larutan, dan jadwal penyiraman.'],
        );
        $catRegen = KnowledgeCategory::query()->firstOrCreate(
            ['slug' => 'pertanian-regeneratif'],
            ['name' => 'Pertanian Regeneratif & Kesehatan Tanah', 'description' => 'Pengomposan, mulsa organik, rotasi tanaman, dan mikrobioma tanah.'],
        );
        $catPest = KnowledgeCategory::query()->firstOrCreate(
            ['slug' => 'hama-penyakit'],
            ['name' => 'Pengendalian Hama & Penyakit Terpadu (PHT)', 'description' => 'Identifikasi gejala stres biotik/abiotik dan penanganan aman.'],
        );

        $documents = [
            [
                'category_id' => $catIrrigation->id,
                'title' => 'SOP Kelembapan Tanah & Fertigasi Cabai Merah Fase Vegetatif–Generatif',
                'content' => 'Pada tanaman cabai merah (Capsicum annuum), kelembapan tanah optimal berada pada kisaran 55–70% kapasitas lapang dengan pH tanah 6,0–6,8. Pada fase vegetatif awal (0–25 HST), target EC larutan fertigasi adalah 1,2–1,6 mS/cm dengan rasio Nitrogen lebih tinggi. Memasuki pembungaan dan pembuahan (>35 HST), tingkatkan EC bertahap ke 1,8–2,2 mS/cm dengan peningkatan Kalium dan Kalsium untuk mencegah busuk ujung buah (blossom end rot). Hindari penggenangan berkepanjangan untuk menekan risiko layu bakteri (Ralstonia) dan layu fusarium.',
                'document_type' => 'sop',
                'knowledge_class' => 'expert_validated_practice',
                'source_name' => 'Panduan Budidaya Hortikultura TERRA / Balitsa',
                'crop_relevance' => 'Chili Pepper',
                'growth_stage_relevance' => 'early_vegetative',
                'validation_status' => 'approved',
                'published_at' => now(),
            ],
            [
                'category_id' => $catRegen->id,
                'title' => 'Penggunaan Mulsa Organik Jerami & Kompos Trichoderma untuk Konservasi Air',
                'content' => 'Aplikasi mulsa organik jerami setebal 3–5 cm pada bedengan hortikultura mampu menurunkan evaporasi permukaan tanah hingga 25–35%, menjaga suhu zona akar tetap stabil, dan meningkatkan aktivitas cacing serta mikroba tanah. Pencampuran kompos matang dengan agens hayati Trichoderma sp. sebelum tanam membantu menekan patogen tular tanah secara preventif sesuai prinsip pertanian regeneratif.',
                'document_type' => 'regen_guideline',
                'knowledge_class' => 'scientific_evidence',
                'source_name' => 'Literatur Pertanian Regeneratif Tropis',
                'crop_relevance' => 'All',
                'validation_status' => 'approved',
                'published_at' => now(),
            ],
            [
                'category_id' => $catPest->id,
                'title' => 'Deteksi Dini Daun Keriting, Klorosis, dan Serangan Trips/Tungau pada Cabai & Tomat',
                'content' => 'Daun muda menggulung ke atas disertai bercak keperakan di balik daun umumnya mengindikasikan serangan trips (Thrips parvispinus), sedangkan penggulungan ke bawah dengan permukaan kaku mengarah pada tungau kuning (Polyphagotarsonemus latus). Klorosis merata pada daun tua menunjukkan potensi defisiensi Nitrogen, sementara klorosis antar-tulang daun muda sering berkaitan dengan pH terlalu tinggi atau kekurangan Zat Besi/Magnesium. Lakukan pengamatan populasi terlebih dahulu sebelum tindakan pengendalian.',
                'document_type' => 'crop_guide',
                'knowledge_class' => 'institutional_guideline',
                'source_name' => 'Pedoman PHT Hortikultura Nasional',
                'crop_relevance' => 'Tomato',
                'validation_status' => 'approved',
                'published_at' => now(),
            ],
        ];

        foreach ($documents as $doc) {
            KnowledgeDocument::query()->firstOrCreate(['title' => $doc['title']], $doc);
        }

        LocalKnowledgeRecord::query()->firstOrCreate(
            ['title' => 'Penyiraman Pagi Sebelum Pukul 08.00 & Mulsa Jerami di Dataran Tinggi Lembang'],
            [
                'description' => 'Praktik lokal petani dataran tinggi Bandung Barat untuk mengurangi kelembapan berlebih di malam hari yang memicu embun tepung dan antraknosa.',
                'farming_practice' => 'Petani melakukan penyiraman utama pukul 06.30–08.00 WIB dan menghindari penyiraman tajuk setelah pukul 15.00 WIB, dikombinasikan dengan mulsa jerami kering di musim kemarau.',
                'location' => 'Lembang, Jawa Barat',
                'validation_status' => 'community_reviewed',
            ],
        );
    }
}
