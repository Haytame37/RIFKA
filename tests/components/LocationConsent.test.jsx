// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import LocationConsent, { hasLocationConsent, saveLocationConsent } from "../../src/components/LocationConsent.jsx";

describe("LocationConsent", () => {
  it("explains what, with whom, how long and how to stop (website)", () => {
    render(<LocationConsent onAccept={() => {}} onDecline={() => {}} lang="fr" native={false} />);
    const dialog = screen.getByRole("dialog", { name: "Partage de votre position" });
    expect(dialog).toHaveTextContent("membres de ce groupe uniquement");
    expect(dialog).toHaveTextContent("tant que cette page est ouverte");
    expect(dialog).toHaveTextContent("24 h");
    expect(dialog).toHaveTextContent("pause");
    expect(screen.getByRole("link", { name: "Politique de confidentialité" })).toHaveAttribute("href", "/privacy.html");
  });

  it("tells app users that sharing continues with the screen locked", () => {
    render(<LocationConsent onAccept={() => {}} onDecline={() => {}} lang="fr" native />);
    expect(screen.getByRole("dialog")).toHaveTextContent("écran verrouillé");
  });

  it("is translated, and right-to-left in Arabic", () => {
    render(<LocationConsent onAccept={() => {}} onDecline={() => {}} lang="ar" native={false} />);
    const dialog = screen.getByRole("dialog", { name: "مشاركة موقعك" });
    expect(dialog).toHaveAttribute("dir", "rtl");
  });

  it("calls the right handler for each button", async () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    render(<LocationConsent onAccept={onAccept} onDecline={onDecline} lang="en" native={false} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "I agree and share my location" }));
    await user.click(screen.getByRole("button", { name: "No thanks, leave the group" }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it("remembers consent on this device", () => {
    expect(hasLocationConsent()).toBe(false);
    saveLocationConsent();
    expect(hasLocationConsent()).toBe(true);
  });

  it("has no accessibility violations (axe; contrast is checked in the browser E2E)", async () => {
    const { container } = render(<LocationConsent onAccept={() => {}} onDecline={() => {}} lang="fr" native={false} />);
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
