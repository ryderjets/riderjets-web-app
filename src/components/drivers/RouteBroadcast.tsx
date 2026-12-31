import { useEffect, useMemo, useState } from "react";
import { generateClient } from "aws-amplify/data";
import { motion } from "framer-motion";
import { X, Send, Copy, Download, Check } from "lucide-react";
import type { Schema } from "../../../amplify/data/resource";
import { waDigits, waLinkTo } from "../../config";

// "Send route": pick eligible drivers for a route and message each one on WhatsApp.
// Uses click-to-chat (wa.me), so each message opens in WhatsApp and is sent by the dispatcher.
// For a WhatsApp broadcast list, use "Download contacts" + "Copy message".

const client = generateClient<Schema>();
type Driver = Schema["Driver"]["type"];
type Trip = Schema["Trip"]["type"];

const VEHICLE_LABELS: Record<string, string> = {
  AUTO: "Auto", TROLLEY: "Trolley", TATA_ACE: "Tata Ace",
  SMALL_TRUCK: "Small Truck", LARGE_TRUCK: "Large Truck", OTHER: "Other",
};

type Route = {
  pickup: string;
  drop: string;
  date: string;   // YYYY-MM-DD
  time: string;   // HH:MM
  vehicleType: string; // "" = any
  pay: string;    // driver payout only; never the client price
  notes: string;
};

const emptyRoute: Route = { pickup: "", drop: "", date: "", time: "", vehicleType: "", pay: "", notes: "" };

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" });
}

