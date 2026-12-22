// The stored poster, with the loading house over it, stays until the view is ready, at most
// UNVEIL_CAP ms after the first frame: in Foto until the look is in and the loop has settled after
// it; the baked look is settled from the start. A look that fails says nothing, so the cap ends its wait.
export const UNVEIL_CAP = 5000;
export const unveilDue = ({ first, lookSettled }: { first: boolean; lookSettled: boolean }): boolean => first && lookSettled;
