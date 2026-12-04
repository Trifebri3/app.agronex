<?php

namespace App\Enums;

enum FarmingMode: string
{
    case Precision = 'precision';
    case Regen = 'regen';
    case Hybrid = 'hybrid';
}
