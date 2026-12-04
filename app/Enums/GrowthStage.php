<?php

namespace App\Enums;

enum GrowthStage: string
{
    case Seedling = 'seedling';
    case EarlyVegetative = 'early_vegetative';
    case LateVegetative = 'late_vegetative';
    case Flowering = 'flowering';
    case Fruiting = 'fruiting';
    case Ripening = 'ripening';
    case Harvesting = 'harvesting';
    case Completed = 'completed';
    case Failed = 'failed';
}
