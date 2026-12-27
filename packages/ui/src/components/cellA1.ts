export function cellA1(col: number, row: number) {
  let n = col + 1;
  let name = "";

  while (n > 0) {
    const r = (n - 1) % 26;
    name = String.fromCharCode(65 + r) + name;
    n = Math.floor((n - 1) / 26);
  }

  return `${name}${row + 1}`;
}
