export const rand = (a, b) => a + Math.random() * (b - a);

// The snowfield spans the longer side, so turning a phone finds snow there.
export const fieldWidth = (view) => Math.max(view.width, view.height, view.longSide ?? 0);
