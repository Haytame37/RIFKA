import { useState, useEffect, useRef, useCallback } from "react";

const QUICK_MSGS = [
  { label: "👍 OK", text: "👍 OK !" },
  { label: "📍 J'arrive", text: "📍 J'arrive, attendez-moi !" },
  { label: "🚶 En route", text: "🚶 En route vers le RDV !" },
  { label: "⏳ Attends", text: "⏳ Attendez-moi 2 minutes !" },
  { label: "✅ Arrivé", text: "✅ Je suis arrivé au point de RDV !" },
  { label: "❓ Où êtes-vous ?", text: "❓ Où êtes-vous ? Je vous vois pas !" },
];

function formatTime(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function Avatar({ name, color, size = 28 }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: color || "#6366F1",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.45, fontWeight: 800, color: "#fff",
      flexShrink: 0,
      boxShadow: `0 2px 8px ${color || "#6366F1"}60`
    }}>
      {name?.[0]?.toUpperCase() || "?"}
    </div>
  );
}

export default function GroupChat({ sessionId, myUid, myName, myColor, members, onSendMessage, messages }) {
  const [text, setText] = useState("");
  const [showQuick, setShowQuick] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = useCallback((msgText) => {
    const t = (msgText ?? text).trim();
    if (!t) return;
    onSendMessage(t);
    setText("");
    setShowQuick(false);
    inputRef.current?.focus();
  }, [text, onSendMessage]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div style={{
      display: "flex", flexDirection: "column", height: "100%",
      background: "transparent", overflow: "hidden"
    }}>
      {/* ── Messages list ── */}
      <div style={{
        flex: 1, overflowY: "auto", padding: "10px 14px 4px",
        display: "flex", flexDirection: "column", gap: 6
      }}>
        {messages.length === 0 && (
          <div style={{
            flex: 1, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center",
            padding: "24px 16px", textAlign: "center"
          }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>💬</div>
            <div style={{ fontWeight: 800, fontSize: 14, color: "white", marginBottom: 4 }}>
              Aucun message pour l'instant
            </div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.5 }}>
              Coordonnez-vous avec votre groupe en temps réel
            </div>
          </div>
        )}

        {messages.map((msg, i) => {
          const isMe = msg.uid === myUid;
          const isSystem = msg.type === "system";
          const prevMsg = messages[i - 1];
          const showAvatar = !isMe && !isSystem && (!prevMsg || prevMsg.uid !== msg.uid || prevMsg.type === "system");
          const showName = showAvatar;

          // System message (RDV set, regroup, join, etc.)
          if (isSystem) {
            return (
              <div key={msg.id || i} style={{
                display: "flex", justifyContent: "center", margin: "4px 0"
              }}>
                <div style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 20, padding: "5px 14px",
                  fontSize: 11, color: "rgba(255,255,255,0.55)",
                  fontWeight: 600, fontStyle: "italic"
                }}>
                  {msg.text}
                </div>
              </div>
            );
          }

          return (
            <div
              key={msg.id || i}
              style={{
                display: "flex",
                flexDirection: isMe ? "row-reverse" : "row",
                alignItems: "flex-end",
                gap: 7,
                marginTop: showAvatar ? 8 : 0,
              }}
            >
              {/* Avatar — left side for others */}
              {!isMe && (
                <div style={{ width: 28, flexShrink: 0 }}>
                  {showAvatar && <Avatar name={msg.name} color={msg.color} size={28} />}
                </div>
              )}

              <div style={{
                display: "flex", flexDirection: "column",
                alignItems: isMe ? "flex-end" : "flex-start",
                maxWidth: "72%"
              }}>
                {showName && (
                  <div style={{
                    fontSize: 10, fontWeight: 800,
                    color: msg.color || "rgba(255,255,255,0.5)",
                    marginBottom: 3, paddingLeft: 2
                  }}>
                    {msg.name}
                  </div>
                )}
                <div style={{
                  padding: "9px 13px",
                  borderRadius: isMe
                    ? "18px 18px 4px 18px"
                    : "18px 18px 18px 4px",
                  background: isMe
                    ? "linear-gradient(135deg, #4F46E5, #7C3AED)"
                    : "rgba(255,255,255,0.10)",
                  border: isMe
                    ? "none"
                    : "1px solid rgba(255,255,255,0.14)",
                  color: "white",
                  fontSize: 13,
                  fontWeight: 500,
                  lineHeight: 1.45,
                  wordBreak: "break-word",
                  boxShadow: isMe
                    ? "0 4px 16px rgba(99,102,241,0.5)"
                    : "0 2px 8px rgba(0,0,0,0.25)",
                }}>
                  {msg.text}
                </div>
                <div style={{
                  fontSize: 9, color: "rgba(255,255,255,0.3)",
                  fontWeight: 600, marginTop: 3,
                  paddingRight: isMe ? 2 : 0, paddingLeft: isMe ? 0 : 2
                }}>
                  {formatTime(msg.ts)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* ── Quick messages ── */}
      {showQuick && (
        <div style={{
          display: "flex", gap: 6, padding: "6px 14px",
          overflowX: "auto", flexShrink: 0,
          borderTop: "1px solid rgba(255,255,255,0.08)"
        }}>
          {QUICK_MSGS.map(q => (
            <button
              key={q.label}
              onClick={() => handleSend(q.text)}
              style={{
                background: "rgba(99,102,241,0.2)", border: "1px solid rgba(99,102,241,0.35)",
                borderRadius: 20, padding: "6px 12px",
                color: "#C4B5FD", fontSize: 11, fontWeight: 700,
                whiteSpace: "nowrap", cursor: "pointer",
                transition: "all 0.15s"
              }}
            >
              {q.label}
            </button>
          ))}
        </div>
      )}

      {/* ── Input bar ── */}
      <div style={{
        display: "flex", gap: 8, padding: "10px 14px 14px",
        borderTop: "1px solid rgba(255,255,255,0.08)",
        alignItems: "center", flexShrink: 0
      }}>
        {/* Quick toggle */}
        <button
          onClick={() => setShowQuick(v => !v)}
          style={{
            width: 38, height: 38, borderRadius: 12, flexShrink: 0,
            background: showQuick ? "rgba(99,102,241,0.35)" : "rgba(255,255,255,0.08)",
            border: `1px solid ${showQuick ? "rgba(99,102,241,0.5)" : "rgba(255,255,255,0.12)"}`,
            color: showQuick ? "#A5B4FC" : "rgba(255,255,255,0.5)",
            fontSize: 16, cursor: "pointer", transition: "all 0.15s"
          }}
          title="Messages rapides"
        >
          ⚡
        </button>

        {/* Text input */}
        <div style={{
          flex: 1, display: "flex", alignItems: "center",
          background: "rgba(255,255,255,0.07)",
          border: "1px solid rgba(255,255,255,0.14)",
          borderRadius: 24, padding: "0 14px",
          gap: 8
        }}>
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message au groupe…"
            maxLength={300}
            style={{
              flex: 1, background: "none", border: "none",
              color: "white", fontSize: 13, fontWeight: 500,
              padding: "10px 0", outline: "none",
            }}
          />
        </div>

        {/* Send button */}
        <button
          onClick={() => handleSend()}
          disabled={!text.trim()}
          style={{
            width: 38, height: 38, borderRadius: 12, flexShrink: 0,
            background: text.trim()
              ? "linear-gradient(135deg, #4F46E5, #7C3AED)"
              : "rgba(255,255,255,0.06)",
            border: "none", cursor: text.trim() ? "pointer" : "default",
            color: text.trim() ? "white" : "rgba(255,255,255,0.25)",
            fontSize: 18, transition: "all 0.2s",
            boxShadow: text.trim() ? "0 4px 14px rgba(99,102,241,0.5)" : "none"
          }}
          title="Envoyer"
        >
          ➤
        </button>
      </div>
    </div>
  );
}
