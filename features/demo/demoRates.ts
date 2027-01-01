const MS_PER_DAY = 86_400_000;

/** Made up: it drifts a few cents around $1.09 over a year, so the two currencies move. */
function rateOn(day: number): number {
  const turns = (day / MS_PER_DAY / 365) * 2 * Math.PI;
  return Number((1.09 + 0.02 * Math.sin(turns * 2) + 0.01 * Math.sin(turns * 5)).toFixed(4));
}

/** One rate for every day from one date to another, both included. */
export function ratesBetween(from: string, to: string): { date: string; rate: number }[] {
  const [first, last] = [from, to].map((date) => Date.parse(date));
  const days = Math.max(0, Math.round((last - first) / MS_PER_DAY) + 1);
  return Array.from({ length: days }, (_, index) => {
    const day = first + index * MS_PER_DAY;
    return { date: new Date(day).toISOString().slice(0, 10), rate: rateOn(day) };
  });
}

/** Answers the import's request for rates by itself, so the demo never calls the rates service. */
export const demoRates: typeof fetch = async (input) => {
  const query = new URL(String(input)).searchParams;
  const rates = ratesBetween(query.get("from") ?? "", query.get("to") ?? "");
  return Response.json(
    rates.map((rate) => ({ ...rate, base: query.get("base"), quote: query.get("quotes") })),
  );
};
