<?php

namespace Tests\Feature\Api\V1;

use App\Models\Crop;
use Database\Seeders\CropCatalogSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CropCycleAndObservationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class, CropCatalogSeeder::class]);
    }

    public function test_crop_cycle_calculates_age_dynamically_and_tracks_independent_growth_stage(): void
    {
        Storage::fake('public');

        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Agronomist',
            'email' => 'agro@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Cabai Garut',
        ])->assertCreated()->json('data.id');

        $plotId = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok Cabai 1',
            'area' => 800,
        ])->assertCreated()->json('data.id');

        $chili = Crop::query()->where('name', 'Chili Pepper')->with('varieties')->firstOrFail();
        $variety = $chili->varieties->first();
        $plantingDate = now()->subDays(14)->toDateString();

        $cycleRes = $this->withToken($token)->postJson('/api/v1/crop-cycles', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'crop_id' => $chili->id,
            'variety_id' => $variety?->id,
            'planting_date' => $plantingDate,
            'initial_population' => 1200,
            'growth_stage' => 'early_vegetative',
        ])->assertCreated();

        $cycleId = $cycleRes->json('data.id');
        $this->assertSame(14, $cycleRes->json('data.age_days'));
        $this->assertNotNull($cycleRes->json('data.expected_harvest_date'));

        // Record observation 4 days ago (should calculate plant_age_days = 10)
        $obsDate = now()->subDays(4)->toDateString();
        $obsRes = $this->withToken($token)->postJson("/api/v1/crop-cycles/{$cycleId}/observations", [
            'observation_date' => $obsDate,
            'observed_stage' => 'late_vegetative',
            'plant_condition' => 'healthy',
            'symptoms' => ['minor leaf curl'],
            'notes' => 'Vigorous branching observed.',
            'sync_cycle_stage' => true,
        ])->assertCreated();

        $this->assertSame(10, $obsRes->json('data.plant_age_days'));
        $this->assertSame('late_vegetative', $obsRes->json('data.observed_stage'));

        // Verify crop cycle growth_stage updated independently while age_days stays 14
        $this->withToken($token)->getJson("/api/v1/crop-cycles/{$cycleId}")
            ->assertOk()
            ->assertJsonPath('data.age_days', 14)
            ->assertJsonPath('data.growth_stage', 'late_vegetative');

        // Upload valid crop photo (1x1 PNG binary payload without requiring GD extension)
        $pngBinary = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $fakeImage = UploadedFile::fake()->createWithContent('leaf.png', $pngBinary);

        $photoRes = $this->withToken($token)->post("/api/v1/crop-cycles/{$cycleId}/photos", [
            'photo' => $fakeImage,
            'image_type' => 'leaf',
        ])->assertCreated();

        $this->assertSame('leaf', $photoRes->json('data.image_type'));
        $this->assertDatabaseCount('media_files', 1);
        $this->assertDatabaseCount('crop_photos', 1);
    }

    public function test_crop_cycle_rejects_plot_from_another_farm(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Multi Farm Owner',
            'email' => 'multi@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmA = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Farm A',
        ])->json('data.id');

        $farmB = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Farm B',
        ])->json('data.id');

        $plotB = $this->withToken($token)->postJson("/api/v1/farms/{$farmB}/plots", [
            'name' => 'Plot on Farm B',
        ])->json('data.id');

        $crop = Crop::query()->firstOrFail();

        $this->withToken($token)->postJson('/api/v1/crop-cycles', [
            'farm_id' => $farmA,
            'plot_id' => $plotB,
            'crop_id' => $crop->id,
            'planting_date' => now()->toDateString(),
        ])->assertUnprocessable()->assertJsonValidationErrors(['plot_id']);
    }
}
