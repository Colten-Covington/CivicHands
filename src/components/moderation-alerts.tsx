"use client";
import { useEffect, useRef, useState } from "react";

type Queue = { total: number; latest: string | null };
type Counts = { reports: Queue; helpers?: Queue & { requests: number } };

export function ModerationAlerts({ viewerId }: { viewerId: string }) {
  const preference = "civic-alerts:" + viewerId;
  const [changed, setChanged] = useState(false);
  const [counts, setCounts] = useState<Counts>();
  const [error, setError] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [tip, setTip] = useState("");
  const previous = useRef<Counts | undefined>(undefined);
  useEffect(() => {
    let stopped = false, busy = false;
    const poll = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch("/api/moderation", { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (stopped) return;
        if (response.status === 403) {
          stopped = true;
          window.location.replace("/signin?next=/admin");
          return;
        }
        if (!response.ok) throw new Error();
        const next: Counts = await response.json();
        if (stopped) return;
        setCounts(next);
        setError(false);
        const old = previous.current;
        previous.current = next;
        if (!old) {
          try {
            if (sessionStorage.getItem(preference) === "yes" && "Notification" in window && Notification.permission === "granted")
              setEnabled(true);
          } catch { /* Storage is optional. */ }
        }
        if (old && (next.reports.total > old.reports.total ||
          (next.helpers?.total ?? 0) > (old.helpers?.total ?? 0) ||
          (next.helpers?.requests ?? 0) > (old.helpers?.requests ?? 0) ||
          (next.reports.latest ?? "") > (old.reports.latest ?? "") ||
          (next.helpers?.latest ?? "") > (old.helpers?.latest ?? ""))) {
          setChanged(true);
          if (!enabled) return;
          try {
            const notification = new Notification("CivicHands", { body: "New activity needs review.", tag: "civic-review" });
            notification.onclick = () => { window.focus(); notification.close(); };
          } catch { setEnabled(false); setTip("Browser alerts unavailable. Follow the counts here."); }
        }
      } catch { if (!stopped) setError(true); }
      finally { busy = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 30000);
    window.addEventListener("focus", poll);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener("focus", poll); };
  }, [enabled, preference]);

  async function toggle() {
    if (enabled) {
      setEnabled(false);
      try { sessionStorage.removeItem(preference); } catch { /* Storage is optional. */ }
      return;
    }
    try {
      if ("Notification" in window && await Notification.requestPermission() === "granted") {
        setEnabled(true);
        try { sessionStorage.setItem(preference, "yes"); } catch { /* Storage is optional. */ }
        setTip("");
        return;
      }
    } catch { /* Inline counts remain available. */ }
    setTip("Browser alerts unavailable. Follow the counts here.");
  }

  return <section className="panel review-alerts" aria-label="Moderation alerts">
    <h2>Live review alerts</h2>
    <div aria-live="polite" aria-atomic="true">
      {changed && <p><strong>New activity. Select a queue below to review changes.</strong></p>}
      {error ? <p>Can’t refresh alerts. Check your connection. Retrying automatically.</p> :
        counts ? <div className="button-row">
          <a className="text-link" href="/admin?review=pending">Reports waiting ({counts.reports.total})</a>
          {counts.helpers && <a className="text-link" href="/admin?tab=helpers">Applications for review ({counts.helpers.total}) · Email requests ({counts.helpers.requests})</a>}
        </div> : "Checking queues…"}
    </div>
    <p>Leave this tab open. Counts update every 30 seconds and on return. Select a count to load the latest queue.</p>
    <button type="button" className="secondary-button" onClick={toggle}>{enabled ? "Turn off browser alerts" : "Enable browser alerts for this tab"}</button>
    {tip && <p role="status">{tip}</p>}
  </section>;
}
