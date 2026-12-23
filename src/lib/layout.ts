// Side-by-side layout for events that overlap in time on one day.
//
// 1. Sort by start (longer first on ties).
// 2. Walk the day, collecting "clusters": runs of events that overlap,
//    directly or through a chain of other events.
// 3. Inside a cluster, put each event in the first column whose last event
//    has already ended.
// 4. Every event in the cluster gets width 1 / (columns in that cluster).

export interface Span {
  id: string;
  start: number;
  end: number;
}

export interface Placed {
  id: string;
  column: number;
  columns: number;
}

export function layoutDay(spans: Span[]): Map<string, Placed> {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));
  const result = new Map<string, Placed>();

  let cluster: { id: string; column: number }[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -1;

  const closeCluster = () => {
    for (const item of cluster) result.set(item.id, { id: item.id, column: item.column, columns: columnEnds.length });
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
    cluster.push({ id: s.id, column });
    clusterEnd = Math.max(clusterEnd, s.end);
  }
  closeCluster();
  return result;
}
