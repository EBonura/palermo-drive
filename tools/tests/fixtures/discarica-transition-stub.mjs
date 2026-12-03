export const pendingTransitions = [];

export function transition(work) {
  return new Promise((resolve, reject) => pendingTransitions.push({ work, resolve, reject }));
}
