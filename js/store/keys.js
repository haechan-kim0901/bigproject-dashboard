const KEY_COLUMN = { weeks: 'no', stages: 'key' }

export const keyOf = (table) => KEY_COLUMN[table] ?? 'id'
