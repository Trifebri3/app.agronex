<?php

namespace App\Http\Requests\Auth;

use App\Enums\OrganizationType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email:rfc', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)],
            'phone' => ['nullable', 'string', 'max:32'],
            'preferred_language' => ['nullable', 'string', Rule::in(['id', 'en'])],
            'organization_name' => ['nullable', 'string', 'max:150'],
            'organization_type' => ['nullable', Rule::enum(OrganizationType::class)],
            'device_name' => ['nullable', 'string', 'max:100'],
        ];
    }
}
