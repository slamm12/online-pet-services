import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  // The browser gets the short list of pages at once, so it does not have to ask for it before each new one.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
