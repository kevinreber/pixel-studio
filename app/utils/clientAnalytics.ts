import posthog from "posthog-js";

type ClientEnv = Record<string, string | undefined>;

const GA_MEASUREMENT_ID = "G-2TQ0PM7CJ4";

function getClientEnv(): ClientEnv | undefined {
  return (window as unknown as { ENV?: ClientEnv }).ENV;
}

/**
 * Whether this page is served from a real deployment (production or preview).
 *
 * Decided at runtime, never from a build-time constant: the Vercel build runs
 * with NODE_ENV=development, so `import.meta.env.PROD` folds to false there and
 * any `if` around it is dropped as dead code.
 *
 * `window.ENV.SENTRY_ENVIRONMENT` comes from VERCEL_ENV. It is missing on error
 * pages (the root loader produced no data, so `window.ENV` is `{}`), where the
 * hostname is the fallback.
 */
export function isDeployedEnvironment(): boolean {
  const environment = getClientEnv()?.SENTRY_ENVIRONMENT;
  if (environment) {
    return environment === "production" || environment === "preview";
  }
  return !/^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(window.location.hostname);
}

function initGoogleAnalytics() {
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  function gtag(...args: unknown[]) {
    w.dataLayer!.push(args);
  }
  gtag("js", new Date());
  gtag("config", GA_MEASUREMENT_ID);

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);
}

function initPostHog() {
  const env = getClientEnv();
  const apiKey = env?.POSTHOG_API_KEY;
  if (!apiKey) return;

  posthog.init(apiKey, {
    api_host: env?.POSTHOG_HOST || "https://us.i.posthog.com",
    autocapture: true,
    capture_pageview: true,
    capture_pageleave: true,
    // The project had $pageview events but no $web_vitals for 30+ days,
    // which PostHog flags as a health warning. Opt in explicitly.
    capture_performance: { web_vitals: true },
    persistence: "localStorage+cookie",
    loaded: () => {
      if (!isDeployedEnvironment()) {
        console.log("[Analytics] PostHog initialized");
      }
    },
  });
}

let initialized = false;

/**
 * Starts Google Analytics and PostHog. Safe to call more than once.
 *
 * Must only be called from a React effect, never before hydration commits. Both
 * libraries insert <script> tags: gtag.js into <head>, and PostHog's extension
 * loader (web vitals, surveys, recorder) in front of the first `body > script`.
 * Because the whole `document` is hydrated, a node inserted mid-hydration is
 * claimed in place of the server node React expects, and hydration fails with
 * "Prop `type` did not match" or "Expected server HTML to contain a matching
 * <link> in <body>". Waiting for `window.load` is not enough: hydrateRoot runs
 * inside startTransition, so it yields and can still be in progress after
 * load. Effects only run after the hydration commit.
 */
export function initClientAnalytics() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  initGoogleAnalytics();
  initPostHog();
}
