export const LAUNCH_LOOP_WINDOW_MS = 4_000;
export const LAUNCH_LOOP_ROUTE_LIMIT = 6;
export const LAUNCH_LOOP_MOUNT_LIMIT = 6;
export const LAUNCH_LOOP_PULSE_LIMIT = 8;
export const LAUNCH_TRACE_REPORT_MS = 8_000;

export type LaunchApiSample = {
  path: string;
  status: number;
};

export type LaunchTraceSnapshot = {
  held: boolean;
  holdReason: string | null;
  routes: string[];
  authEvents: string[];
  mounts: Record<string, number>;
  pulses: Record<string, number>;
  layoutMode: string | null;
  layoutHistory: string[];
  width: number | null;
  lastApi: LaunchApiSample[];
  strip: string | null;
  chrome: string | null;
  insets: string | null;
  group: string | null;
};

type Timed = { t: number; key: string };

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

export function sanitizeApiPath(raw: string): string {
  try {
    const url = raw.startsWith("http") ? new URL(raw) : new URL(raw, "https://local.invalid");
    return url.pathname.replace(UUID, ":id");
  } catch {
    return raw.split("?")[0]?.replace(UUID, ":id") ?? raw;
  }
}

export function sanitizeRoute(raw: string): string {
  return ((raw.split("?")[0] ?? raw).replace(UUID, ":id") || "/");
}

export function createLaunchTrace(now: () => number = () => Date.now()) {
  let held = false;
  let holdReason: string | null = null;
  const routes: string[] = [];
  const authEvents: string[] = [];
  const mounts: Record<string, number> = {};
  const pulses: Record<string, number> = {};
  const lastApi: LaunchApiSample[] = [];
  const routeTimes: Timed[] = [];
  const mountTimes: Timed[] = [];
  const pulseTimes: Timed[] = [];
  let layoutMode: string | null = null;
  const layoutHistory: string[] = [];
  let width: number | null = null;
  let strip: string | null = null;
  let chrome: string | null = null;
  let insets: string | null = null;
  let group: string | null = null;
  const listeners = new Set<() => void>();

  function emit() {
    for (const listener of [...listeners]) listener();
  }

  function prune(list: Timed[], t: number) {
    const cutoff = t - LAUNCH_LOOP_WINDOW_MS;
    while (list.length && list[0]!.t < cutoff) list.shift();
  }

  function trip(reason: string) {
    if (held) return;
    held = true;
    holdReason = reason;
    emit();
  }

  function snapshot(): LaunchTraceSnapshot {
    return {
      held,
      holdReason,
      routes: [...routes],
      authEvents: [...authEvents],
      mounts: { ...mounts },
      pulses: { ...pulses },
      layoutMode,
      layoutHistory: [...layoutHistory],
      width,
      lastApi: lastApi.map((sample) => ({ ...sample })),
      strip,
      chrome,
      insets,
      group,
    };
  }

  return {
    snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    recordRoute(path: string) {
      const t = now();
      const next = sanitizeRoute(path || "/");
      if (routes[routes.length - 1] !== next) {
        routes.push(next);
        if (routes.length > 24) routes.shift();
      }
      routeTimes.push({ t, key: next });
      prune(routeTimes, t);
      if (routeTimes.length >= LAUNCH_LOOP_ROUTE_LIMIT) trip("route-loop");
      emit();
    },
    recordAuthEvent(event: string, hasSession: boolean) {
      const label = `${event}:${hasSession ? "session" : "none"}`;
      authEvents.push(label);
      if (authEvents.length > 24) authEvents.shift();
      emit();
    },
    recordMount(name: string, watchLoop = true) {
      const t = now();
      mounts[name] = (mounts[name] ?? 0) + 1;
      if (watchLoop) {
        mountTimes.push({ t, key: name });
        prune(mountTimes, t);
        const recent = mountTimes.filter((item) => item.key === name).length;
        if (recent >= LAUNCH_LOOP_MOUNT_LIMIT) trip(`mount-loop:${name}`);
      }
      emit();
    },
    recordPulse(name: string) {
      const t = now();
      pulses[name] = (pulses[name] ?? 0) + 1;
      pulseTimes.push({ t, key: name });
      prune(pulseTimes, t);
      const recent = pulseTimes.filter((item) => item.key === name).length;
      if (recent >= LAUNCH_LOOP_PULSE_LIMIT) trip(`pulse-loop:${name}`);
      emit();
    },
    recordLayout(mode: string, nextWidth: number) {
      const rounded = Math.round(nextWidth);
      layoutMode = mode;
      width = rounded;
      const entry = `${mode}@${rounded}`;
      if (layoutHistory[layoutHistory.length - 1] !== entry) {
        layoutHistory.push(entry);
        if (layoutHistory.length > 12) layoutHistory.shift();
      }
      emit();
    },
    recordStrip(status: string, edge: string | null) {
      const next = `${status}:${edge ?? "none"}`;
      if (strip === next) return;
      strip = next;
      emit();
    },
    recordChrome(headerShown: boolean, control: string) {
      const next = `header=${headerShown ? "on" : "off"} control=${control}`;
      if (chrome === next) return;
      chrome = next;
      emit();
    },
    recordInsets(next: { bottom: number; left: number; regions: number; right: number; top: number }) {
      const label = `t${Math.round(next.top)} r${Math.round(next.right)} b${Math.round(next.bottom)} l${Math.round(next.left)} regions=${next.regions}`;
      if (insets === label) return;
      insets = label;
      emit();
    },
    recordGroup(selected: boolean) {
      const next = selected ? "set" : "cleared";
      if (group === next) return;
      group = next;
      emit();
    },
    recordApi(path: string, status: number) {
      lastApi.push({ path: sanitizeApiPath(path), status });
      if (lastApi.length > 12) lastApi.shift();
      emit();
    },
    resetHold() {
      held = false;
      holdReason = null;
      routeTimes.length = 0;
      mountTimes.length = 0;
      pulseTimes.length = 0;
      emit();
    },
    format(): string {
      const snap = snapshot();
      const mountText = Object.entries(snap.mounts)
        .map(([name, count]) => `${name}=${count}`)
        .join(" ");
      const pulseText = Object.entries(snap.pulses)
        .map(([name, count]) => `${name}=${count}`)
        .join(" ");
      const apiText = snap.lastApi.map((sample) => `${sample.status} ${sample.path}`).join(" | ");
      return [
        `held=${snap.held}${snap.holdReason ? ` ${snap.holdReason}` : ""}`,
        `layout=${snap.layoutMode ?? "?"} w=${snap.width ?? "?"}`,
        `layoutHistory=${snap.layoutHistory.join(" > ") || "none"}`,
        `strip=${snap.strip ?? "?"}`,
        `chrome=${snap.chrome ?? "?"}`,
        `insets=${snap.insets ?? "?"}`,
        `group=${snap.group ?? "?"}`,
        `routes=${snap.routes.join(" > ") || "/"}`,
        `auth=${snap.authEvents.join(", ") || "none"}`,
        `mounts=${mountText || "none"}`,
        `pulses=${pulseText || "none"}`,
        `api=${apiText || "none"}`,
      ].join("\n");
    },
  };
}

