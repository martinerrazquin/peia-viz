export interface SelectOption {
  value: string
  label: string
  /** Grupo (p. ej. «Estimadores de μ»); los grupos se muestran sólo si hay más de uno. */
  group?: string
}

interface SelectProps {
  id: string
  label: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
}

/**
 * Selector nativo construido desde un catálogo. Con una sola opción muestra el
 * nombre como texto (sin un selector redundante).
 */
export function Select({ id, label, value, options, onChange }: SelectProps) {
  const only = options.length === 1 ? options[0] : undefined
  if (only) {
    return (
      <span className="select select-static">
        <span className="select-label">{label}</span> <strong>{only.label}</strong>
      </span>
    )
  }
  const groups = [...new Set(options.map((o) => o.group ?? ''))]
  const grouped = groups.length > 1
  return (
    <span className="select">
      <label htmlFor={id} className="select-label">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {grouped
          ? groups.map((g) => (
              <optgroup key={g} label={g}>
                {options
                  .filter((o) => (o.group ?? '') === g)
                  .map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            ))
          : options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
      </select>
    </span>
  )
}
