/** The outlines of the three units in the coordinates of the panel, in the order of `units`. */
export const frames: [number, number][][] = [
  [
    [694, 318],
    [878, 318],
    [878, 572],
    [530, 572],
    [530, 431],
  ],
  [
    [315, 44],
    [605, 44],
    [605, 306],
    [517, 379],
    [403, 379],
    [315, 306],
  ],
  [
    [42, 318],
    [226, 318],
    [390, 431],
    [390, 572],
    [42, 572],
  ],
]
/** Where the Angel enters each unit: from outside, and then through the link with the last one taken. */
const entries = [
  [878, 540],
  [560, 350],
  [390, 440],
]
const WIDE = 14.5
const HIGH = 11.6

export type Piece = { fill: string; edge: string }

function random(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

function inside(shape: [number, number][], x: number, y: number) {
  let within = false
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, ay] = shape[i]
    const [bx, by] = shape[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within
  }
  return within
}

/**
 * Cuts a unit into interlocking pieces and puts them in the order in which they fall. The order grows
 * from the point of entry in branches, so the edge is ragged and leaves islands behind.
 */
function cut(shape: [number, number][], [ex, ey]: number[], seed: number): Piece[] {
  const next = random(seed)
  const left = Math.min(...shape.map(([x]) => x))
  const top = Math.min(...shape.map(([, y]) => y))
  const columns = Math.ceil((Math.max(...shape.map(([x]) => x)) - left) / WIDE)
  const rows = Math.ceil((Math.max(...shape.map(([, y]) => y)) - top) / HIGH)
  const owner = new Map<number, number>()
  const key = (column: number, row: number) => row * 1000 + column
  const open = new Set<number>()
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const x = left + column * WIDE
      const y = top + row * HIGH
      const corners = [0.05, 0.95].flatMap((h) => [0.05, 0.95].map((v) => [x + h * WIDE, y + v * HIGH]))
      if (corners.some(([cx, cy]) => inside(shape, cx, cy))) open.add(key(column, row))
    }
  const around = (cell: number) => [cell - 1, cell + 1, cell - 1000, cell + 1000]
  const groups: number[][] = []
  for (const start of [...open].map((cell) => ({ cell, turn: next() })).sort((a, b) => a.turn - b.turn)) {
    if (!open.has(start.cell)) continue
    const group = [start.cell]
    open.delete(start.cell)
    const size = 2 + Math.floor(next() * 8)
    while (group.length < size) {
      const from = group[Math.floor(next() * group.length)]
      // The pieces lie flat: they grow sideways more often than up or down.
      const options = around(from).slice(...(next() < 0.7 ? [0, 2] : [2, 4]))
      const free = [...options, ...group.flatMap(around)].find((cell) => open.has(cell))
      if (free === undefined) break
      open.delete(free)
      group.push(free)
    }
    for (const cell of group) owner.set(cell, groups.length)
    groups.push(group)
  }

  const at = (cell: number) => [left + (cell % 1000) * WIDE, top + Math.floor(cell / 1000) * HIGH]
  const far = groups.map((group) => {
    const [x, y] = at(group[0])
    return Math.hypot(x - ex, y - ey)
  })
  const order: number[] = []
  const frontier = new Set([far.indexOf(Math.min(...far))])
  const done = new Set<number>()
  while (frontier.size) {
    const list = [...frontier]
    const picks = [0, 1, 2].map(() => list[Math.floor(next() * list.length)])
    const chosen = picks.reduce((a, b) => (far[a] <= far[b] ? a : b))
    frontier.delete(chosen)
    done.add(chosen)
    order.push(chosen)
    for (const cell of groups[chosen].flatMap(around)) {
      const other = owner.get(cell)
      if (other !== undefined && !done.has(other)) frontier.add(other)
    }
  }
  return order.map((index) => {
    let fill = ''
    let edge = ''
    for (const cell of groups[index]) {
      const [x, y] = at(cell)
      fill += `M${x - 0.2} ${y - 0.2}h${WIDE + 0.4}v${HIGH + 0.4}h${-WIDE - 0.4}z`
      const sides = [
        `M${x} ${y}v${HIGH}`,
        `M${x + WIDE} ${y}v${HIGH}`,
        `M${x} ${y}h${WIDE}`,
        `M${x} ${y + HIGH}h${WIDE}`,
      ]
      around(cell).forEach((other, side) => {
        if (owner.get(other) !== index) edge += sides[side]
      })
    }
    return { fill, edge }
  })
}

export const pieces = frames.map((shape, index) => cut(shape, entries[index], 1995 + index))
