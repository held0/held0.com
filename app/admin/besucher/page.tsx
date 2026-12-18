import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, LOGIN_PATH, verifySession } from "../../../lib/admin/auth";
import { todayBerlin } from "../../../lib/admin/calc";
import { loadVisitors } from "../../../lib/admin/visitors";
import "../admin.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Besucher – held0 admin", robots: { index: false, follow: false, nocache: true } };

const n = (x: number, d = 0) => x.toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values), w = 120, h = 28, step = w / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export default async function VisitorsPage() {
  if (!(await verifySession((await cookies()).get(COOKIE)?.value))) redirect(LOGIN_PATH);
  const { generatedAt, sites } = await loadVisitors(todayBerlin());
  const total = (k: "yesterday" | "avg7" | "avg30" | "sum30") => sites.reduce((a, s) => a + s[k], 0);
  return (
    <div className="admin">
      <header className="admin-head">
        <h1>Besucher</h1>
        <div className="admin-actions"><a href="/admin" className="ghost">← Abos</a></div>
      </header>
      {!sites.length ? <p>Noch keine Daten – der Watchdog schreibt sie stündlich (visitors-export.mjs).</p> : (
        <div className="table-wrap">
          <table className="visitors">
            <thead>
              <tr><th>Seite</th><th className="num">gestern</th><th className="num">Ø/Tag 7 T.</th><th className="num">Trend</th>
                <th className="num">Ø/Tag 30 T.</th><th className="num">30 Tage</th><th className="num">Besucher 7 T.</th><th className="num">Seiten/Besuch</th><th>Verlauf 30 T.</th></tr>
            </thead>
            <tbody>
              {sites.map(s => (
                <tr key={s.domain}>
                  <td><a href={`https://${s.domain}`} target="_blank" rel="noreferrer">{s.domain}</a>
                    {s.outliers.length > 0 && <span className="note" title={`ausgeblendet: ${s.outliers.join(", ")}`}> · {s.outliers.length} Bot-Tag{s.outliers.length > 1 ? "e" : ""} ausgeblendet</span>}</td>
                  <td className="num">{n(s.yesterday)}</td>
                  <td className="num"><strong>{n(s.avg7, s.avg7 < 10 ? 1 : 0)}</strong></td>
                  <td className={`num ${s.trend == null ? "" : s.trend >= 0.1 ? "up" : s.trend <= -0.1 ? "down" : ""}`}>{s.trend == null ? "–" : `${s.trend >= 0 ? "+" : ""}${n(s.trend * 100)} %`}</td>
                  <td className="num">{n(s.avg30, s.avg30 < 10 ? 1 : 0)}</td>
                  <td className="num">{n(s.sum30)}</td>
                  <td className="num">{n(s.visitors7)}</td>
                  <td className="num">{n(s.pagesPerVisit, 1)}</td>
                  <td><Spark values={s.series} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th>alle</th><th className="num">{n(total("yesterday"))}</th><th className="num">{n(total("avg7"))}</th><th></th>
                <th className="num">{n(total("avg30"))}</th><th className="num">{n(total("sum30"))}</th><th></th><th></th><th></th></tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="hint">Besuche laut Umami (ohne Cookies, ohne Besucher mit Werbeblocker). Trend = letzte 7 Tage gegen die 7 davor.
        Tage mit mindestens dem 6-Fachen des Üblichen (und ≥ 40) gelten als Bot-Tag und zählen nicht mit.
        {generatedAt && ` Stand: ${new Date(generatedAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}.`}</p>
    </div>
  );
}
