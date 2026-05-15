import { Link } from "wouter";
import { useEffect, useCallback, useState } from "react";
import paragonSplashLogo from "@assets/Paragon-Horizontal-RGB-Full-Color@2x_1777660655213.png";

function SplashScreen({ onComplete }: { onComplete: () => void }) {
  const [phase, setPhase] = useState<"enter" | "hold" | "exit">("enter");

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("hold"), 100);
    const t2 = setTimeout(() => setPhase("exit"), 1600);
    const t3 = setTimeout(() => {
      sessionStorage.setItem("paragon_splash_seen", "1");
      onComplete();
    }, 2200);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onComplete]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{
        backgroundColor: "#FFFFFF",
        transition: "transform 600ms cubic-bezier(0.4, 0, 0.2, 1), opacity 600ms cubic-bezier(0.4, 0, 0.2, 1)",
        transform: phase === "exit" ? "translateY(-100%)" : "translateY(0)",
        opacity: phase === "exit" ? 0 : 1,
      }}
    >
      <div
        style={{
          transition: "opacity 800ms ease, transform 800ms cubic-bezier(0.22, 1, 0.36, 1)",
          opacity: phase === "enter" ? 0 : 1,
          transform: phase === "enter" ? "scale(0.92)" : "scale(1)",
        }}
      >
        <img src={paragonSplashLogo} alt="Paragon" className="h-14 md:h-20" />
      </div>
    </div>
  );
}

type ModalKind = "access" | "demo";

