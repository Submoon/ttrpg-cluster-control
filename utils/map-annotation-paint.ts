export const annotationOutlinePixels = 4
export const annotationStrokePixels = 2
export const annotationFillOpacity = 0.08
export const annotationLabelFontPixels = 14
export const annotationLabelFontFamily = '"Trebuchet MS", "Segoe UI", sans-serif'
export const annotationLabelFontWeight = 600
export const annotationLabelBaselinePixels = -6

export function annotationLabelFill(color: string, mapText: string, standalone: boolean): string {
  return standalone ? `color-mix(in srgb, ${color} 80%, ${mapText})` : mapText
}
