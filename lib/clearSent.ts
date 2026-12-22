/**
 * Empties a field once what it held is saved. Text typed since then stays. Pass
 * it to the field's state setter: `setName(clearSent(name))`.
 */
export function clearSent(sent: string): (current: string) => string {
  return (current) => (current === sent ? "" : current);
}