export const launchTrace = createLaunchTrace();

let fetchPatched = false;
let reportTimer: ReturnType<typeof setTimeout> | null = null;
let reported = false;

export function installLaunchTraceFetch() {
  if (fetchPatched || typeof globalThis.fetch !== "function") return;
  fetchPatched = true;
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    try {
      const response = await original(input, init);
      if (url.includes("/api/") || url.includes("/auth/")) {
        launchTrace.recordApi(url, response.status);
      }
      return response;
    } catch (error) {
      if (url.includes("/api/") || url.includes("/auth/")) {
        launchTrace.recordApi(url, 0);
      }
      throw error;
    }
  });
}

export function scheduleLaunchTraceReport(report: (text: string, snap: LaunchTraceSnapshot) => void) {
  if (reportTimer) return;
  reportTimer = setTimeout(() => {
    reportTimer = null;
    if (reported) return;
    reported = true;
    const snap = launchTrace.snapshot();
    const text = launchTrace.format();
    console.info("[repin launch-trace]\n" + text);
    report(text, snap);
  }, LAUNCH_TRACE_REPORT_MS);
}

export function reportLaunchTraceNow(report: (text: string, snap: LaunchTraceSnapshot) => void) {
  reported = true;
  const snap = launchTrace.snapshot();
  const text = launchTrace.format();
  console.info("[repin launch-trace]\n" + text);
  report(text, snap);
}
