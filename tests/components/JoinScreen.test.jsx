// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Firebase and Firestore are replaced by fakes: these tests check the join flow's logic.
vi.mock("../../src/config/firebase.js", () => ({
  auth: { currentUser: null },
  signInAnonymously: vi.fn(async () => ({ user: { uid: "guest-uid" } })),
  createUserWithEmailAndPassword: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  updateProfile: vi.fn(),
  sendEmailVerification: vi.fn(async () => {}),
  sendPasswordResetEmail: vi.fn(async () => {}),
  deleteUser: vi.fn(),
}));
vi.mock("../../src/lib/groups.js", () => {
  class GroupError extends Error {
    constructor(status) { super(status === "missing" ? "Ce groupe n'existe pas. Vérifiez le code d'invitation." : status); this.status = status; }
  }
  return { GroupError, createGroup: vi.fn(async () => "k7m2q9xw4c"), assertJoinable: vi.fn(async () => ({})) };
});

import JoinScreen from "../../src/components/JoinScreen.jsx";
import * as firebase from "../../src/config/firebase.js";
import * as groups from "../../src/lib/groups.js";

const setup = (props = {}) => {
  const onJoin = vi.fn();
  render(<JoinScreen onJoin={onJoin} onBack={() => {}} {...props} />);
  return { onJoin, user: userEvent.setup() };
};

async function openGuest(user) {
  await user.click(screen.getByRole("button", { name: /Continuer en mode invité/ }));
}

beforeEach(() => {
  firebase.auth.currentUser = null;
});

describe("JoinScreen: guest", () => {
  it("asks for a name before anything else", async () => {
    const { user, onJoin } = setup();
    await openGuest(user);
    await user.click(screen.getByRole("button", { name: /Accéder à la carte/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Entrez votre prénom ou pseudo");
    expect(firebase.signInAnonymously).not.toHaveBeenCalled();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("creates a new group and enters it", async () => {
    const { user, onJoin } = setup();
    await openGuest(user);
    await user.type(screen.getByLabelText(/prénom|pseudo|nom/i), "Sara");
    await user.click(screen.getByRole("button", { name: /Accéder à la carte/ }));
    expect(groups.createGroup).toHaveBeenCalledWith("guest-uid");
    expect(onJoin).toHaveBeenCalledWith({ sessionId: "k7m2q9xw4c", userName: "Sara" });
  });

  it("rejects a malformed code without any network call", async () => {
    const { user, onJoin } = setup();
    await openGuest(user);
    await user.type(screen.getByLabelText(/prénom|pseudo|nom/i), "Sara");
    await user.click(screen.getByRole("button", { name: /Rejoindre/ }));
    await user.type(screen.getByPlaceholderText("Ex: K7M2-Q9XW-4C"), "../../etc");
    await user.click(screen.getByRole("button", { name: /Accéder à la carte/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Code de groupe invalide");
    expect(firebase.signInAnonymously).not.toHaveBeenCalled();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("shows a clear error for an unknown code and creates nothing", async () => {
    groups.assertJoinable.mockRejectedValueOnce(new groups.GroupError("missing"));
    const { user, onJoin } = setup();
    await openGuest(user);
    await user.type(screen.getByLabelText(/prénom|pseudo|nom/i), "Sara");
    await user.click(screen.getByRole("button", { name: /Rejoindre/ }));
    await user.type(screen.getByPlaceholderText("Ex: K7M2-Q9XW-4C"), "ZZZZ-ZZZZ-ZZ");
    await user.click(screen.getByRole("button", { name: /Accéder à la carte/ }));
    expect(groups.assertJoinable).toHaveBeenCalledWith("zzzzzzzzzz", "guest-uid");
    expect(await screen.findByRole("alert")).toHaveTextContent("Ce groupe n'existe pas");
    expect(groups.createGroup).not.toHaveBeenCalled();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("joins from an invite link without asking for the code", async () => {
    const { user, onJoin } = setup({ prefillSession: "k7m2q9xw4c" });
    expect(screen.getByText("K7M2-Q9XW-4C")).toBeInTheDocument();
    await openGuest(user);
    await user.type(screen.getByLabelText(/prénom|pseudo|nom/i), "Omar");
    await user.click(screen.getByRole("button", { name: /Accéder à la carte/ }));
    expect(groups.assertJoinable).toHaveBeenCalledWith("k7m2q9xw4c", "guest-uid");
    expect(onJoin).toHaveBeenCalledWith({ sessionId: "k7m2q9xw4c", userName: "Omar" });
  });

  it("stops with a message if the network is down (never joins silently)", async () => {
    firebase.signInAnonymously.mockRejectedValueOnce(Object.assign(new Error("net"), { code: "auth/network-request-failed" }));
    const { user, onJoin } = setup();
    await openGuest(user);
    await user.type(screen.getByLabelText(/prénom|pseudo|nom/i), "Sara");
    await user.click(screen.getByRole("button", { name: /Accéder à la carte/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion internet");
    expect(onJoin).not.toHaveBeenCalled();
  });
});

describe("JoinScreen: accounts", () => {
  it("sends a verification e-mail after sign-up", async () => {
    firebase.createUserWithEmailAndPassword.mockResolvedValueOnce({ user: { uid: "u1" } });
    const { user, onJoin } = setup({ defaultTab: "signup" });
    await user.type(screen.getAllByLabelText(/prénom|pseudo|nom/i)[0], "Imane");
    await user.type(screen.getByLabelText(/email/i), "imane@example.com");
    await user.type(screen.getByLabelText(/mot de passe/i), "secret123");
    await user.click(screen.getByRole("button", { name: "S'inscrire →" }));
    expect(firebase.sendEmailVerification).toHaveBeenCalledWith({ uid: "u1" });
    expect(onJoin).toHaveBeenCalledWith({ sessionId: "k7m2q9xw4c", userName: "Imane" });
  });

  it("password reset never reveals whether the account exists", async () => {
    firebase.sendPasswordResetEmail.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "auth/user-not-found" }));
    const { user } = setup({ defaultTab: "signin" });
    await user.type(screen.getByLabelText(/email/i), "nobody@example.com");
    await user.click(screen.getByRole("button", { name: "Mot de passe oublié ?" }));
    expect(firebase.sendPasswordResetEmail).toHaveBeenCalledWith(firebase.auth, "nobody@example.com");
    expect(await screen.findByRole("status")).toHaveTextContent("Si un compte existe pour cet email");
  });

  it("every field has a label", () => {
    setup({ defaultTab: "signin" });
    expect(screen.getByLabelText(/email/i)).toHaveAttribute("type", "email");
    expect(screen.getByLabelText(/mot de passe/i)).toHaveAttribute("autocomplete", "current-password");
  });
});
