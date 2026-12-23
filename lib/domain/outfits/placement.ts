/** Up to this many pieces lie two to a row, and larger. */
const FEW_PIECES = 4;

/** How wide one piece is on the canvas, from 0 to 1. */
export const pieceWidth = (count: number) => (count <= FEW_PIECES ? 0.44 : 0.31);

/** Where a piece starts on the look canvas before anybody moves it. Positions run from 0 to 1. */
export function startingPlacement(index: number, count: number): { x: number; y: number } {
  const columns = Math.min(count, count <= FEW_PIECES ? 2 : 3);
  const rows = Math.ceil(count / columns);
  const row = Math.floor(index / columns);
  const inThisRow = row === rows - 1 ? count - row * columns : columns;
  return { x: ((index % columns) + 0.5) / inThisRow, y: (row + 0.5) / rows };
}
