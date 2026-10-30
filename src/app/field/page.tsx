"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { pendingCount } from "@/lib/field/queue";
import { statusLabel } from "@/lib/types";
import { formatWhen, isVideoPath } from "@/lib/labels";

type Row = { id: string; title: string; status: string; created_at: string; severity: string; photos: { url: string; video: boolean }[] };

export default function FieldHome() {
  const [rows, setRows] = useState<Row[]>([]);
  const [today, setToday] = useState(0);
  const [week, setWeek] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [install, setInstall] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    setInstall(!standalone);
    pendingCount().then(setWaiting);
    const supabase = createClient();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const weekStart = new Date(start);
    weekStart.setDate(weekStart.getDate() - 6);
    supabase.auth.getUser().then(async () => {
      const { data } = await supabase.from("reports").select("id, title, status, created_at, severity").order("created_at", { ascending: false }).limit(8);
      const reports = data ?? [];
      const ids = reports.map((row) => row.id);
      const { data: photoRows } = ids.length
        ? await supabase.from("report_photos").select("report_id, stamped_path, sort_order").in("report_id", ids).order("sort_order")
        : { data: [] };
      const photos = await Promise.all(
        (photoRows ?? []).map(async (photo) => {
          const { data: signed } = await supabase.storage.from("evidence").createSignedUrl(photo.stamped_path, 3600);
          return { report_id: photo.report_id, url: signed?.signedUrl ?? "", video: isVideoPath(photo.stamped_path) };
        }),
      );
      setRows(
        reports.map((row) => ({
          ...row,
          photos: photos.filter((photo) => photo.report_id === row.id && photo.url),
        })),
      );
    });
    supabase.from("reports").select("id", { count: "exact", head: true }).gte("created_at", start.toISOString()).then(({ count }) => setToday(count ?? 0));
    supabase.from("reports").select("id", { count: "exact", head: true }).gte("created_at", weekStart.toISOString()).then(({ count }) => setWeek(count ?? 0));
  }, []);

  return (
    <div className="space-y-4">
      {install ? (
        <p className="rounded-2xl bg-pine px-4 py-3 text-sm text-paper">
          Add Better City to your Home Screen so reports stay on this phone and uploads resume when you reopen the app.
        </p>
      ) : null}
      {waiting > 0 ? (
        <p className="rounded-2xl border border-signal px-4 py-3 text-sm">
          {waiting} waiting to upload. Keep the app open on a connection.
        </p>
      ) : null}
      <Link href="/field/report" className="block rounded-3xl bg-signal px-5 py-8 text-center text-2xl text-signal-ink">
        + Report issue
      </Link>
      <div className="grid grid-cols-2 gap-3">
        <div className="panel p-4">
          <p className="field-label">Today</p>
          <p className="font-display text-4xl">{today}</p>
        </div>
        <div className="panel p-4">
          <p className="field-label">This week</p>
          <p className="font-display text-4xl">{week}</p>
        </div>
      </div>
      <section className="space-y-2">
        {rows.map((row) => (
          <Link key={row.id} href={`/field/reports/${row.id}`} className="panel block px-4 py-3">
            <span className="flex items-center justify-between gap-3">
              <span>
                <span className="block font-medium">{row.title}</span>
                <span className="text-sm text-ink-soft">{formatWhen(row.created_at)} · {row.photos.length} photo{row.photos.length === 1 ? "" : "s"}</span>
              </span>
              <span className={`chip sev-${row.severity}`}>{statusLabel(row.status)}</span>
            </span>
            {row.photos.length ? (
              <span className="mt-3 flex gap-2 overflow-x-auto">
                {row.photos.map((photo) =>
                  photo.video ? (
                    <video key={photo.url} src={photo.url} className="h-20 w-20 shrink-0 rounded-xl object-cover" muted />
                  ) : (
                    <img key={photo.url} alt="" src={photo.url} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                  ),
                )}
              </span>
            ) : null}
          </Link>
        ))}
        {rows.length === 0 ? <p className="text-sm text-ink-soft">No reports yet.</p> : null}
      </section>
    </div>
  );
}
