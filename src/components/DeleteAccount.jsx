import { useState } from "react";
import { auth, signInWithEmailAndPassword, deleteUser } from "../config/firebase.js";

// Account deletion from inside the app: required by Google Play for any app that
// lets users create an account. Also reachable from the web at /?action=delete-account
// (linked from public/delete-account.html).

const input = {
  width: "100%", padding: "13px 14px", borderRadius: 12, fontSize: 14, fontFamily: "inherit",
  background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)", color: "var(--lp-text)",
  boxSizing: "border-box", outline: "none",
};

export default function DeleteAccount({ onClose }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState("idle"); // idle | working | done
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!email.includes("@") || !password) return setError("Entrez l'email et le mot de passe du compte.");
    setState("working");
    try {
      // Deleting requires a recent sign-in: sign in with the credentials first
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await deleteUser(cred.user);
      try {
        localStorage.removeItem("rifqa-session-v2");
      } catch {
        // storage unavailable
      }
      setState("done");
    } catch (err) {
      setState("idle");
      setError(
        err?.code === "auth/invalid-credential" || err?.code === "auth/wrong-password" || err?.code === "auth/user-not-found"
          ? "Email ou mot de passe incorrect."
          : err?.code === "auth/network-request-failed"
            ? "Pas de connexion internet. Réessayez."
            : "La suppression a échoué. Réessayez."
      );
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="delete-title" onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 10000, background: "rgba(10,10,20,0.75)",
      display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: "var(--lp-bg-card-s)", color: "var(--lp-text)", border: "1px solid var(--lp-border-2)",
        borderRadius: 22, padding: "26px 22px", maxWidth: 400, width: "100%",
      }}>
        <h2 id="delete-title" style={{ fontSize: 19, fontWeight: 800, marginBottom: 10 }}>Supprimer mon compte</h2>

        {state === "done" ? (
          <>
            <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--lp-text-2)", marginBottom: 18 }}>
              Votre compte a été supprimé. Vos positions et messages restants sont effacés automatiquement sous 24 h.
            </p>
            <button onClick={onClose} style={{
              width: "100%", padding: 14, borderRadius: 14, border: "none", background: "var(--lp-accent-l)",
              color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer",
            }}>Fermer</button>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: "var(--lp-text-2)", marginBottom: 16 }}>
              Cette action est définitive : votre compte (nom, email) est supprimé immédiatement.
              Les invités sans compte n'ont rien à supprimer : « Quitter » efface déjà leur position.
            </p>
            <label htmlFor="del-email" style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Email</label>
            <input id="del-email" type="email" autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} style={{ ...input, marginBottom: 12 }} />
            <label htmlFor="del-password" style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Mot de passe</label>
            <input id="del-password" type="password" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} style={{ ...input, marginBottom: 14 }} />
            {error && (
              <div role="alert" style={{ color: "#EF4444", fontSize: 13, marginBottom: 12 }}>{error}</div>
            )}
            <button type="submit" disabled={state === "working"} style={{
              width: "100%", padding: 14, borderRadius: 14, border: "none", background: "#DC2626",
              color: "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer", opacity: state === "working" ? 0.6 : 1,
            }}>
              {state === "working" ? "Suppression…" : "Supprimer définitivement"}
            </button>
            <button type="button" onClick={onClose} style={{
              width: "100%", padding: 12, marginTop: 8, borderRadius: 14, background: "transparent",
              border: "1px solid var(--lp-border-2)", color: "var(--lp-text-2)", fontWeight: 600, fontSize: 13, cursor: "pointer",
            }}>Annuler</button>
          </form>
        )}
      </div>
    </div>
  );
}
