/** The width from which the pane previews an item beside its list. */
export const WIDE_MIN = 131
/** The cells between the list and the preview. */
export const GRID_GAP = 2
/** The list's share of a wide pane; the preview takes the rest. */
const LIST_SHARE = 0.45

/** The two columns of a wide pane's `width`: the list, then the preview. */
export function gridColumns(width: number): [number, number] {
  const left = Math.floor((width - GRID_GAP) * LIST_SHARE)
  return [left, width - GRID_GAP - left]
}