function RequestModal({ kind, onClose }: { kind: ModalKind; onClose: () => void }) {
  const [success, setSuccess] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", agency: "", size: "" });

  const title = kind === "demo" ? "Request a demo" : "Request access";
  const sub = kind === "demo"
    ? "See Paragon OS in action. We'll book a 30-minute walkthrough with your team."
    : "We're onboarding licensed benefits brokers in waves. Tell us about your book and we'll be in touch.";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSuccess(true);
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-5"
      style={{ background: "rgba(11,18,32,0.6)", backdropFilter: "blur(4px)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative bg-white rounded-2xl w-full max-w-[460px]" style={{ padding: "36px 36px 32px", boxShadow: "0 30px 80px -20px rgba(0,0,0,0.4)" }}>
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-md flex items-center justify-center text-[#9CA3AF] text-lg hover:bg-[#F8F9FB] hover:text-[#0B1220] transition-colors"
          aria-label="Close"
        >×</button>

        {success ? (
          <div className="text-center py-3">
            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[#DCFCE7] text-[#166534] flex items-center justify-center text-2xl">✓</div>
            <h3 className="text-xl font-medium mb-2" style={{ fontFamily: "'Red Hat Display', sans-serif", letterSpacing: "-0.025em" }}>Thanks — you're on the list.</h3>
            <p className="text-[#6B7280] text-sm mb-4">We'll reach out within two business days.</p>
            <button onClick={onClose} className="btn-ghost-dark-inline px-4 py-2 rounded-lg border border-[#E5E7EB] text-[#0B1220] text-sm font-medium hover:bg-[#FAFAFA] transition-colors">Close</button>
          </div>
        ) : (
          <>
            <h3 className="text-[22px] font-medium mb-1.5" style={{ fontFamily: "'Red Hat Display', sans-serif", letterSpacing: "-0.025em" }}>{title}</h3>
            <p className="text-[#6B7280] text-sm mb-5">{sub}</p>
            <form onSubmit={handleSubmit}>
              {[
                { id: "name", label: "Full name", type: "text", autoComplete: "name" },
                { id: "email", label: "Work email", type: "email", autoComplete: "email" },
                { id: "agency", label: "Agency", type: "text", autoComplete: "organization" },
              ].map(f => (
                <div key={f.id} className="mb-3.5">
                  <label className="block text-xs font-medium text-[#0B1220] mb-1.5">{f.label}</label>
                  <input
                    type={f.type}
                    autoComplete={f.autoComplete}
                    required
                    value={form[f.id as keyof typeof form]}
                    onChange={e => setForm(p => ({ ...p, [f.id]: e.target.value }))}
                    className="w-full px-3 py-2.5 text-sm border border-[#E5E7EB] rounded-lg bg-white text-[#0B1220] outline-none transition-all"
                    style={{ fontFamily: "inherit" }}
                    onFocus={e => { e.target.style.borderColor = "#5333FC"; e.target.style.boxShadow = "0 0 0 3px rgba(83,51,252,0.12)"; }}
                    onBlur={e => { e.target.style.borderColor = "#E5E7EB"; e.target.style.boxShadow = "none"; }}
                  />
                </div>
              ))}
              <div className="mb-3.5">
                <label className="block text-xs font-medium text-[#0B1220] mb-1.5">Book size</label>
                <select
                  required
                  value={form.size}
                  onChange={e => setForm(p => ({ ...p, size: e.target.value }))}
                  className="w-full px-3 py-2.5 text-sm border border-[#E5E7EB] rounded-lg bg-white text-[#0B1220] outline-none"
                  style={{ fontFamily: "inherit" }}
                  onFocus={e => { e.target.style.borderColor = "#5333FC"; e.target.style.boxShadow = "0 0 0 3px rgba(83,51,252,0.12)"; }}
                  onBlur={e => { e.target.style.borderColor = "#E5E7EB"; e.target.style.boxShadow = "none"; }}
                >
                  <option value="">Select…</option>
                  <option>Under 25 groups</option>
                  <option>25–100 groups</option>
                  <option>100–500 groups</option>
                  <option>500+ groups</option>
                </select>
              </div>
              <div className="flex gap-2.5 mt-2">
                <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-lg border border-[#E5E7EB] text-[#0B1220] text-sm font-medium hover:bg-[#FAFAFA] transition-colors">Cancel</button>
                <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#5333FC] text-white text-sm font-medium hover:bg-[#4527E0] transition-colors">Submit</button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default function Landing() {
  const [showSplash, setShowSplash] = useState(() => !sessionStorage.getItem("paragon_splash_seen"));
  const dismissSplash = useCallback(() => setShowSplash(false), []);
  const [modal, setModal] = useState<ModalKind | null>(null);

  function openModal(kind: ModalKind, e?: React.MouseEvent) {
    e?.preventDefault();
    setModal(kind);
  }

  return (
    <div style={{ fontFamily: "'Red Hat Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", fontSize: 15, lineHeight: 1.6, color: "#0B1220", background: "#F8F9FB", WebkitFontSmoothing: "antialiased" }}>
      {showSplash && <SplashScreen onComplete={dismissSplash} />}
      {modal && <RequestModal kind={modal} onClose={() => setModal(null)} />}

      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes splash-pulse { 0%,100% { opacity:.3; transform:scale(.8); } 50% { opacity:1; transform:scale(1); } }
        .landing-btn { display:inline-flex; align-items:center; gap:6px; padding:11px 20px; font-size:14px; font-weight:500; border-radius:8px; transition:transform .08s ease,background .15s ease,opacity .15s ease; white-space:nowrap; cursor:pointer; border:none; font-family:inherit; }
        .landing-btn:active { transform:translateY(1px); }
        .btn-primary { background:#5333FC; color:#fff; }
        .btn-primary:hover { background:#4527E0; }
        .btn-ghost-light { background:transparent; color:#fff; border:1px solid rgba(255,255,255,.2); }
        .btn-ghost-light:hover { background:rgba(255,255,255,.06); }
        .btn-sm { padding:8px 14px; font-size:13px; }
        .nav-link { color:rgba(255,255,255,.65); font-size:14px; transition:color .15s; text-decoration:none; }
        .nav-link:hover { color:#fff; }
        .cap-grid { display:grid; grid-template-columns:repeat(3,1fr); border-top:1px solid #E5E7EB; border-left:1px solid #E5E7EB; }
        @media(max-width:900px){ .cap-grid { grid-template-columns:repeat(2,1fr); } }
        @media(max-width:600px){ .cap-grid { grid-template-columns:1fr; } }
        .step-num::before { content:''; width:6px; height:6px; background:#5333FC; display:inline-block; }
        .portal-anim { animation: rise .7s ease-out .15s both; }
        .kpi-grid { display:grid; grid-template-columns:repeat(6,1fr); }
        @media(max-width:900px){ .kpi-grid { grid-template-columns:repeat(3,1fr); } }
        .panel-grid { display:grid; grid-template-columns:1.7fr 1fr; gap:12px; }
        @media(max-width:900px){ .panel-grid { grid-template-columns:1fr; } }
        .testi-grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-top:40px; }
        @media(max-width:800px){ .testi-grid { grid-template-columns:1fr; } }
        .steps { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-top:48px; }
        @media(max-width:800px){ .steps { grid-template-columns:1fr; } }
        .portal-body { display:grid; grid-template-columns:200px 1fr; }
        @media(max-width:720px){ .portal-body { grid-template-columns:1fr; } .portal-side-hide { display:none; } }
        .foot-inner { display:grid; grid-template-columns:1fr 1fr 1fr; align-items:center; gap:24px; }
        @media(max-width:720px){ .foot-inner { grid-template-columns:1fr; text-align:center; } }
        .hero-h1 { color:#fff; font-size:56px; line-height:1.05; max-width:720px; margin-bottom:20px; font-weight:500; letter-spacing:-0.025em; }
        @media(max-width:720px){ .hero-h1 { font-size:36px; } }
        .section-h2 { font-size:36px; line-height:1.15; max-width:700px; font-weight:500; letter-spacing:-0.025em; }
        @media(max-width:720px){ .section-h2 { font-size:28px; } }
        .final-h2 { font-size:40px; font-weight:500; letter-spacing:-0.025em; max-width:640px; margin:0 auto 14px; }
        @media(max-width:720px){ .final-h2 { font-size:28px; } }
      `}</style>

      {/* NAV */}
      <nav style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, padding: "22px 0" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <a href="#" style={{ display: "flex", alignItems: "baseline", gap: 6, textDecoration: "none" }}>
            <span style={{ color: "#fff", fontSize: 17, fontWeight: 500, letterSpacing: "-0.01em" }}>Paragon</span>
            <span style={{ color: "rgba(255,255,255,.45)", fontSize: 9, fontWeight: 500, letterSpacing: "0.18em" }}>PARTNERS</span>
          </a>
          <div style={{ display: "flex", gap: 28, alignItems: "center" }}>
            <a href="#features" className="nav-link" style={{ display: "none" }}>Features</a>
            <a href="#features" className="nav-link" style={{ }}>Features</a>
            <a href="#how" className="nav-link">How it works</a>
            <a href="#about" className="nav-link">About</a>
            <Link href="/sign-in" className="nav-link">Sign in</Link>
            <button className="landing-btn btn-primary btn-sm" onClick={(e) => openModal("access", e)}>Request access</button>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <header style={{ background: "#0B1220", padding: "130px 0 80px", position: "relative", overflow: "hidden" }}>
        <div style={{
          position: "absolute", pointerEvents: "none",
          inset: 0, height: 600,
          background: "radial-gradient(ellipse at 30% 30%, rgba(83,51,252,0.18), transparent 60%), radial-gradient(ellipse at 70% 20%, rgba(83,51,252,0.10), transparent 55%)",
          filter: "blur(20px)",
        }} />
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", position: "relative" }}>
          {/* Pill */}
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(83,51,252,0.12)", border: "1px solid rgba(83,51,252,0.35)", padding: "5px 12px", borderRadius: 999, marginBottom: 22 }}>
            <span style={{ width: 6, height: 6, background: "#5333FC", borderRadius: "50%", display: "inline-block" }} />
            <span style={{ color: "rgba(255,255,255,.85)", fontSize: 11, letterSpacing: "0.04em", textTransform: "uppercase" }}>Private beta · Q2 2026</span>
          </div>

          <h1 className="hero-h1">The operating system for modern benefits brokers.</h1>
          <p style={{ color: "rgba(255,255,255,.65)", fontSize: 17, lineHeight: 1.55, maxWidth: 580, marginBottom: 32, margin: "0 0 32px" }}>
            AI-powered plan analysis, quote comparison, and client management — purpose-built for broker teams managing dozens of employer clients and carrier relationships.
          </p>

          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 28, flexWrap: "wrap" }}>
            <button className="landing-btn btn-primary" onClick={(e) => openModal("demo", e)}>Request demo</button>
            <a href="#how" className="landing-btn btn-ghost-light" style={{ textDecoration: "none" }}>See how it works →</a>
          </div>

          <div style={{ display: "flex", gap: 22, flexWrap: "wrap", color: "rgba(255,255,255,.5)", fontSize: 13, marginBottom: 56 }}>
            <span><strong style={{ color: "rgba(255,255,255,.9)", fontWeight: 500 }}>420K</strong> lives managed</span>
            <span style={{ opacity: 0.4 }}>·</span>
            <span><strong style={{ color: "rgba(255,255,255,.9)", fontWeight: 500 }}>312</strong> brokers on platform</span>
            <span style={{ opacity: 0.4 }}>·</span>
            <span><strong style={{ color: "rgba(255,255,255,.9)", fontWeight: 500 }}>SOC 2</strong> certified</span>
          </div>

          {/* PORTAL MOCKUP */}
          <div className="portal-anim" style={{ background: "#fff", borderRadius: 12, overflow: "hidden", boxShadow: "0 30px 60px -20px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.06)" }} aria-label="Paragon OS dashboard preview">
            {/* Chrome bar */}
            <div style={{ background: "#FAFAFA", padding: "11px 16px", display: "flex", alignItems: "center", gap: 10, borderBottom: "1px solid #E5E7EB" }}>
              <div style={{ display: "flex", gap: 7 }}>
                {["#D1D5DB","#D1D5DB","#D1D5DB"].map((c, i) => <span key={i} style={{ width: 11, height: 11, background: c, borderRadius: "50%", display: "inline-block" }} />)}
              </div>
              <div style={{ flex: 1, textAlign: "center", fontSize: 12, color: "#9CA3AF" }}>app.paragonpartners.com</div>
            </div>

            <div className="portal-body">
              {/* Sidebar */}
              <aside className="portal-side-hide" style={{ background: "#0B1220", padding: "18px 12px", minHeight: 460 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 5, padding: "0 8px", marginBottom: 22 }}>
                  <span style={{ color: "#fff", fontSize: 15, fontWeight: 500, letterSpacing: "-0.01em" }}>Paragon</span>
                  <span style={{ color: "rgba(255,255,255,.45)", fontSize: 8, fontWeight: 500, letterSpacing: "0.18em" }}>PARTNERS</span>
                </div>

                <NavSection label="OVERVIEW" />
                <NavItem label="Dashboard" active icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>} />
                <NavItem label="Groups" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14 20c0-2.5 1.5-4.5 4-4.5s3.5 2 3.5 4"/></svg>} />
                <NavItem label="Renewals" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>} />
                <NavItem label="RFP management" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13h6M9 17h4"/></svg>} />
                <NavItem label="Plan analysis" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/></svg>} />
                <NavItem label="Benefit guides" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M4 17a3 3 0 0 1 3-3h12"/></svg>} />
                <NavItem label="AI assistant" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M12 2a5 5 0 0 1 5 5v3a5 5 0 0 1-10 0V7a5 5 0 0 1 5-5zM5 11v0a7 7 0 0 0 14 0M12 18v3"/></svg>} />

                <NavSection label="OPERATIONS" />
                <NavItem label="Membership audit" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M9 11l3 3 7-7"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>} />
                <NavItem label="Commissions" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>} />
                <NavItem label="Carrier info" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><circle cx="12" cy="12" r="9"/><path d="M12 8v5l3 2"/></svg>} />
                <NavItem label="Time tracking" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>} />
              </aside>

              {/* Main dashboard */}
              <main style={{ padding: "22px 24px", background: "#F8F9FB" }}>
                <h2 style={{ fontSize: 26, fontWeight: 500, color: "#0B1220", marginBottom: 2, letterSpacing: "-0.025em" }}>Good morning</h2>
                <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 18 }}>Paragon OS</div>

                {/* KPI row */}
                <div className="kpi-grid" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 10, marginBottom: 16, overflow: "hidden" }}>
                  {[
                    { label: "TOTAL BOOK", value: "$38.6M" },
                    { label: "ACTIVE GROUPS", value: "15" },
                    { label: "RENEWALS 30D", value: "3" },
                    { label: "OPEN RFPS", value: "3" },
                    { label: "COMM YTD", value: "$203K" },
                    { label: "OPEN ACTIONS", value: "7" },
                  ].map((kpi, i, arr) => (
                    <div key={kpi.label} style={{ padding: "12px 14px", borderRight: i < arr.length - 1 ? "1px solid #E5E7EB" : "none" }}>
                      <div style={{ fontSize: 9, color: "#9CA3AF", letterSpacing: "0.08em", marginBottom: 4 }}>{kpi.label}</div>
                      <div style={{ fontSize: 18, fontWeight: 500, color: "#0B1220" }}>{kpi.value}</div>
                    </div>
                  ))}
                </div>

                {/* Panels */}
                <div className="panel-grid">
                  {/* Carrier performance */}
                  <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 10, padding: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: "#0B1220", marginBottom: 1 }}>Carrier performance</div>
                    <div style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 12 }}>Win rates and volume by carrier</div>
                    <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                      <thead>
                        <tr>
                          {["CARRIER", "WON", "PREMIUM", "HIT RATIO"].map((h, i) => (
                            <th key={h} style={{ color: "#9CA3AF", fontWeight: 500, letterSpacing: "0.06em", padding: "0 0 8px", fontSize: 9, textAlign: i > 0 && i < 3 ? "right" : "left" }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { tag: "UH", tagCls: { bg: "#DBEAFE", color: "#1E40AF" }, name: "UHC", won: 7, premium: "$12.3M", ratio: 100, green: true },
                          { tag: "AE", tagCls: { bg: "#FEE2E2", color: "#B91C1C" }, name: "Aetna", won: 3, premium: "$7.3M", ratio: 60, green: false },
                          { tag: "CG", tagCls: { bg: "#DCFCE7", color: "#166534" }, name: "Cigna", won: 3, premium: "$9.8M", ratio: 75, green: false },
                          { tag: "BC", tagCls: { bg: "#E0F2FE", color: "#075985" }, name: "BCBSAZ", won: 2, premium: "$5.1M", ratio: 50, green: false },
                        ].map(r => (
                          <tr key={r.name} style={{ borderTop: "1px solid #F1F2F4" }}>
                            <td style={{ padding: "9px 0", color: "#0B1220" }}>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                                <span style={{ display: "inline-flex", width: 20, height: 20, borderRadius: 4, alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 500, background: r.tagCls.bg, color: r.tagCls.color }}>{r.tag}</span>
                                {r.name}
                              </span>
                            </td>
                            <td style={{ padding: "9px 0", textAlign: "right", color: "#0B1220" }}>{r.won}</td>
                            <td style={{ padding: "9px 0", textAlign: "right", color: "#0B1220" }}>{r.premium}</td>
                            <td style={{ padding: "9px 0" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ fontSize: 12, fontWeight: 500, minWidth: 32, color: r.green ? "#0F6E56" : "#0B1220" }}>{r.ratio}%</span>
                                <span style={{ flex: 1, height: 5, borderRadius: 3, overflow: "hidden", maxWidth: 90, background: "#F1F2F4" }}>
                                  <span style={{ display: "block", height: "100%", width: `${r.ratio}%`, background: r.green ? "#10B981" : "#94A3B8" }} />
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Alerts */}
                  <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 10, padding: 16 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 1 }}>
                      <span style={{ color: "#DC2626", fontSize: 13 }}>⊘</span>
                      <span style={{ fontSize: 13, fontWeight: 500, color: "#0B1220" }}>Attention required</span>
                    </div>
                    <div style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 12 }}>Prioritized items needing review</div>
                    {[
                      { text: "Missing Feb commission — Cigna / NovaTech ($5,200 expected)", warn: false },
                      { text: "Missing Q4 statement — Aetna / Acme Corp ($8,400 expected)", warn: false },
                      { text: "Renewal at risk — Meridian Health, 14 days out", warn: true },
                    ].map((a, i) => (
                      <div key={i} style={{ border: `1px solid ${a.warn ? "#FEF3C7" : "#FEE2E2"}`, background: a.warn ? "#FFFBEB" : "#FEF2F2", borderRadius: 7, padding: "10px 12px", marginBottom: 7, display: "flex", gap: 8, fontSize: 12, lineHeight: 1.45 }}>
                        <span style={{ width: 6, height: 6, background: a.warn ? "#D97706" : "#DC2626", borderRadius: "50%", marginTop: 5, flexShrink: 0, display: "inline-block" }} />
                        <span>{a.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </main>
            </div>
          </div>
        </div>
      </header>

      {/* CAPABILITIES */}
      <section id="features" style={{ padding: "88px 0", background: "#fff" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9CA3AF", marginBottom: 12, textTransform: "uppercase" }}>Capabilities</div>
          <h2 className="section-h2">
            Everything a benefits broker needs.{" "}
            <span style={{ color: "#9CA3AF", display: "block" }}>Nothing they don't.</span>
          </h2>

          <div className="cap-grid" style={{ marginTop: 40 }}>
            {[
              {
                icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>,
                title: "AI plan analysis",
                desc: "Upload any carrier proposal and get a structured summary, flags, and recommendation in seconds.",
              },
              {
                icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="18" rx="1"/><rect x="14" y="3" width="7" height="18" rx="1"/></svg>,
                title: "Quote comparison",
                desc: "Side-by-side plan comparison with ER/EE cost breakdowns and benefit scoring.",
              },
              {
                icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="11" width="8" height="10" rx="1"/><rect x="3" y="14" width="8" height="7" rx="1"/></svg>,
                title: "Role-based dashboards",
                desc: "Views tailored for producers, account managers, and principals.",
              },
              {
                icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>,
                title: "Time tracking",
                desc: "Log billable hours and service activity inside the platform.",
              },
              {
                icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M3 12h18M3 18h18"/><circle cx="7" cy="6" r="1.3" fill="currentColor"/><circle cx="14" cy="12" r="1.3" fill="currentColor"/><circle cx="10" cy="18" r="1.3" fill="currentColor"/></svg>,
                title: "Client pipeline",
                desc: "Track employers from prospect through renewal in one workspace.",
              },
              { cta: true },
            ].map((cap, i) => (
              <div key={i} style={{ padding: 28, borderRight: "1px solid #E5E7EB", borderBottom: "1px solid #E5E7EB", display: "flex", flexDirection: "column" }}>
                {"cta" in cap && cap.cta ? (
                  <a href="#" style={{ color: "#5333FC", fontSize: 13, fontWeight: 500, textDecoration: "none", marginTop: "auto" }}>View full capability matrix →</a>
                ) : (
                  <>
                    <div style={{ width: 24, height: 24, color: "#5333FC", marginBottom: 14 }}>{"icon" in cap && cap.icon}</div>
                    <h3 style={{ fontSize: 15, fontWeight: 500, color: "#0B1220", marginBottom: 6, letterSpacing: "-0.025em" }}>{"title" in cap && cap.title}</h3>
                    <p style={{ fontSize: 13.5, color: "#6B7280", lineHeight: 1.6 }}>{"desc" in cap && cap.desc}</p>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" style={{ padding: "88px 0", background: "#F8F9FB", borderTop: "1px solid #E5E7EB", borderBottom: "1px solid #E5E7EB" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9CA3AF", marginBottom: 12, textTransform: "uppercase" }}>How it works</div>
          <h2 className="section-h2">From book to bound — in three moves.</h2>
          <div className="steps">
            {[
              { num: "01", title: "Connect your book of business", desc: "Import groups, carriers, and renewal dates. Your existing book becomes the spine of the platform." },
              { num: "02", title: "Upload proposals and run AI analysis", desc: "Drop any carrier proposal and get a structured comparison with flags and recommendations in seconds." },
              { num: "03", title: "Compare, recommend, and present", desc: "Generate client-ready presentations and lock in the recommendation with a full audit trail." },
            ].map(s => (
              <div key={s.num} style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 28 }}>
                <div className="step-num" style={{ fontFamily: "'Red Hat Display', sans-serif", fontSize: 12, fontWeight: 600, color: "#5333FC", letterSpacing: "0.1em", marginBottom: 14, display: "flex", alignItems: "center", gap: 10 }}>{s.num}</div>
                <h3 style={{ fontSize: 17, fontWeight: 500, color: "#0B1220", marginBottom: 8, lineHeight: 1.35, letterSpacing: "-0.025em" }}>{s.title}</h3>
                <p style={{ fontSize: 13.5, color: "#6B7280", lineHeight: 1.6 }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section id="about" style={{ background: "#0B1220", padding: "88px 0" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "rgba(255,255,255,.4)", marginBottom: 12, textTransform: "uppercase" }}>Brokers on Paragon</div>
          <h2 className="section-h2" style={{ color: "#fff" }}>
            Built with broker teams,<br />not for investors.
          </h2>
          <div className="testi-grid">
            {[
              { quote: "Paragon collapsed our renewal cycle from six weeks to three. The AI analysis alone gives back ten hours a case.", name: "Eleanor Whitfield", role: "Principal, Whitfield Benefits Group" },
              { quote: "I finally have one place where my producers, account managers, and I are looking at the same numbers. That alone changed the firm.", name: "Marcus Tan", role: "Managing Partner, Northbridge Advisory" },
            ].map(t => (
              <div key={t.name} style={{ background: "#0F172A", border: "1px solid rgba(255,255,255,.08)", borderRadius: 12, padding: 32 }}>
                <div style={{ color: "#5333FC", fontSize: 56, lineHeight: 1, fontWeight: 500 }}>"</div>
                <p style={{ color: "rgba(255,255,255,.85)", fontSize: 16, lineHeight: 1.55, margin: "4px 0 22px" }}>{t.quote}</p>
                <div style={{ height: 1, background: "rgba(255,255,255,.08)", marginBottom: 18 }} />
                <div style={{ color: "#fff", fontSize: 14, fontWeight: 500, marginBottom: 2 }}>{t.name}</div>
                <div style={{ color: "rgba(255,255,255,.5)", fontSize: 12 }}>{t.role}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section style={{ padding: "96px 0", textAlign: "center", background: "#fff", borderTop: "1px solid #E5E7EB" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <h2 className="final-h2">Built for brokers. Ready for your book.</h2>
          <p style={{ color: "#6B7280", fontSize: 15, maxWidth: 520, margin: "0 auto 28px" }}>Currently in private beta. Accepting applications from licensed benefits brokers.</p>
          <button className="landing-btn btn-primary" onClick={(e) => openModal("access", e)}>Request access</button>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{ background: "#0B1220", padding: "36px 0 28px", borderTop: "1px solid rgba(255,255,255,.08)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <div className="foot-inner">
            <a href="#" style={{ display: "flex", alignItems: "baseline", gap: 6, textDecoration: "none" }}>
              <span style={{ color: "#fff", fontSize: 17, fontWeight: 500, letterSpacing: "-0.01em" }}>Paragon</span>
              <span style={{ color: "rgba(255,255,255,.45)", fontSize: 9, fontWeight: 500, letterSpacing: "0.18em" }}>PARTNERS</span>
            </a>
            <div style={{ display: "flex", gap: 20, justifyContent: "center", flexWrap: "wrap" }}>
              {[
                { label: "Features", href: "#features" },
                { label: "How it works", href: "#how" },
                { label: "About", href: "#about" },
                { label: "Contact", href: "mailto:hello@paragonpartners.cc" },
              ].map(l => (
                <a key={l.label} href={l.href} style={{ color: "rgba(255,255,255,.55)", fontSize: 13, textDecoration: "none" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "#fff")}
                  onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,.55)")}
                >{l.label}</a>
              ))}
            </div>
            <div style={{ color: "rgba(255,255,255,.55)", fontSize: 12, textAlign: "right" }}>© 2026 Paragon Partners</div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function NavSection({ label }: { label: string }) {
  return <div style={{ color: "rgba(255,255,255,.35)", fontSize: 10, letterSpacing: "0.12em", padding: "0 8px", margin: "18px 0 8px" }}>{label}</div>;
}

function NavItem({ label, icon, active }: { label: string; icon?: React.ReactNode; active?: boolean }) {
  return (
    <div style={{ color: active ? "#fff" : "rgba(255,255,255,.55)", padding: "8px 10px", borderRadius: 6, fontSize: 13, display: "flex", alignItems: "center", gap: 9, marginBottom: 1, background: active ? "rgba(255,255,255,.08)" : "transparent", fontWeight: active ? 500 : 400 }}>
      {icon && <span style={{ opacity: 0.7, flexShrink: 0 }}>{icon}</span>}
      {label}
    </div>
  );
}
