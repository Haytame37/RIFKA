import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Radio, Shield, Zap, MessageSquare, ChevronDown,
  ArrowRight, Smartphone, Lock, CheckCircle2, X, Eye, EyeOff,
  Mail, KeyRound, User, Users, Navigation, Share2, Compass, Sun, Moon, Check, Globe
} from "lucide-react";
import RifqaLogo from "./RifqaLogo.jsx";
import {
  auth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, signInAnonymously,
} from "../config/firebase.js";
import { LANGUAGES, TRANSLATIONS } from "../config/i18n.js";

/* ─── Animations ─────────────────────────────────────────────────────────── */
const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.45, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] } }),
};
const fadeIn  = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0.25 } } };
const scaleIn = { hidden: { opacity: 0, scale: 0.96 }, show: { opacity: 1, scale: 1, transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] } } };

/* ─── Theme Hook ─────────────────────────────────────────────────────────── */
function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem("rifqa-theme") || "light");
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("rifqa-theme", theme);
  }, [theme]);
  const toggle = () => setTheme(t => t === "dark" ? "light" : "dark");
  return { theme, toggle };
}

/* ─── Radar Widget ───────────────────────────────────────────────────────── */
function RadarWidget() {
  const [angle, setAngle] = useState(0);
  const raf = useRef(null);
  useEffect(() => {
    let a = 0;
    const tick = () => { a = (a + 1.1) % 360; setAngle(a); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, []);
  const pins = [
    { name: "Haytame", top: "26%", left: "68%", color: "#2563EB", dist: "45m" },
    { name: "Sara",    top: "66%", left: "30%", color: "#10B981", dist: "130m" },
    { name: "Youssef", top: "56%", left: "72%", color: "#8B5CF6", dist: "88m" },
  ];
  return (
    <div style={{ position:"relative", width:"100%", aspectRatio:"1/1", maxWidth:320, margin:"0 auto", borderRadius:22, overflow:"hidden", background:"var(--lp-bg-section)", border:"1px solid var(--lp-border-2)" }}>
      {[70,115,160].map(r => <div key={r} style={{ position:"absolute", borderRadius:"50%", border:"1px solid var(--lp-border-2)", width:r*2, height:r*2, top:"50%", left:"50%", transform:"translate(-50%,-50%)" }} />)}
      <div style={{ position:"absolute", top:0, bottom:0, left:"50%", width:1, background:"var(--lp-border)" }} />
      <div style={{ position:"absolute", left:0, right:0, top:"50%", height:1, background:"var(--lp-border)" }} />
      <div style={{ position:"absolute", top:0, left:"50%", width:"50%", height:"50%", transformOrigin:"bottom left", transform:`rotate(${angle}deg)`, background:"conic-gradient(from 0deg, rgba(37,99,235,0.2) 0deg, transparent 50deg)" }} />
      <div style={{ position:"absolute", top:"50%", left:"50%", transform:"translate(-50%,-50%)", display:"flex", flexDirection:"column", alignItems:"center", zIndex:10 }}>
        <div style={{ width:14, height:14, borderRadius:"50%", background:"#2563EB", border:"2px solid #fff", boxShadow:"0 0 12px rgba(37,99,235,0.6)" }} />
        <span style={{ marginTop:4, fontSize:10, fontWeight:700, color:"var(--lp-text)", background:"var(--lp-bg-card-s)", padding:"2px 7px", borderRadius:20, border:"1px solid var(--lp-border-2)" }}>Vous</span>
      </div>
      <div style={{ position:"absolute", top:"39%", left:"37%", zIndex:10 }}>
        <div style={{ display:"flex", alignItems:"center", gap:4, padding:"4px 8px", borderRadius:8, background:"#F59E0B", fontSize:10, fontWeight:800, color:"#000" }}>
          <MapPin size={10} /> Porte 4
        </div>
      </div>
      {pins.map(p => (
        <div key={p.name} style={{ position:"absolute", top:p.top, left:p.left, transform:"translate(-50%,-50%)", zIndex:10 }}>
          <div style={{ width:12, height:12, borderRadius:"50%", background:p.color, border:"2px solid #fff", boxShadow:`0 0 10px ${p.color}80` }} />
          <div style={{ marginTop:3, fontSize:9, fontWeight:700, color:"var(--lp-text)", background:"var(--lp-bg-card-s)", padding:"2px 6px", borderRadius:6, whiteSpace:"nowrap", border:"1px solid var(--lp-border)" }}>
            {p.name} · {p.dist}
          </div>
        </div>
      ))}
      <div style={{ position:"absolute", top:10, right:10, display:"flex", alignItems:"center", gap:5, padding:"4px 10px", borderRadius:20, background:"rgba(16,185,129,0.12)", border:"1px solid rgba(16,185,129,0.25)", color:"#10B981", fontSize:10, fontWeight:700 }}>
        <span style={{ width:6, height:6, borderRadius:"50%", background:"#10B981", display:"inline-block" }} /> LIVE
      </div>
    </div>
  );
}

/* ─── Auth Modal ─────────────────────────────────────────────────────────── */
function AuthModal({ defaultTab = "signin", onClose, onJoin, prefillSession = "" }) {
  const [tab, setTab] = useState(defaultTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState(prefillSession === "demo-session" ? "" : prefillSession);
  const [guestAction, setGuestAction] = useState(prefillSession && prefillSession !== "demo-session" ? "join" : "create");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError("");
    if (tab === "guest") {
      if (!name.trim()) return setError("Entrez votre prénom ou pseudo");
      if (guestAction === "join" && !code.trim()) return setError("Entrez le code du groupe");
      const sessionId = guestAction === "create"
        ? `${name.trim().toLowerCase().replace(/\s+/g,"-")}-${Math.random().toString(36).slice(2,7)}`
        : code.trim().toLowerCase().replace(/\s+/g,"-");
      setLoading(true);
      try { await signInAnonymously(auth).catch(() => {}); } catch(_) {}
      setLoading(false);
      onJoin({ sessionId, userName: name.trim() });
      return;
    }
    if (tab === "signup") {
      if (!name.trim()) return setError("Entrez votre prénom");
      if (!email.includes("@")) return setError("Email invalide");
      if (password.length < 6) return setError("Mot de passe : 6 caractères minimum");
      setLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (cred.user) await updateProfile(cred.user, { displayName: name.trim() });
        const sessionId = code.trim() ? code.trim().toLowerCase() : `group-${Math.random().toString(36).slice(2,8)}`;
        onJoin({ sessionId, userName: name.trim(), uid: cred.user?.uid });
      } catch(err) {
        if (err.code === "auth/email-already-in-use") setError("Email déjà utilisé — connectez-vous.");
        else onJoin({ sessionId: `group-${Math.random().toString(36).slice(2,8)}`, userName: name.trim() });
      } finally { setLoading(false); }
      return;
    }
    if (!email.includes("@")) return setError("Email invalide");
    if (!password) return setError("Entrez votre mot de passe");
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const displayName = cred.user?.displayName || email.split("@")[0];
      const sessionId = code.trim() ? code.trim().toLowerCase() : `group-${Math.random().toString(36).slice(2,8)}`;
      onJoin({ sessionId, userName: displayName, uid: cred.user?.uid });
    } catch(err) {
      if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password") setError("Email ou mot de passe incorrect.");
      else onJoin({ sessionId: "demo-session", userName: email.split("@")[0] });
    } finally { setLoading(false); }
  }

  const inp = { width:"100%", padding:"13px 16px 13px 44px", background:"var(--lp-bg-input)", border:"1px solid var(--lp-border-2)", borderRadius:12, color:"var(--lp-text)", fontSize:14, outline:"none", transition:"border-color 0.2s", boxSizing:"border-box", fontFamily:"inherit" };
  const ACCENT = "var(--lp-accent)";

  return (
    <motion.div variants={fadeIn} initial="hidden" animate="show" exit="hidden"
      style={{ position:"fixed", inset:0, zIndex:50, display:"flex", alignItems:"center", justifyContent:"center", padding:16, background:"rgba(0,0,0,0.6)", backdropFilter:"blur(12px)" }}
      onClick={e => e.target === e.currentTarget && onClose()}>
      <motion.div variants={scaleIn} initial="hidden" animate="show" exit="hidden"
        style={{ width:"100%", maxWidth:420, borderRadius:24, border:"1px solid var(--lp-border-2)", overflow:"hidden", background:"var(--lp-bg-card-s)", boxShadow:"0 20px 60px rgba(0,0,0,0.3)" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"22px 22px 0" }}>
          <RifqaLogo size={32} layout="horizontal" />
          <button onClick={onClose} style={{ width:30, height:30, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", color:"var(--lp-text-2)", background:"var(--lp-bg-section)", border:"1px solid var(--lp-border)", cursor:"pointer" }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ padding:22 }}>
          {prefillSession && prefillSession !== "demo-session" && (
            <div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", borderRadius:12, background:"rgba(16,185,129,0.08)", border:"1px solid rgba(16,185,129,0.2)", marginBottom:16 }}>
              <CheckCircle2 size={14} color="#10B981" />
              <p style={{ fontSize:13, color:"#10B981", fontWeight:600, margin:0 }}>Groupe : <strong style={{ color:"var(--lp-text)" }}>{prefillSession.toUpperCase()}</strong></p>
            </div>
          )}

          {/* ── 2 Main tabs: Connexion | S'inscrire ── */}
          <div style={{ display:"flex", background:"var(--lp-bg-section)", borderRadius:14, padding:4, marginBottom:18, border:"1px solid var(--lp-border)" }}>
            {[{ id:"signin", label:" Connexion" }, { id:"signup", label:" S'inscrire" }].map(t => (
              <button key={t.id} onClick={() => { setTab(t.id); setError(""); }}
                style={{ flex:1, padding:"11px 4px", borderRadius:10, fontSize:13, fontWeight:700, transition:"all 0.2s", background: tab === t.id ? ACCENT : "transparent", color: tab === t.id ? "#fff" : "var(--lp-text-2)", border:"none", cursor:"pointer", fontFamily:"inherit", boxShadow: tab === t.id ? "0 4px 14px rgba(37,99,235,0.3)" : "none" }}>
                {t.label}
              </button>
            ))}
          </div>

          <motion.div key={tab} variants={fadeUp} initial="hidden" animate="show" style={{ display:"flex", flexDirection:"column", gap:13 }}>
            {tab === "signup" && (
              <div style={{ position:"relative" }}>
                <User size={15} style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"var(--lp-text-3)", pointerEvents:"none" }} />
                <input type="text" placeholder="Prénom ou Pseudo" value={name} onChange={e => { setName(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} style={inp} autoFocus />
              </div>
            )}
            <div style={{ position:"relative" }}>
              <Mail size={15} style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"var(--lp-text-3)", pointerEvents:"none" }} />
              <input type="email" placeholder="Adresse Email" value={email} onChange={e => { setEmail(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} style={inp} autoFocus={tab === "signin"} />
            </div>
            <div style={{ position:"relative" }}>
              <KeyRound size={15} style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"var(--lp-text-3)", pointerEvents:"none" }} />
              <input type={showPwd ? "text" : "password"} placeholder="Mot de passe" value={password} onChange={e => { setPassword(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} style={{ ...inp, paddingLeft:44, paddingRight:44 }} />
              <button type="button" onClick={() => setShowPwd(v => !v)} style={{ position:"absolute", right:14, top:"50%", transform:"translateY(-50%)", color:"var(--lp-text-3)", background:"none", border:"none", cursor:"pointer" }}>
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>

            {/* Guest mode */}
            {tab === "guest" && (
              <>
                <div style={{ position:"relative" }}>
                  <User size={15} style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"var(--lp-text-3)", pointerEvents:"none" }} />
                  <input type="text" placeholder="Votre Prénom ou Pseudo" value={name} onChange={e => { setName(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} style={inp} autoFocus />
                </div>
                {(!prefillSession || prefillSession === "demo-session") && (
                  <div style={{ display:"flex", gap:8 }}>
                    {[{id:"create",label:"🚀 Créer"},{id:"join",label:"🔗 Rejoindre"}].map(a => (
                      <button key={a.id} type="button" onClick={() => setGuestAction(a.id)}
                        style={{ flex:1, padding:"9px 4px", borderRadius:10, fontSize:12, fontWeight:700, background: guestAction===a.id ? "rgba(37,99,235,0.12)" : "transparent", color: guestAction===a.id ? "var(--lp-accent-l)" : "var(--lp-text-3)", border: guestAction===a.id ? "1px solid rgba(37,99,235,0.35)" : "1px solid var(--lp-border)", cursor:"pointer", fontFamily:"inherit" }}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
                {guestAction === "join" && (!prefillSession || prefillSession === "demo-session") && (
                  <input type="text" placeholder="Code d'invitation (ex: haytame-a8x3z)" value={code} onChange={e => { setCode(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} style={{ ...inp, paddingLeft:16, fontFamily:"monospace", letterSpacing:"0.04em" }} />
                )}
              </>
            )}

            <AnimatePresence>
              {error && (
                <motion.p variants={fadeUp} initial="hidden" animate="show" exit="hidden"
                  style={{ fontSize:13, color:"#EF4444", background:"rgba(239,68,68,0.08)", border:"1px solid rgba(239,68,68,0.2)", borderRadius:10, padding:"9px 13px", margin:0 }}>
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            <motion.button whileHover={{ scale:1.015 }} whileTap={{ scale:0.985 }}
              onClick={submit} disabled={loading}
              style={{ width:"100%", padding:"14px", borderRadius:14, background:ACCENT, color:"#fff", fontSize:14, fontWeight:700, border:"none", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8, marginTop:2, boxShadow:"0 6px 20px rgba(37,99,235,0.35)", opacity:loading?0.65:1, fontFamily:"inherit" }}>
              {loading
                ? <span style={{ width:16, height:16, border:"2px solid rgba(255,255,255,0.3)", borderTopColor:"#fff", borderRadius:"50%", display:"inline-block", animation:"spin 0.7s linear infinite" }} />
                : <>{tab==="signin" ? "Se connecter" : tab==="signup" ? "Créer mon compte" : "Accéder à la carte"} <ArrowRight size={15} /></>
              }
            </motion.button>

            {tab !== "guest" && (
              <p style={{ textAlign:"center", fontSize:12, color:"var(--lp-text-3)", margin:0 }}>
                Pas de compte ?{" "}
                <button onClick={() => { setTab("guest"); setError(""); }}
                  style={{ background:"none", border:"none", color:"var(--lp-accent-l)", fontWeight:600, cursor:"pointer", fontSize:12, fontFamily:"inherit" }}>
                  Continuer en mode invité →
                </button>
              </p>
            )}
            <p style={{ textAlign:"center", fontSize:11, color:"var(--lp-text-3)", margin:0 }}>
               Connexion sécurisée · GPS uniquement quand l'application est ouverte
            </p>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ─── FAQ Item ────────────────────────────────────────────────────────────── */
function FAQItem({ q, a, open, onToggle }) {
  return (
    <div style={{ border:"1px solid var(--lp-border)", borderRadius:16, overflow:"hidden", background:"var(--lp-bg-card)" }}>
      <button onClick={onToggle} style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"space-between", padding:"18px 22px", textAlign:"left", fontSize:15, fontWeight:600, color:"var(--lp-text)", background:"none", border:"none", cursor:"pointer", fontFamily:"inherit" }}>
        <span>{q}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration:0.22 }} style={{ flexShrink:0, marginLeft:16 }}>
          <ChevronDown size={18} color="var(--lp-accent-l)" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height:0, opacity:0 }} animate={{ height:"auto", opacity:1 }} exit={{ height:0, opacity:0 }} transition={{ duration:0.27, ease:[0.22,1,0.36,1] }} style={{ overflow:"hidden" }}>
            <p style={{ padding:"0 22px 18px", paddingTop:14, fontSize:14, color:"var(--lp-text-2)", lineHeight:1.7, margin:0, borderTop:"1px solid var(--lp-border)" }}>{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Feature Card ────────────────────────────────────────────────────────── */
function FeatureCard({ icon: Icon, title, desc, delay }) {
  return (
    <motion.div variants={fadeUp} custom={delay} initial="hidden" whileInView="show" viewport={{ once:true, amount:0.15 }}
      whileHover={{ y:-4, transition:{duration:0.18} }}
      style={{ padding:26, borderRadius:20, border:"1px solid var(--lp-border)", background:"var(--lp-bg-card)", cursor:"default" }}>
      <div style={{ width:44, height:44, borderRadius:12, background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.18)", display:"flex", alignItems:"center", justifyContent:"center", color:"var(--lp-accent-l)", marginBottom:16 }}>
        <Icon size={22} />
      </div>
      <h3 style={{ fontSize:16, fontWeight:700, color:"var(--lp-text)", marginBottom:8 }}>{title}</h3>
      <p style={{ fontSize:14, color:"var(--lp-text-2)", lineHeight:1.65, margin:0 }}>{desc}</p>
    </motion.div>
  );
}

/* ─── Step Card ──────────────────────────────────────────────────────────── */
function StepCard({ num, icon: Icon, title, desc, delay }) {
  return (
    <motion.div variants={fadeUp} custom={delay} initial="hidden" whileInView="show" viewport={{ once:true }}
      style={{ padding:26, borderRadius:20, border:"1px solid var(--lp-border)", background:"var(--lp-bg-card)" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:18 }}>
        <span style={{ fontSize:11, fontWeight:800, color:"var(--lp-accent-l)", background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", padding:"4px 10px", borderRadius:20, letterSpacing:"0.06em" }}>ÉTAPE {num}</span>
        <div style={{ width:36, height:36, borderRadius:10, background:"var(--lp-bg-section)", border:"1px solid var(--lp-border)", display:"flex", alignItems:"center", justifyContent:"center", color:"var(--lp-text-2)" }}>
          <Icon size={18} />
        </div>
      </div>
      <h3 style={{ fontSize:16, fontWeight:700, color:"var(--lp-text)", marginBottom:8 }}>{title}</h3>
      <p style={{ fontSize:14, color:"var(--lp-text-2)", lineHeight:1.65, margin:0 }}>{desc}</p>
    </motion.div>
  );
}

/* ─── Plans Section (Life360 Screenshot Replica) ─────────────────────────── */
function PlansSection({ onOpenAuth, theme }) {
  const isLight = theme === "light";

  const cardBgFree = isLight ? "#F5F3EF" : "var(--lp-bg-card)";
  const cardBgGold = isLight ? "#FEF3C7" : "rgba(245, 158, 11, 0.12)";
  const goldBorder = isLight ? "#FDE68A" : "rgba(245, 158, 11, 0.35)";

  return (
    <section id="plans" style={{ padding: "92px 0", background: "var(--lp-bg)", position: "relative", zIndex: 1 }}>
      <div style={{ maxWidth: 1120, margin: "0 auto", padding: "0 28px" }}>
        
        {/* Section Header */}
        <div style={{ textAlign: "center", marginBottom: 56 }}>
          <h2 style={{
            fontSize: "clamp(32px, 5vw, 54px)",
            fontWeight: 900,
            color: "var(--lp-text)",
            fontFamily: "'Space Grotesk', 'Inter', sans-serif",
            letterSpacing: "-0.03em",
            marginBottom: 16
          }}>
            Des formules pour chacun
          </h2>
          <p style={{
            fontSize: 16,
            color: "var(--lp-text-2)",
            maxWidth: 620,
            margin: "0 auto",
            lineHeight: 1.65
          }}>
            Des familles nombreuses aux groupes d'amis. Il existe une formule adaptée à chaque besoin pour voyager en toute sérénité.
          </p>
        </div>

        {/* 3 Plans Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24, alignItems: "stretch" }} className="features-grid">
          
          {/* STANDARD PLAN */}
          <motion.div variants={fadeUp} custom={0} initial="hidden" whileInView="show" viewport={{ once: true }}
            style={{
              background: cardBgFree,
              borderRadius: 24,
              padding: "36px 28px",
              border: "1px solid var(--lp-border)",
              display: "flex",
              flexDirection: "column"
            }}>
            <h3 style={{ fontSize: 22, fontWeight: 800, color: "var(--lp-text)", marginBottom: 14 }}>Standard</h3>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--lp-text-2)", marginBottom: 20 }}>Avantages inclus :</p>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
              {[
                "Carte RIFQA en direct & partage GPS",
                "2 jours d'historique de position",
                "2 alertes de lieux (domicile, RDV)",
                "Résumé des trajets & vitesse"
              ].map(item => (
                <li key={item} style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 14, color: "var(--lp-text)", lineHeight: 1.5 }}>
                  <Check size={16} color="var(--lp-text)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p style={{ fontSize: 13, color: "var(--lp-text-3)", marginTop: 24, fontStyle: "italic" }}>...et plus encore</p>
          </motion.div>

          {/* SILVER PLAN */}
          <motion.div variants={fadeUp} custom={1} initial="hidden" whileInView="show" viewport={{ once: true }}
            style={{
              background: cardBgFree,
              borderRadius: 24,
              padding: "36px 28px",
              border: "1px solid var(--lp-border)",
              display: "flex",
              flexDirection: "column"
            }}>
            <h3 style={{ fontSize: 22, fontWeight: 800, color: "var(--lp-text)", marginBottom: 14 }}>Silver</h3>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--lp-text-2)", marginBottom: 20 }}>Tout ce qui est dans Standard, plus :</p>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
              {[
                "7 jours d'historique de position",
                "5 alertes de lieux personnalisées",
                "Résumé de conduite familiale",
                "Détection d'incident & choc"
              ].map(item => (
                <li key={item} style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 14, color: "var(--lp-text)", lineHeight: 1.5 }}>
                  <Check size={16} color="var(--lp-text)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p style={{ fontSize: 13, color: "var(--lp-text-3)", marginTop: 24, fontStyle: "italic" }}>...et plus encore</p>
          </motion.div>

          {/* GOLD PLAN (HIGHLIGHTED) */}
          <motion.div variants={fadeUp} custom={2} initial="hidden" whileInView="show" viewport={{ once: true }}
            style={{
              background: cardBgGold,
              borderRadius: 24,
              padding: "36px 28px",
              border: `2px solid ${goldBorder}`,
              position: "relative",
              display: "flex",
              flexDirection: "column"
            }}>
            {/* Pill Badge */}
            <div style={{
              position: "absolute",
              top: -14,
              right: 20,
              background: "#F59E0B",
              color: "#000",
              fontSize: 11,
              fontWeight: 800,
              padding: "5px 14px",
              borderRadius: 20,
              letterSpacing: "0.02em"
            }}>
              Idéal pour les groupes
            </div>

            <h3 style={{ fontSize: 22, fontWeight: 800, color: isLight ? "#78350F" : "#FDE68A", marginBottom: 14 }}>Gold</h3>
            <p style={{ fontSize: 13, fontWeight: 700, color: isLight ? "#92400E" : "#FCD34D", marginBottom: 20 }}>Tout ce qui est dans Silver, plus :</p>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
              {[
                "30 jours d'historique de position",
                "Alertes de lieux illimitées",
                "Rapports individuels de déplacement",
                "Détection d'incident & choc",
                "Alertes d'aide SOS d'urgence"
              ].map(item => (
                <li key={item} style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 14, color: isLight ? "#451A03" : "#FEF3C7", lineHeight: 1.5 }}>
                  <Check size={16} color={isLight ? "#78350F" : "#FDE68A"} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p style={{ fontSize: 13, color: isLight ? "#92400E" : "#FCD34D", marginTop: 24, fontStyle: "italic" }}>...et plus encore</p>
          </motion.div>

        </div>

        {/* Action Button below Cards */}
        <div style={{ textAlign: "center", marginTop: 44 }}>
          <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={() => onOpenAuth("signup")}
            style={{
              padding: "14px 36px",
              borderRadius: 30,
              border: `2px solid ${isLight ? "#7C3AED" : "var(--lp-accent-l)"}`,
              background: "transparent",
              color: isLight ? "#7C3AED" : "var(--lp-accent-l)",
              fontSize: 15,
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
              transition: "all 0.2s"
            }}>
            Rejoindre maintenant
          </motion.button>
        </div>

      </div>
    </section>
  );
}

/* ─── Main LandingPage ───────────────────────────────────────────────────── */
export default function LandingPage({ onOpenAuth, prefillSession = "" }) {
  const { theme, toggle } = useTheme();
  const [lang, setLang] = useState(() => localStorage.getItem("rifqa-lang") || "fr");
  const [faqOpen, setFaqOpen] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [modalTab, setModalTab] = useState("signin");

  const t = TRANSLATIONS[lang] || TRANSLATIONS.fr;

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", fn, { passive:true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  function openAuth(tab = "signin") {
    if (onOpenAuth) { onOpenAuth(tab); return; }
    setModalTab(tab);
    setShowModal(true);
  }

  const isDark = theme === "dark";

  const features = [
    { icon:MapPin,        title:"GPS Temps Réel",           desc:"Chaque membre visible sur une carte interactive, actualisée toutes les 4 secondes." },
    { icon:Zap,           title:"Point RDV Automatique",    desc:"Un clic calcule le point de rencontre équidistant de tous — fini la négociation." },
    { icon:Radio,         title:"Radar de Proximité",       desc:"Vue radar d'urgence avec cap et distances en mètres pour retrouver vos amis dans la foule." },
    { icon:Shield,        title:"Vie Privée Totale",        desc:"Position partagée uniquement avec votre cercle. Aucune donnée conservée après fermeture." },
    { icon:MessageSquare, title:"Chat de Groupe Intégré",   desc:"Messages instantanés et alertes de statut directement depuis la carte." },
    { icon:Smartphone,    title:"Zéro Installation (PWA)",  desc:"Un simple lien suffit. Compatible iOS, Android, Desktop sans App Store." },
  ];

  const steps = [
    { num:"01", icon:Users,   title:"Créez votre Cercle",         desc:"10 secondes avec un pseudo ou compte. Aucune configuration complexe." },
    { num:"02", icon:Share2,  title:"Partagez le Lien / QR Code", desc:"Vos proches cliquent ou scannent et apparaissent sur votre carte en direct." },
    { num:"03", icon:Compass, title:"Localisez & Retrouvez-vous", desc:"Carte temps réel, radar, et point RDV optimal calculé automatiquement." },
  ];

  const faqs = [
    { q:"Comment inviter mes amis ?",             a:"Créez votre groupe, appuyez sur Inviter. Vous obtenez un lien unique et un QR Code. Vos amis rejoignent en un tap sans avoir besoin de compte." },
    { q:"RIFQA est-elle gratuite ?",              a:"Oui, 100% gratuite pour l'utilisation de base. Aucune publicité et aucune limite sur la carte en temps réel." },
    { q:"Un compte est-il obligatoire ?",         a:"Non. Le Mode Invité donne accès instantanément avec uniquement un prénom. Aucun email requis." },
    { q:"Compatible iOS et Android ?",            a:"Oui. RIFQA est une Progressive Web App optimisée pour tous les navigateurs mobiles et desktop." },
    { q:"Mes données GPS sont-elles sécurisées ?",a:"La position est partagée uniquement avec votre groupe, chiffrée via Firebase, et jamais conservée après la session." },
  ];

  /* Style shorthands */
  const sT = { fontSize:"clamp(26px,4vw,42px)", fontWeight:800, color:"var(--lp-text)", fontFamily:"'Space Grotesk',sans-serif", margin:"12px 0", letterSpacing:"-0.02em" };
  const sS = { fontSize:16, color:"var(--lp-text-2)", maxWidth:520, margin:"0 auto", lineHeight:1.7 };
  const ACCENT = "var(--lp-accent)";
  const maxW = { maxWidth:1160, margin:"0 auto", padding:"0 28px" };
  const sp = { padding:"88px 0" };

  return (
    <div style={{ minHeight:"100vh", width:"100%", background:"var(--lp-bg)", color:"var(--lp-text)", fontFamily:"'Inter','Plus Jakarta Sans',system-ui,sans-serif" }}>
      {/* Ambient glow (dark only) */}
      {isDark && <div style={{ position:"fixed", top:-200, left:"50%", transform:"translateX(-50%)", width:900, height:600, pointerEvents:"none", zIndex:0, background:"radial-gradient(circle, rgba(37,99,235,0.1) 0%, transparent 65%)", filter:"blur(80px)" }} />}

      {/* ── NAVBAR ─────────────────────────────────────────────────────── */}
      <motion.header initial={{ y:-14, opacity:0 }} animate={{ y:0, opacity:1 }} transition={{ duration:0.4 }}
        style={{ position:"sticky", top:0, zIndex:40, background: scrolled ? "var(--lp-header-bg)" : "transparent", backdropFilter: scrolled ? "blur(20px)" : "none", borderBottom: scrolled ? "1px solid var(--lp-border)" : "none", transition:"all 0.28s" }}>
        <div style={{ ...maxW, height:70, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          {/* Brand Name text only (no graphic icon) */}
          <RifqaLogo size={32} layout="horizontal" />

          <nav className="desktop-nav" style={{ display:"flex", gap:30, fontSize:14, fontWeight:500, color:"var(--lp-text-2)" }}>
            {[["#features", t.navFeatures],["#tourists","Voyages"],["#how-it-works", t.navHow],["#plans", t.navPlans],["#security", t.navSecurity],["#faq", t.navFaq]].map(([href,label]) => (
              <a key={href} href={href} style={{ color:"var(--lp-text-2)", textDecoration:"none", transition:"color 0.2s" }}
                onMouseEnter={e=>e.target.style.color="var(--lp-text)"}
                onMouseLeave={e=>e.target.style.color="var(--lp-text-2)"}>
                {label}
              </a>
            ))}
          </nav>

          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            {/* Language Selector */}
            <div style={{ display:"flex", alignItems:"center", gap:4, background:"var(--lp-bg-section)", border:"1px solid var(--lp-border-2)", borderRadius:10, padding:"4px 8px" }}>
              <Globe size={14} style={{ color:"var(--lp-text-3)" }} />
              <select value={lang} onChange={(e) => { setLang(e.target.value); localStorage.setItem("rifqa-lang", e.target.value); }}
                style={{ background:"transparent", border:"none", color:"var(--lp-text)", fontSize:12, fontWeight:700, outline:"none", cursor:"pointer" }}>
                {LANGUAGES.map(l => (
                  <option key={l.code} value={l.code} style={{ background:"var(--lp-bg-card-s)", color:"var(--lp-text)" }}>
                    {l.flag} {l.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <motion.button whileHover={{ scale:1.08 }} whileTap={{ scale:0.92 }}
              onClick={toggle}
              title={isDark ? "Mode clair" : "Mode sombre"}
              style={{ width:36, height:36, borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center", background:"var(--lp-bg-section)", border:"1px solid var(--lp-border-2)", color:"var(--lp-text-2)", cursor:"pointer", flexShrink:0 }}>
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </motion.button>

            <motion.button whileHover={{ scale:1.02 }} whileTap={{ scale:0.97 }}
              onClick={() => openAuth("signin")}
              className="sm-only"
              style={{ padding:"8px 18px", borderRadius:22, background:"transparent", border:"1px solid var(--lp-border-2)", color:"var(--lp-text-2)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
              {t.signin}
            </motion.button>
            <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
              onClick={() => openAuth("signup")}
              style={{ padding:"8px 20px", borderRadius:22, background:ACCENT, color:"#fff", fontSize:13, fontWeight:700, border:"none", cursor:"pointer", fontFamily:"inherit", boxShadow:"0 4px 18px rgba(37,99,235,0.4)" }}>
              {t.signup}
            </motion.button>
          </div>
        </div>
      </motion.header>

      {/* ── HERO ───────────────────────────────────────────────────────── */}
      <section style={{ position:"relative", zIndex:1, ...sp, paddingTop:70 }}>
        <div style={{ ...maxW, display:"grid", gridTemplateColumns:"1fr 1fr", gap:56, alignItems:"center" }} className="hero-grid">
          {/* Left */}
          <div>
            <motion.div variants={fadeUp} custom={0} initial="hidden" animate="show">
              <span style={{ display:"inline-flex", alignItems:"center", gap:7, padding:"6px 14px", borderRadius:20, background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", fontSize:12, fontWeight:600, color:"var(--lp-accent-l)" }}>
                <span style={{ width:6, height:6, borderRadius:"50%", background:"var(--lp-accent-l)", display:"inline-block" }} />
                Compagnon GPS pour vos Sorties & Événements
              </span>
            </motion.div>

            <motion.h1 variants={fadeUp} custom={1} initial="hidden" animate="show"
              style={{ fontSize:"clamp(34px,5vw,58px)", fontWeight:800, color:"var(--lp-text)", fontFamily:"'Space Grotesk',sans-serif", marginTop:18, marginBottom:18, lineHeight:1.08, letterSpacing:"-0.025em" }}>
              Ne vous perdez<br />
              <span style={{ color:"var(--lp-accent-l)" }}>plus jamais</span><br />
              dans la foule.
            </motion.h1>

            <motion.p variants={fadeUp} custom={2} initial="hidden" animate="show"
              style={{ fontSize:17, color:"var(--lp-text-2)", lineHeight:1.7, maxWidth:470, margin:"0 0 30px" }}>
              Suivez votre groupe en temps réel, trouvez le point de rendez-vous idéal et restez connectés — aux matchs, concerts et festivals.
            </motion.p>

            <motion.div variants={fadeUp} custom={3} initial="hidden" animate="show"
              style={{ display:"flex", flexWrap:"wrap", gap:12, marginBottom:28 }}>
              <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
                onClick={() => openAuth("signup")}
                style={{ display:"flex", alignItems:"center", gap:8, padding:"13px 24px", borderRadius:24, background:ACCENT, color:"#fff", fontSize:15, fontWeight:700, border:"none", cursor:"pointer", fontFamily:"inherit", boxShadow:"0 8px 26px rgba(37,99,235,0.35)" }}>
                {t.heroStart} <ArrowRight size={16} />
              </motion.button>
              <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
                onClick={() => openAuth("signin")}
                style={{ display:"flex", alignItems:"center", gap:8, padding:"13px 24px", borderRadius:24, background:"var(--lp-bg-card)", border:"1px solid var(--lp-border-2)", color:"var(--lp-text-2)", fontSize:15, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
                {t.signin}
              </motion.button>
            </motion.div>

            <motion.div variants={fadeUp} custom={4} initial="hidden" animate="show"
              style={{ display:"flex", flexWrap:"wrap", gap:18, fontSize:12, fontWeight:500, color:"var(--lp-text-2)" }}>
              {[[CheckCircle2,"#10B981","Partage sécurisé"],[Shield,"var(--lp-accent-l)","Données chiffrées"],[Smartphone,"#8B5CF6","Aucune installation"],[Zap,"#F59E0B","< 4s mise à jour"]].map(([Icon,col,label]) => (
                <span key={label} style={{ display:"flex", alignItems:"center", gap:5 }}>
                  <Icon size={13} color={col} /> {label}
                </span>
              ))}
            </motion.div>
          </div>

          {/* Right — App Card */}
          <motion.div id="demo" variants={fadeUp} custom={2} initial="hidden" animate="show">
            <div style={{ borderRadius:26, border:"1px solid var(--lp-border-2)", background:"var(--lp-bg-card)", backdropFilter:"blur(24px)", padding:22, boxShadow:"0 20px 60px rgba(0,0,0,0.08)" }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16, paddingBottom:14, borderBottom:"1px solid var(--lp-border)" }}>
                <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                  <div style={{ width:9, height:9, borderRadius:"50%", background:"#10B981", boxShadow:"0 0 7px rgba(16,185,129,0.5)" }} />
                  <div>
                    <div style={{ fontSize:10, color:"var(--lp-text-2)", fontWeight:600, letterSpacing:"0.04em" }}>GROUPE EN DIRECT</div>
                    <div style={{ fontSize:14, fontWeight:800, color:"var(--lp-text)" }}>FAN-ZONE-2026</div>
                  </div>
                </div>
                <span style={{ fontSize:11, fontWeight:700, color:"var(--lp-accent-l)", background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", padding:"4px 12px", borderRadius:20 }}>4 actifs</span>
              </div>
              <RadarWidget />
              <div style={{ marginTop:14, display:"flex", alignItems:"center", gap:12, padding:"12px 15px", borderRadius:14, border:"1px solid rgba(245,158,11,0.25)", background:"rgba(245,158,11,0.06)" }}>
                <div style={{ width:34, height:34, borderRadius:9, background:"rgba(245,158,11,0.12)", border:"1px solid rgba(245,158,11,0.25)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  <Navigation size={16} color="#F59E0B" />
                </div>
                <div>
                  <div style={{ fontSize:10, fontWeight:800, color:"#F59E0B", letterSpacing:"0.05em", marginBottom:2 }}>RENDEZ-VOUS ACTIF</div>
                  <div style={{ fontSize:13, fontWeight:700, color:"var(--lp-text)" }}>Porte 4 — Stade Moulay Abdallah</div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── STATS STRIP ─────────────────────────────────────────────────── */}
      <section style={{ background:"var(--lp-bg-section)", borderTop:"1px solid var(--lp-border)", borderBottom:"1px solid var(--lp-border)" }}>
        <div style={{ ...maxW, padding:"52px 28px", display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:20, textAlign:"center" }}>
          {[["< 4s","Latence GPS","Sync continue"],["100%","En direct","Temps réel"],["0","Données conservées","Sessions éphémères"],["1 clic","Point RDV","Calcul barycentrique"]].map(([v,l,s],i) => (
            <motion.div key={l} variants={fadeUp} custom={i*0.08} initial="hidden" whileInView="show" viewport={{ once:true }} style={{ display:"flex", flexDirection:"column", alignItems:"center" }}>
              <span style={{ fontSize:"clamp(26px,3.2vw,40px)", fontWeight:800, color:"var(--lp-text)", fontFamily:"'Space Grotesk',sans-serif", letterSpacing:"-0.02em" }}>{v}</span>
              <span style={{ fontSize:13, fontWeight:700, color:"var(--lp-text-2)", marginTop:4 }}>{l}</span>
              <span style={{ fontSize:11, color:"var(--lp-text-2)", opacity:0.8, marginTop:2 }}>{s}</span>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── TOURIST & TRAVELER FEATURE BANNER (User Image Showcase) ───────── */}
      <section id="tourists" style={{ padding:"80px 0", background:"var(--lp-bg)", borderBottom:"1px solid var(--lp-border)", position:"relative" }}>
        <div style={{ ...maxW, textAlign:"center" }}>
          <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"6px 14px", borderRadius:20, background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", fontSize:12, fontWeight:700, color:"var(--lp-accent-l)", marginBottom:14 }}>
            🌍 Conçu pour les Touristes & Groupes en Voyage
          </span>
          <h2 style={{ fontSize:"clamp(28px, 4vw, 44px)", fontWeight:900, color:"var(--lp-text)", fontFamily:"'Space Grotesk', sans-serif", letterSpacing:"-0.025em", marginBottom:16 }}>
            Fini les tracas dans les médinas et ruelles inconnues
          </h2>
          <p style={{ fontSize:16, color:"var(--lp-text-2)", maxWidth:650, margin:"0 auto 40px", lineHeight:1.65 }}>
            Que vous visitiez Marrakech, Casablanca ou n'importe quelle destination touristique, retrouvez instantanément vos amis sans dépendre d'adresses complexes.
          </p>

          <motion.div variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once:true }}
            style={{ borderRadius:28, border:"1px solid var(--lp-border-2)", overflow:"hidden", boxShadow:"0 20px 50px rgba(0,0,0,0.12)", background:"var(--lp-bg-card-s)" }}>
            <img
              src="/tourist-bg.png"
              alt="Tourists exploring Medina and historical sites with RIFQA"
              style={{ width:"100%", height:"auto", display:"block", maxHeight:520, objectFit:"cover" }}
            />
          </motion.div>
        </div>
      </section>

      {/* ── HOW IT WORKS ────────────────────────────────────────────────── */}
      <section id="how-it-works" style={{ ...sp }}>
        <div style={maxW}>
          <div style={{ textAlign:"center", marginBottom:50 }}>
            <span style={{ display:"inline-block", fontSize:11, fontWeight:700, color:"var(--lp-accent-l)", background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", padding:"5px 14px", borderRadius:20, letterSpacing:"0.06em", marginBottom:14 }}>SIMPLE</span>
            <motion.h2 variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once:true }} style={sT}>Comment fonctionne RIFQA ?</motion.h2>
            <motion.p variants={fadeUp} custom={1} initial="hidden" whileInView="show" viewport={{ once:true }} style={sS}>Rejoignez vos proches en 3 étapes — sans friction, sans configuration.</motion.p>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:20 }} className="steps-grid">
            {steps.map((s,i) => <StepCard key={s.num} {...s} delay={i*0.08} />)}
          </div>
        </div>
      </section>

      {/* ── FEATURES ────────────────────────────────────────────────────── */}
      <section id="features" style={{ ...sp, background:"var(--lp-bg-section)", borderTop:"1px solid var(--lp-border)" }}>
        <div style={maxW}>
          <div style={{ textAlign:"center", marginBottom:50 }}>
            <span style={{ display:"inline-block", fontSize:11, fontWeight:700, color:"var(--lp-accent-l)", background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", padding:"5px 14px", borderRadius:20, letterSpacing:"0.06em", marginBottom:14 }}>FONCTIONNALITÉS</span>
            <motion.h2 variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once:true }} style={sT}>Tout ce dont votre groupe a besoin</motion.h2>
            <motion.p variants={fadeUp} custom={1} initial="hidden" whileInView="show" viewport={{ once:true }} style={sS}>Conçu pour les matchs, concerts, festivals et toutes vos sorties.</motion.p>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:18 }} className="features-grid">
            {features.map((f,i) => <FeatureCard key={f.title} {...f} delay={i*0.07} />)}
          </div>
        </div>
      </section>

      {/* ── PLANS SECTION (LIFE360 PHOTO REPLICA) ─────────────────────── */}
      <PlansSection onOpenAuth={openAuth} theme={theme} />

      {/* ── SECURITY ────────────────────────────────────────────────────── */}
      <section id="security" style={{ ...sp, background:"var(--lp-bg-section)", borderTop:"1px solid var(--lp-border)" }}>
        <div style={maxW}>
          <motion.div variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once:true }}
            style={{ borderRadius:26, border:"1px solid var(--lp-border-2)", padding:"52px 48px", display:"grid", gridTemplateColumns:"1fr 1fr", gap:52, alignItems:"center", background:"var(--lp-bg-card)" }}
            className="security-grid">
            <div>
              <span style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:11, fontWeight:700, color:"var(--lp-accent-l)", background:"rgba(37,99,235,0.08)", border:"1px solid rgba(37,99,235,0.2)", padding:"5px 14px", borderRadius:20, letterSpacing:"0.06em", marginBottom:18 }}>
                <Shield size={12} /> CONFIDENTIALITÉ
              </span>
              <h2 style={{ ...sT, textAlign:"left", margin:"0 0 14px" }}>Vos données vous appartiennent. Toujours.</h2>
              <p style={{ fontSize:15, color:"var(--lp-text-2)", lineHeight:1.7, marginBottom:24 }}>
                RIFQA est conçu en mode <strong style={{ color:"var(--lp-text)" }}>Privacy-First</strong>. Position chiffrée en transit, partagée uniquement avec votre groupe, jamais stockée.
              </p>
              <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                {["Zéro tracking en arrière-plan dès la fermeture.","Chiffrement Firebase — transmission totalement sécurisée.","Sessions éphémères : données détruites automatiquement."].map(item => (
                  <div key={item} style={{ display:"flex", alignItems:"flex-start", gap:10, fontSize:14, color:"var(--lp-text-2)" }}>
                    <CheckCircle2 size={15} color="#10B981" style={{ flexShrink:0, marginTop:2 }} /> <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"36px 20px", borderRadius:18, border:"1px solid var(--lp-border)", background:"var(--lp-bg-section)" }}>
              <RifqaLogo size={36} layout="horizontal" />
              <p style={{ marginTop:14, fontSize:11, color:"var(--lp-text-2)", textAlign:"center", fontWeight:600, letterSpacing:"0.06em" }}>RIFQA COMPANIONS • رفقاء</p>
              <div style={{ marginTop:14, display:"flex", alignItems:"center", gap:6, padding:"6px 14px", borderRadius:20, background:"rgba(16,185,129,0.08)", border:"1px solid rgba(16,185,129,0.2)" }}>
                <Lock size={13} color="#10B981" />
                <span style={{ fontSize:12, fontWeight:700, color:"#10B981" }}>Connexion SSL / TLS Chiffrée</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── FAQ ─────────────────────────────────────────────────────────── */}
      <section id="faq" style={{ ...sp }}>
        <div style={{ maxWidth:700, margin:"0 auto", padding:"0 28px" }}>
          <div style={{ textAlign:"center", marginBottom:46 }}>
            <motion.h2 variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once:true }} style={sT}>Questions Fréquentes</motion.h2>
            <motion.p variants={fadeUp} custom={1} initial="hidden" whileInView="show" viewport={{ once:true }} style={{ ...sS, maxWidth:380 }}>Tout ce que vous devez savoir.</motion.p>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
            {faqs.map((item,i) => (
              <motion.div key={i} variants={fadeUp} custom={i*0.05} initial="hidden" whileInView="show" viewport={{ once:true }}>
                <FAQItem q={item.q} a={item.a} open={faqOpen===i} onToggle={() => setFaqOpen(faqOpen===i ? null : i)} />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA BOTTOM ──────────────────────────────────────────────────── */}
      <section style={{ ...sp, background:"var(--lp-bg-section)", borderTop:"1px solid var(--lp-border)" }}>
        <div style={{ maxWidth:800, margin:"0 auto", padding:"0 28px", textAlign:"center" }}>
          <motion.div variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once:true }}
            style={{ borderRadius:26, padding:"56px 40px", border:"1px solid var(--lp-border-2)", background:"var(--lp-bg-card)" }}>
            <h2 style={{ ...sT, fontSize:"clamp(24px,3.8vw,38px)", marginBottom:14 }}>Prêt à ne plus vous perdre ?</h2>
            <p style={{ fontSize:16, color:"var(--lp-text-2)", marginBottom:32, lineHeight:1.7 }}>Rejoignez votre groupe en quelques secondes.<br />Aucune installation requise.</p>
            <div style={{ display:"flex", justifyContent:"center", flexWrap:"wrap", gap:12 }}>
              <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
                onClick={() => openAuth("signup")}
                style={{ display:"flex", alignItems:"center", gap:8, padding:"13px 26px", borderRadius:22, background:ACCENT, color:"#fff", fontSize:15, fontWeight:700, border:"none", cursor:"pointer", fontFamily:"inherit", boxShadow:"0 8px 26px rgba(37,99,235,0.35)" }}>
                Créer un compte <ArrowRight size={16} />
              </motion.button>
              <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
                onClick={() => openAuth("signin")}
                style={{ display:"flex", alignItems:"center", gap:8, padding:"13px 26px", borderRadius:22, background:"transparent", border:"1px solid var(--lp-border-2)", color:"var(--lp-text-2)", fontSize:15, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
                Se connecter
              </motion.button>
            </div>
            <p style={{ marginTop:18, fontSize:13, color:"var(--lp-text-2)" }}>
              Pas de compte ?{" "}
              <button onClick={() => openAuth("guest")} style={{ background:"none", border:"none", color:"var(--lp-accent-l)", fontWeight:600, cursor:"pointer", fontSize:13, fontFamily:"inherit" }}>
                Continuer en mode invité →
              </button>
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── FOOTER ──────────────────────────────────────────────────────── */}
      <footer style={{ borderTop:"1px solid var(--lp-border)", background:"var(--lp-bg-footer)" }}>
        <div style={{ ...maxW, padding:"32px 28px", display:"flex", flexWrap:"wrap", alignItems:"center", justifyContent:"space-between", gap:18 }}>
          <RifqaLogo size={28} layout="horizontal" />
          <div style={{ display:"flex", flexWrap:"wrap", gap:24, fontSize:13, fontWeight:500, color:"var(--lp-text-2)" }}>
            {[["#features","Fonctionnalités"],["#how-it-works","Comment ça marche"],["#plans","Offres"],["#security","Sécurité"],["#faq","FAQ"]].map(([href,label]) => (
              <a key={href} href={href} style={{ color:"var(--lp-text-2)", textDecoration:"none" }}
                onMouseEnter={e=>e.target.style.color="var(--lp-text)"}
                onMouseLeave={e=>e.target.style.color="var(--lp-text-2)"}>
                {label}
              </a>
            ))}
          </div>
          <p style={{ fontSize:12, color:"var(--lp-text-2)", margin:0 }}>© {new Date().getFullYear()} RIFQA COMPANIONS رفقاء</p>
        </div>
      </footer>

      {/* ── AUTH MODAL (in-page fallback) ───────────────────────────────── */}
      <AnimatePresence>
        {showModal && (
          <AuthModal defaultTab={modalTab} onClose={() => setShowModal(false)} onJoin={s => { setShowModal(false); if(onOpenAuth) onOpenAuth(modalTab); }} prefillSession={prefillSession} />
        )}
      </AnimatePresence>
    </div>
  );
}
