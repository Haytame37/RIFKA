import { Component } from "react";
import { reportError } from "../lib/monitoring.js";

/** Last-resort screen: a crash shows a way out instead of a blank page. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info.componentStack);
    reportError(error, { componentStack: info.componentStack });
  }

  reset = () => {
    try {
      localStorage.removeItem("rifqa-session-v2");
    } catch {
      // storage unavailable: reload anyway
    }
    window.location.assign(window.location.pathname);
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{
        minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", gap: 16, padding: 24, textAlign: "center",
        background: "#0A0A0F", color: "#F0F0F8", fontFamily: "Inter, system-ui, sans-serif",
      }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Une erreur est survenue</div>
        <div style={{ fontSize: 14, color: "#8888AA", maxWidth: 360 }}>
          L'application a rencontré un problème inattendu. Vous pouvez la relancer.
        </div>
        <button onClick={this.reset} style={{
          padding: "12px 22px", borderRadius: 12, border: "none", background: "#6366F1",
          color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer",
        }}>
          Relancer RIFQA
        </button>
      </div>
    );
  }
}
