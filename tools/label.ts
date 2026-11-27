const placeholder = /\{([A-Za-z_][A-Za-z0-9_]*)(?::(\d+))?\}/g

export function templateNames(template: string): string[] {
  return Array.from(template.matchAll(placeholder), (it) => it[1]!)
}

export function fillLabel(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(placeholder, (_, name: string, length: string | undefined) => {
    const value = values[name]
    if (value === undefined) throw new Error(`Label template needs "${name}", which has no value`)
    return length === undefined ? value : value.slice(0, Number(length))
  })
}
