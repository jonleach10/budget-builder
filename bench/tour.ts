/**
 * One walk through the sidebar that clicks from every route to every other
 * route exactly once: an Eulerian circuit of the complete directed graph, found
 * with Hierholzer's method. It starts and ends at the first route, so each
 * click starts from a screen a real click led to.
 */
export function navigationTour<T>(stops: readonly T[]): [T, T][] {
  if (stops.length < 2) return [];

  // Each stop's unused exits, in reverse so pop() takes them in order.
  const exits = stops.map((_, from) =>
    stops.map((__, to) => to).filter((to) => to !== from).reverse(),
  );
  const stack = [0];
  const circuit: number[] = [];

  while (stack.length > 0) {
    const at = stack[stack.length - 1];
    const next = exits[at].pop();
    if (next === undefined) circuit.push(stack.pop() as number);
    else stack.push(next);
  }

  const order = circuit.reverse();
  return order.slice(1).map((to, index) => [stops[order[index]], stops[to]]);
}
