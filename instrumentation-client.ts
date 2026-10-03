import posthog from "posthog-js";

// This is Type Royale's public, write-only project token, not a secret API key.
const projectToken =
  process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ??
  "phc_msDKfxkzfTXvvEaYtWQt5UsGFQ7v65Sx82urz6EDYEuB";

if (projectToken) {
  posthog.init(projectToken, {
    api_host:
      process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    defaults: "2026-05-30",
    person_profiles: "identified_only",
    capture_pageview: "history_change",
    session_recording: {
      maskAllInputs: true,
    },
    loaded: (client) => {
      client.register({ environment: process.env.NODE_ENV });
    },
  });
}
