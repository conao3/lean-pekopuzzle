export interface GridCell {
  r: number;
  c: number;
}

// Fill gaps between sampled pointer positions. The start cell was already visited.
export function* cellsAlongDrag(from: GridCell, to: GridCell): Generator<GridCell> {
  let { r, c } = from;
  const rows = Math.abs(to.r - r);
  const cols = Math.abs(to.c - c);
  const rowStep = Math.sign(to.r - r);
  const colStep = Math.sign(to.c - c);
  let error = cols - rows;

  while (r !== to.r || c !== to.c) {
    const e = 2 * error;
    if (e > -rows) {
      error -= rows;
      c += colStep;
    }
    if (e < cols) {
      error += cols;
      r += rowStep;
    }
    yield { r, c };
  }
}
