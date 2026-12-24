// Side-by-side layout for events that overlap in time on one day.
//
// 1. Sort by start (longer first on ties).
// 2. Walk the day, collecting "clusters": runs of events that overlap,
//    directly or through a chain of other events.
// 3. Inside a cluster, put each event in the first column whose last event
//    has already ended.
// 4. Every event in the cluster gets width 1 / (columns in that cluster),
//    then widens to the right across columns that are free for its whole time.

/** Shorter events are drawn this long (in minutes), so the title can be read
 *  and tapped. Their real times stay as they are. */
const SHORTEST = 30;

export function drawnSpan(start: number, end: number): { start: number; end: number } {
  const top = Math.min(start, 1440 - SHORTEST);
  return { start: top, end: Math.max(end, top + SHORTEST) };
}

export interface Span {
  id: string;
  start: number;
  end: number;
}

export interface Placed {
  id: string;
  column: number;
  columns: number;
  /** How many columns wide the event is drawn (1 or more). */
  span: number;
}

export function layoutDay(spans: Span[]): Map<string, Placed> {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));
  const result = new Map<string, Placed>();

  let cluster: { id: string; column: number; start: number; end: number }[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -1;

  const closeCluster = () => {
    const columns = columnEnds.length;
    for (const item of cluster) {
      let span = 1;
      while (
        item.column + span < columns &&
        !cluster.some((o) => o.column === item.column + span && o.start < item.end && o.end > item.start)
      )
        span++;
      result.set(item.id, { id: item.id, column: item.column, columns, span });
    }
    cluster = [];
    columnEnds = [];
  };

  for (const s of sorted) {
    if (s.start >= clusterEnd) closeCluster();
    let column = columnEnds.findIndex((end) => end <= s.start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(s.end);
    } else {
      columnEnds[column] = s.end;
    }
    cluster.push({ id: s.id, column, start: s.start, end: s.end });
    clusterEnd = Math.max(clusterEnd, s.end);
  }
  closeCluster();
  return result;
}
