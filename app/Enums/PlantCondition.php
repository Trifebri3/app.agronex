<?php

namespace App\Enums;

enum PlantCondition: string
{
    case Excellent = 'excellent';
    case Healthy = 'healthy';
    case MildStress = 'mild_stress';
    case ModerateStress = 'moderate_stress';
    case Critical = 'critical';
}
