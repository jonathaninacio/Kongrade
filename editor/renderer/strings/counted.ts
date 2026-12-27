/** A number with the word it counts: "1 copy", "3 copies". Without `many`, the word takes an "s". */
export function counted(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
