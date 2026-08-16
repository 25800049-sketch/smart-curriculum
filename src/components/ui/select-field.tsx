'use client';

import * as React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * A `value` / `onValueChange` / `options` adapter over shadcn's Select.
 *
 * shadcn's own Select is a compound component (`Select` → `SelectTrigger` →
 * `SelectContent` → `SelectItem`) built for maximum layout flexibility.
 * Every form dropdown in this app needs exactly one shape — a labelled list of
 * options bound to a string — so this wraps the compound API once, in the same
 * spirit as shadcn's own docs, which recommend building small composed
 * components for a project's repeated patterns rather than hand-assembling the
 * primitives at every call site.
 *
 * This is *not* a replacement for the compound API — screens that need option
 * groups, icons, or custom triggers should reach for `@/components/ui/select`
 * directly.
 */
export interface SelectFieldOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

/**
 * base-ui's Select treats any value that serializes to `''` as "nothing
 * selected" — it falls through to the placeholder rather than rendering as a
 * chosen item. Several call sites here have a real, meaningful blank option
 * ("No subject", "All roles"), so it is mapped to this sentinel internally and
 * translated back to `''` at the boundary — callers never see it.
 */
const BLANK = '__blank__';

export function SelectField({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  className,
  'aria-label': ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectFieldOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}) {
  // Look up the label ourselves rather than let base-ui resolve it: its
  // built-in resolution reads from the SelectItems it has registered, which
  // only happens once SelectContent has mounted — so on first paint, before
  // the dropdown has ever been opened, the trigger would show the raw value
  // string instead of the label. An explicit render function sidesteps that.
  const labelByValue = new Map(options.map((o) => [o.value === '' ? BLANK : o.value, o.label]));

  return (
    <Select
      value={value === '' ? BLANK : value}
      onValueChange={(v) => onValueChange(v === BLANK ? '' : (v ?? ''))}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn('w-full font-sans', className)}
      >
        <SelectValue placeholder={placeholder}>
          {(v: string) => labelByValue.get(v) ?? placeholder ?? v}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value === '' ? BLANK : opt.value}
            disabled={opt.disabled}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
