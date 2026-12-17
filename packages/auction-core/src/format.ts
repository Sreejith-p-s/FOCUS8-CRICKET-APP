const pointsFormat = new Intl.NumberFormat("en-IN");

export function formatPoints(value: number): string {
  return pointsFormat.format(value);
}
