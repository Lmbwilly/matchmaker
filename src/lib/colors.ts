const PLAYER_COLORS = [
  '#2f5be3',
  '#c2410c',
  '#0f766e',
  '#8b3fc7',
  '#9a6b00',
  '#0e7490',
  '#be185d',
  '#6b5b4b',
  '#4338ca',
  '#4d7c0f',
  '#b91c1c',
  '#334155',
] as const

export function playerColor(name: string): string {
  const normalized = name.trim().toLowerCase()
  let hash = 0
  for (let index = 0; index < normalized.length; index++) {
    hash = (hash * 31 + normalized.charCodeAt(index)) | 0
  }
  return PLAYER_COLORS[Math.abs(hash) % PLAYER_COLORS.length]!
}

export function playerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase()
  return `${parts[0]!.slice(0, 1)}${parts[parts.length - 1]!.slice(0, 1)}`.toUpperCase()
}
