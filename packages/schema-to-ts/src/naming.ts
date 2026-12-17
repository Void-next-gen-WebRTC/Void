/** Turns a definition key or title into a valid TypeScript identifier. */
export function toIdentifier(name: string): string {
    const cleaned = name.replace(/[^A-Za-z0-9_$]/g, '_');
    return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned || '_';
}

/** `track-map` / `track_map` / `trackMap` -> `TrackMap`. */
export function pascalCase(name: string): string {
    return toIdentifier(name.replace(/(?:^|[^A-Za-z0-9]+)([A-Za-z0-9])/g, (_, c: string) => c.toUpperCase()));
}

/** Returns `name`, or `name2`, `name3`... — the first one not in `used`. */
export function uniqueName(name: string, used: ReadonlySet<string>): string {
    if (!used.has(name)) return name;
    let n = 2;
    while (used.has(`${name}${n}`)) n += 1;
    return `${name}${n}`;
}
