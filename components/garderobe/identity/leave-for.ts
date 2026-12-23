/** Leaves Garderobe for another site. It is its own module so that a test can replace it. */
export function leaveFor(url: string) {
  window.location.assign(url);
}
