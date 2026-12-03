// Which points of a chart get an x-axis label. A label such as "Mar '25" is about 40pt wide, but
// the chart gives each label only the space between two points, so with many points every label
// was cut to "Ma…". Counting back from the newest point, a label is shown on every `step`-th
// point, where `step` is the smallest number of points that leaves room for one label.
export function labelStep(pointSpacing: number, labelWidth: number): number {
  if (pointSpacing <= 0) {
    return 1;
  }
  return Math.max(1, Math.ceil(labelWidth / pointSpacing));
}

export function showsLabel(
  index: number,
  count: number,
  step: number,
): boolean {
  return (count - 1 - index) % step === 0;
}
