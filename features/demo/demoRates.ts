const MS_PER_DAY = 86_400_000;

/** Made up: it drifts a few cents around $1.09 over a year, so the two currencies move. */
function rateOn(day: number): number {
  const turns = (day / MS_PER_DAY / 365) * 2 * Math.PI;
  return Number((1.09 + 0.02 * Math.sin(turns * 2) + 0.01 * Math.sin(turns * 5)).toFixed(4));
}

/**
 * Answers the import's request for rates by itself, one for every day it asks for, so
 * the demo never calls the rates service.
 */
export const demoRates: typeof fetch = async (input) => {
  const query = new URL(String(input)).searchParams;
  const [from, to] = ["from", "to"].map((name) => Date.parse(query.get(name) ?? ""));
  const days = Math.max(0, Math.round((to - from) / MS_PER_DAY) + 1);
  const rates = Array.from({ length: days }, (_, index) => {
    const day = from + index * MS_PER_DAY;
    return {
      date: new Date(day).toISOString().slice(0, 10),
      base: query.get("base"),
      quote: query.get("quotes"),
      rate: rateOn(day),
    };
  });
  return Response.json(rates);
};
