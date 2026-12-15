// Canonical undirected multigraph rooted at the entry. Individualize each
// unresolved color class, retaining the lexicographically least adjacency.
// Identical rows are interchangeable twins. This is for small lab graphs.
export function topologyKey({nodes,edges}) {
  const matrix = nodes.map(() => nodes.map(() => 0));
  for (const {a,b} of edges) { matrix[a][b]++; matrix[b][a]++; }
  function label(cells) {
    for (;;) {
      const refined = cells.flatMap(cell => {
        const groups = new Map();
        for (const i of cell) {
          const key = cells.map(c => c.reduce((n,j) => n + matrix[i][j], 0)).join(",");
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(i);
        }
        return [...groups.keys()].sort().map(k => groups.get(k));
      });
      if (cells.length === refined.length) break;
      cells = refined;
    }
    const at = cells.findIndex(c => c.length > 1);
    if (at < 0) {
      const order = cells.flat();
      return order.map(i => order.map(j => matrix[i][j]).join(",")).join("/");
    }
    const tried = new Set(), results = [];
    for (const i of cells[at]) {
      const row = matrix[i].join(",");
      if (tried.has(row)) continue;
      tried.add(row);
      results.push(label([...cells.slice(0,at), [i], cells[at].filter(j => i !== j), ...cells.slice(at+1)]));
    }
    return results.sort()[0];
  }
  return label([[0], nodes.slice(1).map((_,i) => i+1)]);
}

// Same connectivity can host quite different flight volumes. Compare flight
// stations separately. The coarse key flags nearby layouts for review only.
export function layoutKey(skeleton, tolerance = 0) {
  const line = points => points.map(p => p.map(v =>
    tolerance ? Math.round(v/tolerance) : v).join(",")).join("/");
  return skeleton.edges.map(edge => {
    const points = tolerance ? [0,.25,.5,.75,1].map(t => edge.points[Math.round(t*(edge.points.length-1))]) : edge.points;
    return [line(points),line([...points].reverse())].sort()[0];
  }).sort().join("|");
}
