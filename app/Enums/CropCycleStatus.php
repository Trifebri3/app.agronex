<?php

namespace App\Enums;

enum CropCycleStatus: string
{
    case Planned = 'planned';
    case Active = 'active';
    case Harvested = 'harvested';
    case Terminated = 'terminated';
}
