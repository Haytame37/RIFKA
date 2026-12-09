// Shared setup. Unit tests run in Node; component tests opt into jsdom with a
// `// @vitest-environment jsdom` comment, so the DOM parts only apply there.
import { afterEach, vi } from "vitest";

if (typeof window !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  // jsdom lacks these browser APIs
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
}
