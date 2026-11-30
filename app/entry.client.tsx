import * as Sentry from "@sentry/remix";
/**
 * By default, Remix will handle hydrating your app on the client for you.
 * You are free to delete this file if you'd like to, but if you ever want it revealed again, you can run `npx remix reveal` ✨
 * For more information, see https://remix.run/file-conventions/entry.client
 */

import { RemixBrowser, useLocation, useMatches } from "@remix-run/react";
import { startTransition, StrictMode, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import { isDeployedEnvironment } from "~/utils/clientAnalytics";

// Whether we report errors is decided at RUNTIME, deliberately not from a
// build-time constant.
//
// The Vercel build runs with NODE_ENV=development. That was verified by
// reproducing the deployed bundle byte-for-byte: `NODE_ENV=development npm run
// build` emits entry.client-CQYCRvrO.js, the exact hash Vercel serves. In such
// a build BOTH `process.env.NODE_ENV === "production"` and
// `import.meta.env.PROD` fold to false, so any `if (...)` wrapper around
// Sentry.init is dropped as dead code before it ever ships. That is why Sentry
// recorded zero production browser events for 90+ days while PostHog recorded
// hundreds of exceptions on the same pages.
//
// `window.ENV.SENTRY_ENVIRONMENT` is written by the server at request time and
// resolves from VERCEL_ENV, so it is "production" or "preview" on a deployment
// and "development" locally. A runtime read cannot be eliminated by the
// bundler, so error reporting no longer depends on the build mode being right.
const clientEnv = (window as unknown as { ENV?: Record<string, string> }).ENV;
const sentryEnvironment = clientEnv?.SENTRY_ENVIRONMENT;

// Falls back to the hostname on error pages, where `window.ENV` is `{}`; see
// isDeployedEnvironment.
const isDeployed = isDeployedEnvironment();

if (isDeployed) {
  const sentryDsn =
    clientEnv?.SENTRY_DSN ||
    "https://cd7847ec1fa0966145399ddcd6a5a6f4@o4506551058759680.ingest.us.sentry.io/4507813698666496";

  Sentry.init({
    dsn: sentryDsn,
    // Derived from the host only on the error-page path above, where the server
    // could not tell us. Preview deployments are always *.vercel.app.
    environment:
      sentryEnvironment ||
      (window.location.hostname.endsWith(".vercel.app")
        ? "preview"
        : "production"),
    tracesSampleRate: 1,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1,

    integrations: [
      Sentry.browserTracingIntegration({
        useEffect,
        useLocation,
        useMatches,
      }),
    ],
  });
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <RemixBrowser />
    </StrictMode>
  );
});

// Google Analytics and PostHog are started from an effect in root.tsx, not
// here: both insert <script> tags, which breaks hydration if it is still in
// progress. See initClientAnalytics.
