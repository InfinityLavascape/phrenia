export interface CommitNode { id: string; parents: string[]; createdAt?: number }
export type CommitGraph = Record<string, CommitNode>;

/** The commit itself and everything it came from. */
export function ancestors(graph: CommitGraph, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const p of graph[cur]?.parents ?? []) stack.push(p);
  }
  return seen;
}

export const isAncestor = (graph: CommitGraph, maybeAncestor: string, of: string): boolean => ancestors(graph, of).has(maybeAncestor);

export interface MergeBase {
  /** null when the two histories share nothing. Merge against an empty plan then. */
  base: string | null;
  /** True when two or more equally good bases exist. A person should look at the result. */
  ambiguous: boolean;
  /** True when the target is already part of the source, so the merge only moves forward. */
  fastForward: boolean;
}

/** The newest commit both sides share. Throws on an unknown commit id. */
export function mergeBase(graph: CommitGraph, target: string, source: string): MergeBase {
  for (const id of [target, source]) if (!graph[id]) throw new Error(`Unknown commit: ${id}`);
  const a = ancestors(graph, target), b = ancestors(graph, source);
  const common = [...a].filter((x) => b.has(x));
  if (common.length === 0) return { base: null, ambiguous: false, fastForward: false };
  // keep only the "best" ones: common commits that are not an ancestor of another common commit
  const best = common.filter((x) => !common.some((y) => y !== x && ancestors(graph, y).has(x)));
  best.sort((p, q) => (graph[q]!.createdAt ?? 0) - (graph[p]!.createdAt ?? 0) || p.localeCompare(q));
  return { base: best[0]!, ambiguous: best.length > 1, fastForward: a.size <= b.size && b.has(target) };
}
