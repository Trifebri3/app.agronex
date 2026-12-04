<?php

namespace App\Enums;

enum PlotStatus: string
{
    case Active = 'active';
    case Fallow = 'fallow';
    case Preparing = 'preparing';
    case Archived = 'archived';
}
