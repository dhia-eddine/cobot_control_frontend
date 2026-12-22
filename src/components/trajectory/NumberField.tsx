"use client";
import React, { useEffect, useState } from "react";

interface NumberFieldProps {
  label?: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  hint?: string;
  invalid?: boolean;
  compact?: boolean;
  ariaLabel?: string;
}

/**
 * Number input that lets the user type freely ("-", "1.", empty) and only commits
 * a parsed value, so editing never jumps or resets mid-typing.
 */
export default function NumberField({
  label,
  value,
  onChange,
  unit,
  step = 1,
  min,
  max,
  hint,
  invalid,
  compact,
  ariaLabel,
}: NumberFieldProps) {
  const [text, setText] = useState(format(value));

  useEffect(() => {
    // Follow external changes unless the text already represents this value
    if (parseFloat(text) !== value) setText(format(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (t: string) => {
    const v = parseFloat(t);
    if (Number.isFinite(v)) {
      const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
      onChange(clamped);
    }
  };

  return (
    <label className="block">
      {label && <span className="block text-xs font-medium text-muted-foreground mb-1.5">{label}</span>}
      <div
        className={`flex items-center rounded-md border shadow-sm transition-colors focus-within:ring-1 focus-within:ring-ring ${
          invalid ? "border-destructive bg-destructive/5" : "border-input bg-transparent"
        }`}
      >
        <input
          type="number"
          inputMode="decimal"
          aria-label={ariaLabel ?? label}
          className={`w-full min-w-0 bg-transparent outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${compact ? "px-1.5 py-1 text-sm" : "px-2.5 py-1.5"}`}
          value={text}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
            setText(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => setText(format(value))}
        />
        {unit && <span className="pr-2 text-xs text-muted-foreground/80 select-none">{unit}</span>}
      </div>
      {hint && <span className="block text-[11px] text-muted-foreground/80 mt-0.5">{hint}</span>}
    </label>
  );
}

function format(v: number) {
  return Number.isFinite(v) ? String(Math.round(v * 10) / 10) : "";
}
