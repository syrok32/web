// flags.ts — feature flags. Toggle a feature back on by flipping it to `true`;
// the code stays in the tree, just hidden from the product UI until then.
export const FEATURES = {
  /** WB sales funnel screen + per-creator substitute-article editor. */
  wb: false,
  /** AI breakdown of a video (viral score, hook/CTA, ideas). */
  ai: false,
}
