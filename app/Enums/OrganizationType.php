<?php

namespace App\Enums;

enum OrganizationType: string
{
    case Individual = 'individual';
    case Cooperative = 'cooperative';
    case Agribusiness = 'agribusiness';
    case Research = 'research';
    case Ngo = 'ngo';
}
