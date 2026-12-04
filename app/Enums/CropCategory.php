<?php

namespace App\Enums;

enum CropCategory: string
{
    case Vegetable = 'vegetable';
    case Fruit = 'fruit';
    case Grain = 'grain';
    case Herb = 'herb';
    case Legume = 'legume';
    case Tuber = 'tuber';
    case Spice = 'spice';
    case Other = 'other';
}
