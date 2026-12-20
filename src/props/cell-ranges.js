// A finished tile appends its cells in one synchronous step, even when
// preparation jobs interleave. Keep that span until the tile leaves.
// 'extra' holds ordered indices for unseen cells and fades between frames.
export function dropCells(job, jobs, cells, extra) {
  const start = job.cellStart, count = job.cellCount;
  if (!count) return;
  const end = start + count;
  if (end === cells.length) cells.length = start;
  else cells.splice(start, count);
  for (const other of jobs.values()) {
    if (other.cellCount && other.cellStart >= end) other.cellStart -= count;
  }
  let w = 0;
  for (let i = 0; i < extra.length; i++) {
    const index = extra[i];
    if (index < start) extra[w++] = index;
    else if (index >= end) extra[w++] = index - count;
  }
  extra.length = w;
  job.cellCount = 0;
}
