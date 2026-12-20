// A block is unregistered in reverse insertion order. Most releases
// can pop the tail. Moving objects and shared cells still need stable
// order because collision response walks each bucket back to front.
export function releaseCell(cells, k, c) {
  const a = cells.get(k);
  if (!a) return false;
  const last = a.length - 1;
  if (a[last] !== c) {
    const i = a.indexOf(c);
    if (i < 0) return false;
    for (let j = i; j < last; j++) a[j] = a[j + 1];
  }
  a.pop();
  if (!last) cells.delete(k);
  return true;
}
