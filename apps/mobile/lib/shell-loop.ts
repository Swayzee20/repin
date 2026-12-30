const SHELL_LOG = "[repin-shell]";
const MOUNT_WINDOW_MS = 2_000;
const MOUNT_LOOP_AFTER = 8;

let mountCount = 0;
let windowStart = 0;
let loopLogged = false;

/** Count FontGate / root-layout mounts. A burst means the shell is remounting. */
export function noteRootLayoutMount(now = Date.now()) {
  if (now - windowStart > MOUNT_WINDOW_MS) {
    mountCount = 0;
    windowStart = now;
    loopLogged = false;
  }
  mountCount += 1;
  const loop = mountCount > MOUNT_LOOP_AFTER;
  if (loop && !loopLogged) {
    loopLogged = true;
    console.warn(`${SHELL_LOG} root layout remount loop`, { count: mountCount });
  }
  return { count: mountCount, loop };
}

export function resetRootLayoutMountsForTests() {
  mountCount = 0;
  windowStart = 0;
  loopLogged = false;
}
