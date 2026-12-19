// The resting atlas and the first frame of the live model share a view.
export function itemPose(id) {
  // Show the cross sections and keep bottles upright at small HUD sizes.
  const yaw=({abburru:-1.06,iris:-.05,pietro:-.21,cannualu:-.18,triplo:-.2})[id] ?? -.45;
  const pitch=({pizzetta:.85,sfinciuni:.68,pasta:.68,cafe:.57,abburru:.29,
    panelle:.24,mieusa:.24,triplo:.23,brioscia:.25,forst:.19,ceres:.19,
    azzusa:.19,vinu:.23,zibibbu:.2,autista:.22,killer:.36,pietro:.17})[id] ?? .42;
  return {yaw,pitch};
}

// Only one selected item is live, shared across the bag, shops and combat.
// Without the loader (or with reduced motion), keep the baked mesh render.
export function previewItem(row, item) {
  if (!item) return window.pdLoading?.previewItem?.();
  window.pdLoading?.previewItem?.(row.querySelector('.spisa-art'),item.model,itemPose(item.id));
}
