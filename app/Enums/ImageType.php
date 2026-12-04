<?php

namespace App\Enums;

enum ImageType: string
{
    case Canopy = 'canopy';
    case Leaf = 'leaf';
    case Stem = 'stem';
    case Fruit = 'fruit';
    case Root = 'root';
    case Soil = 'soil';
    case Pest = 'pest';
    case General = 'general';
}
