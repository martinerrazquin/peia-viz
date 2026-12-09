import type { ReactNode } from 'react'

interface CheckboxProps {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
  disabled?: boolean
  /** Explicación breve cuando está deshabilitado. */
  disabledReason?: string
}

export function Checkbox({ id, checked, onChange, children, disabled, disabledReason }: CheckboxProps) {
  return (
    <span className="checkbox">
      <input
        id={id}
        type="checkbox"
        checked={checked && !disabled}
        disabled={disabled}
        aria-describedby={disabled && disabledReason ? `${id}-reason` : undefined}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      <label htmlFor={id}>{children}</label>
      {disabled && disabledReason && (
        <span id={`${id}-reason`} className="control-hint">
          {disabledReason}
        </span>
      )}
    </span>
  )
}
