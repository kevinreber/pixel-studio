// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const posthogInit = vi.fn();
vi.mock("posthog-js", () => ({ default: { init: posthogInit } }));

const testWindow = window as unknown as {
  ENV?: Record<string, string>;
  dataLayer?: unknown[];
};

async function loadModule() {
  vi.resetModules();
  return import("./clientAnalytics");
}

describe("initClientAnalytics", () => {
  beforeEach(() => {
    posthogInit.mockClear();
    document.head.innerHTML = "";
    delete testWindow.ENV;
    delete testWindow.dataLayer;
  });

  afterEach(() => {
    delete testWindow.ENV;
  });

  it("starts Google Analytics and PostHog exactly once across repeated calls", async () => {
    testWindow.ENV = { POSTHOG_API_KEY: "phc_test" };
    const { initClientAnalytics } = await loadModule();

    initClientAnalytics();
    initClientAnalytics();
    initClientAnalytics();

    expect(posthogInit).toHaveBeenCalledTimes(1);
    expect(posthogInit).toHaveBeenCalledWith(
      "phc_test",
      expect.objectContaining({ api_host: "https://us.i.posthog.com" })
    );
    expect(
      document.head.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]')
    ).toHaveLength(1);
  });

  it("uses the configured PostHog host", async () => {
    testWindow.ENV = {
      POSTHOG_API_KEY: "phc_test",
      POSTHOG_HOST: "https://eu.i.posthog.com",
    };
    const { initClientAnalytics } = await loadModule();

    initClientAnalytics();

    expect(posthogInit).toHaveBeenCalledWith(
      "phc_test",
      expect.objectContaining({ api_host: "https://eu.i.posthog.com" })
    );
  });

  it("skips PostHog but still loads Google Analytics without an API key", async () => {
    testWindow.ENV = {};
    const { initClientAnalytics } = await loadModule();

    initClientAnalytics();

    expect(posthogInit).not.toHaveBeenCalled();
    expect(testWindow.dataLayer).toHaveLength(2);
  });

  it("loads gtag.js into <head>, leaving <body> untouched", async () => {
    testWindow.ENV = { POSTHOG_API_KEY: "phc_test" };
    document.body.innerHTML = '<script type="application/ld+json">{}</script>';
    const { initClientAnalytics } = await loadModule();

    initClientAnalytics();

    expect(document.body.innerHTML).toBe(
      '<script type="application/ld+json">{}</script>'
    );
  });
});

describe("isDeployedEnvironment", () => {
  afterEach(() => {
    delete testWindow.ENV;
  });

  it.each([
    ["production", true],
    ["preview", true],
    ["development", false],
  ])("treats SENTRY_ENVIRONMENT=%s as deployed=%s", async (environment, expected) => {
    testWindow.ENV = { SENTRY_ENVIRONMENT: environment };
    const { isDeployedEnvironment } = await loadModule();

    expect(isDeployedEnvironment()).toBe(expected);
  });

  it("falls back to the hostname when window.ENV is empty, as on error pages", async () => {
    testWindow.ENV = {};
    const { isDeployedEnvironment } = await loadModule();

    // jsdom serves from localhost.
    expect(isDeployedEnvironment()).toBe(false);
  });
});
