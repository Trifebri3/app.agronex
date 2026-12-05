<?php

namespace Tests\Feature\Api\V1;

use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FarmPolygonAndFinanceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class]);
    }

    public function test_farm_and_plot_polygon_mapping_and_financial_cost_analytics(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Pemilik Kebun Naga',
            'email' => 'naga@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun NAGA',
            'area' => 2,
            'area_unit' => 'ha',
        ])->assertCreated()->json('data.id');

        // 1. Simpan batas polygon utama lahan
        $farmGeometry = [
            'type' => 'Polygon',
            'color' => '#10b981',
            'area_m2' => 20000,
            'perimeter_m' => 565,
            'coordinates' => [
                [-6.8110, 107.6170],
                [-6.8110, 107.6185],
                [-6.8122, 107.6185],
                [-6.8122, 107.6170],
            ],
        ];

        $this->withToken($token)->putJson("/api/v1/farms/{$farmId}", [
            'latitude' => -6.8116,
            'longitude' => 107.6177,
            'geometry' => $farmGeometry,
            'area' => 2,
            'area_unit' => 'ha',
        ])->assertOk()
            ->assertJsonPath('data.geometry.type', 'Polygon')
            ->assertJsonCount(4, 'data.geometry.coordinates');

        // 2. Buat Plot langsung beserta polygon GIS-nya
        $plotGeometry = [
            'type' => 'Polygon',
            'color' => '#0ea5e9',
            'area_m2' => 5000,
            'perimeter_m' => 280,
            'coordinates' => [
                [-6.8111, 107.6171],
                [-6.8111, 107.6178],
                [-6.8117, 107.6178],
                [-6.8117, 107.6171],
            ],
        ];

        $plotId = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok Utara A',
            'area' => 5000,
            'area_unit' => 'm2',
            'soil_type' => 'Andosol',
            'geometry' => $plotGeometry,
        ])->assertCreated()
            ->assertJsonPath('data.geometry.color', '#0ea5e9')
            ->json('data.id');

        // 3. Catat belanja pupuk (auto-hitung quantity * unit_price = 5 * 180.000 = 900.000)
        $fertTxId = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/transactions", [
            'plot_id' => $plotId,
            'transaction_type' => 'expense',
            'category' => 'fertilizer',
            'title' => 'Belanja NPK Mutiara 16-16-16',
            'transaction_date' => '2026-12-01',
            'quantity' => 5,
            'unit' => 'sak',
            'unit_price' => 180000,
            'vendor_or_worker' => 'Kios Tani Subur',
            'payment_method' => 'cash',
        ])->assertCreated()
            ->assertJsonPath('data.amount', 900000)
            ->json('data.id');

        // 4. Catat upah buruh harian
        $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/transactions", [
            'plot_id' => $plotId,
            'transaction_type' => 'expense',
            'category' => 'labor',
            'title' => 'Upah 4 Buruh Olah Lahan & Gulma',
            'transaction_date' => '2026-12-02',
            'quantity' => 4,
            'unit' => 'HOK',
            'unit_price' => 125000,
            'vendor_or_worker' => 'Pak Ujang dkk',
            'payment_method' => 'transfer',
        ])->assertCreated()
            ->assertJsonPath('data.amount', 500000);

        // 5. Catat pemasukan penjualan hasil panen
        $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/transactions", [
            'plot_id' => $plotId,
            'transaction_type' => 'income',
            'category' => 'harvest_sales',
            'title' => 'Penjualan Panen Perdana Buah Naga',
            'transaction_date' => '2026-12-05',
            'amount' => 2800000,
            'vendor_or_worker' => 'Bandar Pasar Induk',
        ])->assertCreated();

        // 6. Verifikasi endpoint analisa pembiayaan & laba rugi
        $analytics = $this->withToken($token)
            ->getJson("/api/v1/farms/{$farmId}/finance/analytics")
            ->assertOk()
            ->json('data');

        $this->assertEquals(1400000, $analytics['summary']['total_expense']);
        $this->assertEquals(2800000, $analytics['summary']['total_income']);
        $this->assertEquals(1400000, $analytics['summary']['net_profit']);
        $this->assertEquals(100.0, $analytics['summary']['roi_percent']);
        $this->assertEquals(700000, $analytics['summary']['cost_per_hectare']);
        $this->assertSame('fertilizer', $analytics['by_category'][0]['category']);
        $this->assertNotEmpty($analytics['insights']);
        $this->assertEquals(280, $analytics['by_plot'][0]['cost_per_m2']);

        // 7. Hapus satu catatan transaksi & pastikan total berubah
        $this->withToken($token)
            ->deleteJson("/api/v1/farm-transactions/{$fertTxId}")
            ->assertOk();

        $this->withToken($token)
            ->getJson("/api/v1/farms/{$farmId}/finance/analytics")
            ->assertOk()
            ->assertJsonPath('data.summary.total_expense', 500000);
    }
}
