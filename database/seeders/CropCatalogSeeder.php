<?php

namespace Database\Seeders;

use App\Enums\CropCategory;
use App\Models\Crop;
use App\Models\CropVariety;
use Illuminate\Database\Seeder;

class CropCatalogSeeder extends Seeder
{
    /**
     * Seed baseline agricultural crops and common varieties.
     */
    public function run(): void
    {
        $catalog = [
            [
                'name' => 'Chili Pepper',
                'scientific_name' => 'Capsicum annuum',
                'crop_category' => CropCategory::Vegetable,
                'description' => 'High-value horticultural crop sensitive to waterlogging and fungal pressure.',
                'varieties' => [
                    ['variety_name' => 'Cabai Merah Keriting (CMK)', 'growing_period_days' => 95, 'characteristics' => ['optimal_ph' => '6.0-6.8', 'heat' => 'medium-high']],
                    ['variety_name' => 'Cabai Rawit Merah (Ori 212)', 'growing_period_days' => 105, 'characteristics' => ['optimal_ph' => '6.0-7.0', 'heat' => 'high']],
                ],
            ],
            [
                'name' => 'Rice',
                'scientific_name' => 'Oryza sativa',
                'crop_category' => CropCategory::Grain,
                'description' => 'Staple cereal crop suitable for irrigated lowland and SRI regenerative systems.',
                'varieties' => [
                    ['variety_name' => 'Inpari 32', 'growing_period_days' => 120, 'characteristics' => ['system' => 'irrigated_lowland', 'disease_tolerance' => 'bacterial_leaf_blight']],
                    ['variety_name' => 'Ciherang', 'growing_period_days' => 116, 'characteristics' => ['system' => 'irrigated_lowland']],
                ],
            ],
            [
                'name' => 'Tomato',
                'scientific_name' => 'Solanum lycopersicum',
                'crop_category' => CropCategory::Vegetable,
                'description' => 'Warm-season fruiting vegetable responsive to balanced calcium and drip irrigation.',
                'varieties' => [
                    ['variety_name' => 'Servo F1', 'growing_period_days' => 75, 'characteristics' => ['adaptation' => 'low_to_midland']],
                    ['variety_name' => 'Gustavi F1', 'growing_period_days' => 85, 'characteristics' => ['adaptation' => 'mid_to_highland']],
                ],
            ],
            [
                'name' => 'Shallot',
                'scientific_name' => 'Allium cepa var. aggregatum',
                'crop_category' => CropCategory::Spice,
                'description' => 'Short-cycle bulb crop requiring well-drained soil and consistent early moisture.',
                'varieties' => [
                    ['variety_name' => 'Bima Brebes', 'growing_period_days' => 60, 'characteristics' => ['bulb_color' => 'deep_red']],
                    ['variety_name' => 'Bauji', 'growing_period_days' => 65, 'characteristics' => ['adaptation' => 'rainy_tolerant']],
                ],
            ],
            [
                'name' => 'Sweet Corn',
                'scientific_name' => 'Zea mays convar. saccharata',
                'crop_category' => CropCategory::Grain,
                'description' => 'Fast-growing cereal useful in intercropping and regenerative crop rotations.',
                'varieties' => [
                    ['variety_name' => 'Bonanza F1', 'growing_period_days' => 72, 'characteristics' => ['brix' => '13-15']],
                ],
            ],
            [
                'name' => 'Melon',
                'scientific_name' => 'Cucumis melo',
                'crop_category' => CropCategory::Fruit,
                'description' => 'Precision-friendly greenhouse and open-field fruit crop.',
                'varieties' => [
                    ['variety_name' => 'Golden Alisha', 'growing_period_days' => 68, 'characteristics' => ['brix' => '14-16']],
                    ['variety_name' => 'Inthanon RZ', 'growing_period_days' => 72, 'characteristics' => ['cultivation' => 'greenhouse']],
                ],
            ],
            [
                'name' => 'Arabica Coffee',
                'scientific_name' => 'Coffea arabica',
                'crop_category' => CropCategory::Other,
                'description' => 'Highland perennial crop well suited for agroforestry and regenerative shade systems.',
                'varieties' => [
                    ['variety_name' => 'Sigarar Utang', 'growing_period_days' => 365, 'characteristics' => ['elevation_m' => '1000-1600']],
                    ['variety_name' => 'Lini S-795', 'growing_period_days' => 365, 'characteristics' => ['elevation_m' => '1000-1500']],
                ],
            ],
        ];

        foreach ($catalog as $entry) {
            $crop = Crop::query()->firstOrCreate(
                ['name' => $entry['name']],
                [
                    'scientific_name' => $entry['scientific_name'],
                    'crop_category' => $entry['crop_category'],
                    'description' => $entry['description'],
                ],
            );

            foreach ($entry['varieties'] as $varietyData) {
                CropVariety::query()->firstOrCreate(
                    [
                        'crop_id' => $crop->id,
                        'variety_name' => $varietyData['variety_name'],
                    ],
                    [
                        'growing_period_days' => $varietyData['growing_period_days'],
                        'characteristics' => $varietyData['characteristics'],
                    ],
                );
            }
        }
    }
}
