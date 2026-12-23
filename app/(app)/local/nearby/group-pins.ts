export type Pin = { name: string; lat: number; lng: number; count: number };
export type PinGroup = { lead: Pin; members: Pin[]; count: number };

type Point = { x: number; y: number };

/** Roughly the size of a pill, so that two of them never cover each other. */
function halfWidth(label: string) {
  return label.length * 3.6 + 22;
}
const HEIGHT = 48;

/**
 * Suburbs near the city sit closer together than their labels are wide. Any that
 * would overlap at this zoom join the busiest one, which keeps every pill
 * readable and pressable. Zooming in separates them again.
 */
export function groupPins(pins: Pin[], project: (pin: Pin) => Point, selected: string | null): PinGroup[] {
  const ordered = [...pins].sort((left, right) => {
    if (left.name === selected) return -1;
    if (right.name === selected) return 1;
    return right.count - left.count || left.name.localeCompare(right.name);
  });
  const placed: { group: PinGroup; point: Point }[] = [];

  for (const pin of ordered) {
    const point = project(pin);
    const near = placed.find(({ group, point: other }) => {
      // The lead's label grows by "+ 3" when others join it.
      const reach = halfWidth(`${group.lead.name} +9 99`) + halfWidth(`${pin.name} 99`);
      return Math.abs(other.x - point.x) < reach && Math.abs(other.y - point.y) < HEIGHT;
    });
    // The chosen suburb stands alone, because its own count is what was asked for.
    if (near && near.group.lead.name !== selected) {
      near.group.members.push(pin);
      near.group.count += pin.count;
    } else if (!near) {
      placed.push({ group: { lead: pin, members: [pin], count: pin.count }, point });
    }
  }
  return placed.map(({ group }) => group);
}
