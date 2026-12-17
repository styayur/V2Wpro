// Quality-diversity archive over world descriptors. The archive answers a
// narrow question: which seeds cover which region of the descriptor space, and
// which seed is the most interesting representative of each cell.
//
// The selection score is a proxy for exploration value (how many distinct
// flights a world offers and how much of it is optional). It is deliberately
// not a quality judgement about how a world feels to fly; a human still has to
// fly the archive's representatives.
const DEFAULTS = Object.freeze({
  dimensions: [
    { key: "cycles", range: [0, 3], bins: 4 },
    { key: "branchDensityPerKm", range: [0, 1.5], bins: 4 },
    { key: "heightRangeM", range: [0, 400], bins: 4 },
    { key: "runs", range: [1, 9], bins: 4 },
  ],
});

const readValue = (descriptor, key) => {
  if (key === "runs") return descriptor.runs?.count ?? 0;
  return descriptor[key] ?? 0;
};

/** Proxy for exploration value: distinct flights, optional branches, cycles. */
export function explorationProxy(descriptor) {
  return (descriptor.runs?.count ?? 0)
    + 2 * (descriptor.cycles ?? 0)
    + (descriptor.branchNodes ?? 0)
    + 0.5 * (descriptor.pocketNodes ?? 0);
}

export class DescriptorArchive {
  constructor(options = {}) {
    this.dimensions = options.dimensions ?? DEFAULTS.dimensions;
    this.cells = new Map();
  }

  cellOf(descriptor) {
    return this.dimensions.map(({ key, range, bins }) => {
      const [lo, hi] = range;
      const value = readValue(descriptor, key);
      const index = Math.max(0, Math.min(bins - 1, Math.floor(((value - lo) / (hi - lo)) * bins)));
      return index;
    });
  }

  key(cell) { return cell.join("/"); }

  /** Insert a world if its cell is empty or its proxy score is higher. */
  add(entry) {
    if (entry.passes === false || entry.measured?.ok === false || entry.measured?.hostProblems?.length) {
      return { inserted: false, id: null, replaced: null };
    }
    const { descriptor } = entry;
    const cell = this.cellOf(descriptor);
    const id = this.key(cell);
    const score = entry.score ?? explorationProxy(descriptor);
    const current = this.cells.get(id);
    if (current && current.score >= score) return { inserted: false, id, replaced: null };
    this.cells.set(id, { id, cell, score, ...entry });
    return { inserted: true, id, replaced: current?.seed ?? null };
  }

  get coverage() {
    const total = this.dimensions.reduce((product, dimension) => product * dimension.bins, 1);
    return { filled: this.cells.size, total, fraction: this.cells.size / total };
  }

  entries() { return [...this.cells.values()].sort((a, b) => b.score - a.score); }

  toJSON() {
    return {
      dimensions: this.dimensions,
      coverage: this.coverage,
      entries: this.entries().map((entry) => ({
        id: entry.id,
        cell: entry.cell,
        score: entry.score,
        seed: entry.seed,
        method: entry.method ?? null,
        theme: entry.theme ?? null,
        measured: entry.measured ?? null,
        descriptor: entry.descriptor,
      })),
    };
  }
}
