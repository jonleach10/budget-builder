export const TRIPS_PATH = "/trips";

export function tripHref(id: string): string {
  return `${TRIPS_PATH}/${id}`;
}