function formatTime(hhmm: string): string {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(); d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

function buildMessage(r: Route): string {
  const lines = ["🚚 *New route available – RyderJets*", ""];
  if (r.pickup || r.drop) lines.push(`📍 ${r.pickup || "?"} → ${r.drop || "?"}`);
  const when = [formatDate(r.date), formatTime(r.time)].filter(Boolean).join(", ");
  if (when) lines.push(`🗓️ ${when}`);
  if (r.vehicleType) lines.push(`🚛 Vehicle: ${VEHICLE_LABELS[r.vehicleType] ?? r.vehicleType}`);
  if (r.pay) lines.push(`💰 Pay: ₹${r.pay}`);
  if (r.notes) lines.push(`📝 ${r.notes}`);
  lines.push("", "Reply *YES* to take this route.");
  return lines.join("\n");
}

function vcard(drivers: Driver[]): string {
  return drivers.map((d) => [
    "BEGIN:VCARD", "VERSION:3.0",
    `FN:${d.name} (RyderJets)`,
    `TEL;TYPE=CELL:+${waDigits(d.phone)}`,
    "END:VCARD",
  ].join("\r\n")).join("\r\n") + "\r\n";
}

export default function RouteBroadcast({ drivers, onClose }: { drivers: Driver[]; onClose: () => void }) {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [route, setRoute] = useState<Route>({ ...emptyRoute });
  const [message, setMessage] = useState(buildMessage(emptyRoute));
  const [messageEdited, setMessageEdited] = useState(false);

  // Eligibility filters
  const [vettedOnly, setVettedOnly] = useState(true);
  const [availableOnly, setAvailableOnly] = useState(true);
  const [excludeBusy, setExcludeBusy] = useState(true);
  const [busyIncludesPending, setBusyIncludesPending] = useState(false);

  // Manual overrides: driver ids ticked/unticked by the dispatcher
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sub = client.models.Trip.observeQuery({ authMode: "userPool" }).subscribe({
      next: ({ items }) => setTrips(items),
    });
    return () => sub.unsubscribe();
  }, []);

  // Keep the message in sync with the route until the dispatcher edits it by hand
  useEffect(() => {
    if (!messageEdited) setMessage(buildMessage(route));
  }, [route, messageEdited]);

  // Drivers currently on an active order, matched by driver id or phone
  const busy = useMemo(() => {
    const statuses = new Set(["IN_PROGRESS", ...(busyIncludesPending ? ["PENDING", "BLOCKED"] : [])]);
    const ids = new Set<string>();
    const phones = new Set<string>();
    for (const t of trips) {
      if (!t.status || !statuses.has(t.status)) continue;
      if (t.driverId) ids.add(t.driverId);
      if (t.driverPhone) phones.add(waDigits(t.driverPhone));
    }
    return { ids, phones };
  }, [trips, busyIncludesPending]);

  const rows = useMemo(() => {
    const routeDate = route.date || todayLocal();
    return drivers.map((d) => {
      const reasons: string[] = [];
      if (!d.phone || waDigits(d.phone).length < 8) reasons.push("No valid phone");
      if (vettedOnly && d.vettingStatus !== "VETTED") reasons.push("Not vetted");
      if (availableOnly && d.isAvailable === false) reasons.push("Marked unavailable");
      if (excludeBusy && (busy.ids.has(d.id) || busy.phones.has(waDigits(d.phone)))) reasons.push("On an active order");
      if (route.vehicleType && d.vehicleType !== route.vehicleType) reasons.push("Different vehicle");
      if (d.licenseExpiry && d.licenseExpiry < routeDate) reasons.push("License expired");
      const eligible = reasons.length === 0;
      const selected = overrides[d.id] ?? eligible;
      return { d, reasons, eligible, selected };
    }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.d.name.localeCompare(b.d.name));
  }, [drivers, busy, vettedOnly, availableOnly, excludeBusy, route.vehicleType, route.date, overrides]);

  const selected = rows.filter((r) => r.selected && waDigits(r.d.phone).length >= 8);
  const eligibleCount = rows.filter((r) => r.eligible).length;

  const setField = (k: keyof Route) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setRoute((r) => ({ ...r, [k]: e.target.value }));
    if (k === "vehicleType" || k === "date") setOverrides({}); // eligibility changed: back to computed selection
  };

  async function copyMessage() {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function downloadContacts() {
    const blob = new Blob([vcard(selected.map((r) => r.d))], { type: "text/vcard" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ryderjets-drivers-${route.date || todayLocal()}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleClose() {
    const started = JSON.stringify(route) !== JSON.stringify(emptyRoute) || Object.keys(sent).length > 0;
    if (started && !window.confirm("Close Send route? The route details will be cleared.")) return;
    onClose();
  }

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={handleClose}
        style={{ position: "fixed", inset: 0, zIndex: 200, background: "hsla(222,28%,4%,0.7)", backdropFilter: "blur(4px)" }} />
      <motion.div initial={{ opacity: 0, x: "-50%", y: 20 }} animate={{ opacity: 1, x: "-50%", y: 0 }} exit={{ opacity: 0, x: "-50%", y: 20 }}
        style={{ position: "fixed", top: "4vh", left: "50%", zIndex: 201, width: "min(1000px, 94vw)", maxHeight: "92vh", overflowY: "auto", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-elegant)" }}>
        <div style={{ padding: "18px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "var(--card)", zIndex: 10 }}>
          <div>
            <h3 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 17 }}>Send route to drivers</h3>
            <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 2 }}>Drivers must have the RyderJets number saved to receive broadcast messages.</p>
          </div>
          <button onClick={handleClose} aria-label="Close" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted-foreground)" }}><X size={18} /></button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24, padding: 24 }}>
          {/* Left: route + message */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <SectionTitle>Route</SectionTitle>
            <Row2>
              <Field label="Pickup"><input value={route.pickup} onChange={setField("pickup")} placeholder="e.g. Hyderabad" style={inp} /></Field>
              <Field label="Drop"><input value={route.drop} onChange={setField("drop")} placeholder="e.g. Warangal" style={inp} /></Field>
            </Row2>
            <Row2>
              <Field label="Date">
                <div style={{ display: "flex", gap: 6 }}>
                  <input type="date" value={route.date} onChange={setField("date")} style={inp} />
                  <button type="button" onClick={() => setRoute((r) => ({ ...r, date: todayLocal() }))} style={smallBtn}>Today</button>
                </div>
              </Field>
              <Field label="Time"><input type="time" value={route.time} onChange={setField("time")} style={inp} /></Field>
            </Row2>
            <Row2>
              <Field label="Vehicle type">
                <select value={route.vehicleType} onChange={setField("vehicleType")} style={inp}>
                  <option value="">Any</option>
                  {Object.entries(VEHICLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Driver pay (₹)"><input type="number" min="0" value={route.pay} onChange={setField("pay")} placeholder="Driver payout only" style={inp} /></Field>
            </Row2>
            <Field label="Notes"><input value={route.notes} onChange={setField("notes")} placeholder="e.g. Loading help needed" style={inp} /></Field>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
              <SectionTitle>Message</SectionTitle>
              {messageEdited && (
                <button type="button" onClick={() => setMessageEdited(false)} style={linkBtn}>Reset from route</button>
              )}
            </div>
            <textarea value={message} rows={9} onChange={(e) => { setMessage(e.target.value); setMessageEdited(true); }}
              style={{ ...inp, resize: "vertical", fontFamily: "var(--font-body)", lineHeight: 1.45 }} />
            <p style={{ fontSize: 11, color: "var(--muted-foreground)" }}>Only the driver's pay goes in this message. Never include the client price.</p>
          </div>

          {/* Right: filters + drivers */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <SectionTitle>Who gets it</SectionTitle>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", fontSize: 13 }}>
              <Check2 label="Vetted only" checked={vettedOnly} onChange={(v) => { setVettedOnly(v); setOverrides({}); }} />
              <Check2 label="Available only" checked={availableOnly} onChange={(v) => { setAvailableOnly(v); setOverrides({}); }} />
              <Check2 label="Skip drivers on an In Progress order" checked={excludeBusy} onChange={(v) => { setExcludeBusy(v); setOverrides({}); }} />
              {excludeBusy && (
                <Check2 label="Also skip Pending / Blocked orders" checked={busyIncludesPending} onChange={(v) => { setBusyIncludesPending(v); setOverrides({}); }} />
              )}
            </div>

            <div style={{ fontSize: 13, color: "var(--muted-foreground)" }}>
              {eligibleCount} of {drivers.length} drivers eligible · <strong style={{ color: "var(--foreground)" }}>{selected.length} selected</strong>
              {Object.keys(sent).length > 0 && <> · {Object.keys(sent).length} opened</>}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" onClick={copyMessage} style={ghostBtn}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy message"}</button>
              <button type="button" onClick={downloadContacts} disabled={selected.length === 0} style={{ ...ghostBtn, opacity: selected.length ? 1 : 0.5 }}><Download size={14} /> Download contacts</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "48vh", overflowY: "auto" }}>
              {rows.length === 0 && <p style={{ fontSize: 13, color: "var(--muted-foreground)" }}>No drivers yet.</p>}
              {rows.map(({ d, reasons, eligible, selected: isSel }) => (
                <div key={d.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: "var(--radius-md)", border: "1px solid var(--border)", background: isSel ? "hsla(142,70%,45%,0.06)" : "transparent", opacity: eligible || isSel ? 1 : 0.65 }}>
                  <input type="checkbox" checked={isSel} onChange={(e) => setOverrides((o) => ({ ...o, [d.id]: e.target.checked }))} aria-label={`Select ${d.name}`} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{d.name}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--muted-foreground)" }}>
                      {d.phone}{d.vehicleType ? ` · ${VEHICLE_LABELS[d.vehicleType]}` : ""}
                    </div>
                    {reasons.length > 0 && <div style={{ fontSize: 11, color: "var(--status-pending)", marginTop: 2 }}>{reasons.join(" · ")}</div>}
                  </div>
                  {isSel && (
                    <a href={waLinkTo(d.phone, message)} target="_blank" rel="noopener noreferrer"
                      onClick={() => setSent((s) => ({ ...s, [d.id]: true }))}
                      style={{ ...sendBtn, background: sent[d.id] ? "transparent" : "#25D366", color: sent[d.id] ? "#128C7E" : "#fff" }}>
                      {sent[d.id] ? <><Check size={13} /> Opened</> : <><Send size={13} /> Send</>}
                    </a>
                  )}
                </div>
              ))}
            </div>
            <p style={{ fontSize: 11, color: "var(--muted-foreground)" }}>
              Send opens WhatsApp with the message ready; press send in WhatsApp. For a broadcast list, download the contacts, import them to your phone, then paste the message.
            </p>
          </div>
        </div>
      </motion.div>
    </>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted-foreground)" }}>{children}</p>;
}
function Row2({ children }: { children: React.ReactNode }) {
  return <div style={{ display: "flex", gap: 12 }}>{children}</div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 13, color: "var(--muted-foreground)", flex: 1, minWidth: 0 }}>{label}{children}</label>;
}
function Check2({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", color: "var(--foreground)" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

const inp: React.CSSProperties = { padding: "9px 12px", borderRadius: "var(--radius-md)", background: "var(--accent)", border: "1px solid var(--border)", color: "var(--foreground)", fontSize: 14, fontFamily: "var(--font-body)", outline: "none", width: "100%" };
const ghostBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: "var(--radius-md)", background: "none", border: "1px solid var(--border)", color: "var(--foreground)", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: 13 };
const smallBtn: React.CSSProperties = { padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--primary)", background: "hsla(243,75%,62%,0.12)", color: "var(--primary)", cursor: "pointer", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" };
const linkBtn: React.CSSProperties = { background: "none", border: "none", color: "var(--primary)", cursor: "pointer", fontSize: 12, padding: 0 };
const sendBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: "var(--radius-md)", border: "1px solid #25D366", fontSize: 13, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap" };
