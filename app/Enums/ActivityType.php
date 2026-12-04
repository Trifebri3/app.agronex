<?php

namespace App\Enums;

enum ActivityType: string
{
    case LandPrep = 'land_prep';
    case Planting = 'planting';
    case Irrigation = 'irrigation';
    case Fertilization = 'fertilization';
    case Composting = 'composting';
    case Mulching = 'mulching';
    case Pruning = 'pruning';
    case PestControl = 'pest_control';
    case Harvest = 'harvest';
    case Maintenance = 'maintenance';
    case Other = 'other';
}
