'use client';

import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface Option {
    value: string;
    label: string;
}

interface CustomSelectProps {
    value: string;
    onChange: (value: string) => void;
    options: Option[];
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    id?: string;
    'aria-label'?: string;
}

// Native <select>: keyboard, screen readers and the phone's own picker work without extra code.
export function CustomSelect({ value, onChange, options, placeholder, disabled = false, className, id, 'aria-label': ariaLabel }: CustomSelectProps) {
    const hasValue = options.some(opt => opt.value === value);

    return (
        <div className={cn("relative w-full", className)}>
            <select
                id={id}
                aria-label={ariaLabel}
                value={hasValue ? value : ''}
                onChange={e => onChange(e.target.value)}
                disabled={disabled}
                className={cn(
                    "h-9 w-full appearance-none truncate rounded-lg border border-input bg-background pl-3 pr-8 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                    !hasValue && "text-muted-foreground"
                )}
            >
                {!hasValue && <option value="" disabled>{placeholder || '選擇...'}</option>}
                {options.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>
    );
}
