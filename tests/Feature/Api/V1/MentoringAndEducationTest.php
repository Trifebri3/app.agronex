<?php

namespace Tests\Feature\Api\V1;

use App\Models\EducationEvent;
use Database\Seeders\MentoringAndEducationSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MentoringAndEducationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class, MentoringAndEducationSeeder::class]);
    }

    public function test_auto_scheduling_mentoring_field_visit_and_online_consultation(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Konsultasi',
            'email' => 'konsul@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Garut Selatan',
            'location' => 'Garut, Jawa Barat',
        ])->assertCreated()->json('data.id');

        // 1. Pengajuan Pendampingan Lapangan -> Auto-schedule ahli agronomi
        $fieldRes = $this->withToken($token)->postJson('/api/v1/mentoring/requests', [
            'farm_id' => $farmId,
            'service_mode' => 'field_visit',
            'topic_category' => 'agronomy',
            'title' => 'Cek Pertumbuhan Cabai Fase Pembungaan',
            'description' => 'Mohon kunjungan pengecekan bakal bunga yang rontok.',
            'preferred_date' => now()->addDays(3)->toDateString(),
        ])->assertCreated();

        $this->assertTrue((bool) $fieldRes->json('data.auto_scheduled'));
        $this->assertNotNull($fieldRes->json('data.scheduled_at'));
        $this->assertSame('scheduled', $fieldRes->json('data.status'));
        $this->assertSame('agronomy', $fieldRes->json('data.expert.specialty'));
        $this->assertStringStartsWith('AGX-MNT-', (string) $fieldRes->json('data.ticket_code'));

        // 2. Pengajuan Konsultasi Online kedua pada tanggal sama -> otomatis dapat slot tanpa bentrok + link online
        $onlineRes = $this->withToken($token)->postJson('/api/v1/mentoring/requests', [
            'farm_id' => $farmId,
            'service_mode' => 'online',
            'topic_category' => 'agronomy',
            'title' => 'Review Dosis Pupuk Kalsium Online',
            'description' => 'Diskusi online dosis kocor kalsium nitrat.',
            'preferred_date' => now()->addDays(3)->toDateString(),
        ])->assertCreated();

        $this->assertNotNull($onlineRes->json('data.meeting_link'));
        $this->assertNotSame($fieldRes->json('data.scheduled_at'), $onlineRes->json('data.scheduled_at'));

        // 3. Tandai selesai
        $reqId = $onlineRes->json('data.id');
        $this->withToken($token)->putJson("/api/v1/mentoring/requests/{$reqId}/status", [
            'status' => 'completed',
        ])->assertOk()->assertJsonPath('data.status', 'completed');
    }

    public function test_education_seminar_enrollment_and_materials_library(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Peserta Seminar',
            'email' => 'peserta@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');

        $event = EducationEvent::query()->firstOrFail();
        $initialCount = $event->enrolled_count;

        // Daftar seminar
        $this->withToken($token)
            ->postJson("/api/v1/education/events/{$event->id}/enroll")
            ->assertCreated();

        $this->assertSame($initialCount + 1, $event->fresh()->enrolled_count);

        // Daftar ulang tidak menambah double count
        $this->withToken($token)
            ->postJson("/api/v1/education/events/{$event->id}/enroll")
            ->assertOk();

        $this->assertSame($initialCount + 1, $event->fresh()->enrolled_count);

        // Daftar materi & tambah materi baru
        $this->withToken($token)
            ->getJson('/api/v1/education/materials?category=iot_otomasi')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $matId = $this->withToken($token)->postJson('/api/v1/education/materials', [
            'title' => 'Tips Drainase Bedengan Musim Hujan',
            'material_type' => 'article',
            'category' => 'budidaya',
            'summary' => 'Cara membuat parit pembuangan air agar akar tidak busuk.',
            'content' => 'Buat tinggi bedengan minimal 35 cm dengan saluran pembuangan lancar.',
        ])->assertCreated()->json('data.id');

        $this->withToken($token)
            ->getJson("/api/v1/education/materials/{$matId}")
            ->assertOk()
            ->assertJsonPath('data.views_count', 1);
    }
}
