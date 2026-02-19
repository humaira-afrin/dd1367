"use client";

import { supabase } from "@/lib/supabase"; // Importing supabase client (connects to database)
import Image from "next/image";
import React, { useMemo, useState, useEffect } from "react";
import { // libraries for charts
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";

/*
 * User roles
 */
type Role = "Admin" | "PharmacyManager" | "Viewer";

type Department = {
  id: string;
  name: string;
};

type Drug = {
  id: string;
  name: string;
  costPerMlEur: number;
};

type WasteReason =
  | "Expired"
  | "Overprepared"
  | "OpenedNotUsed"
  | "Spillage"
  | "StockRotation"
  | "Other";

type WasteEvent = {
  wasteid: string;
  drugid: string;
  binid: string;
  time: string;
  volume: number;
  expiry_date: string;
};

/*
 * Demo data based excel sheet
 */

// drugs and costPerMl
const DEMO_DRUGS: Drug[] = [
  { id: "D001", name: "Propofol", costPerMlEur: 0.25 },
  { id: "D002", name: "Midazolam", costPerMlEur: 0.2 },
  { id: "D003", name: "Fentanyl", costPerMlEur: 0.3 },
  { id: "D004", name: "Morphine", costPerMlEur: 0.2 },
  { id: "D005", name: "Noradrenaline", costPerMlEur: 0.6 },
  { id: "D006", name: "Adrenaline", costPerMlEur: 0.5 },
  { id: "D007", name: "Heparin", costPerMlEur: 0.8 },
  { id: "D008", name: "Insulin (IV)", costPerMlEur: 0.3 },
  { id: "D009", name: "Paracetamol (IV)", costPerMlEur: 0.01 },
  { id: "D010", name: "Ondansetron", costPerMlEur: 0.5 },
  { id: "D011", name: "Metoclopramide", costPerMlEur: 0.5 },
  { id: "D012", name: "Ceftriaxone", costPerMlEur: 0.3 },
  { id: "D013", name: "Amoxicillin-Clavulanate (IV)", costPerMlEur: 0.2 },
  { id: "D014", name: "Furosemide (IV)", costPerMlEur: 0.5 },
  { id: "D015", name: "Pantoprazole (IV)", costPerMlEur: 0.2 },
  { id: "D016", name: "Metronidazole (IV)", costPerMlEur: 0.015 },
  { id: "D017", name: "Dexamethasone (IV)", costPerMlEur: 1.0 },
  { id: "D018", name: "Sevoflurane (Anesthetic)", costPerMlEur: 0.15 },
  { id: "D019", name: "Rocuronium", costPerMlEur: 0.4 },
  { id: "D020", name: "Sugammadex", costPerMlEur: 1.5 },
  { id: "D021", name: "Salbutamol (Nebules)", costPerMlEur: 0.08 },
  { id: "D022", name: "Ketorolac (IV)", costPerMlEur: 1.0 },
  { id: "D023", name: "Cefazolin (IV)", costPerMlEur: 0.25 },
  { id: "D024", name: "Vancomycin (IV)", costPerMlEur: 0.3 },
  { id: "D025", name: "Meropenem (IV)", costPerMlEur: 0.25 },
  { id: "D026", name: "Omeprazole (IV)", costPerMlEur: 0.1 },
  { id: "D027", name: "Enoxaparin", costPerMlEur: 0.25 },
  { id: "D028", name: "Dopamine (IV)", costPerMlEur: 0.25 },
  { id: "D029", name: "Amiodarone (IV)", costPerMlEur: 0.25 },
  { id: "D030", name: "Lidocaine (IV)", costPerMlEur: 0.15 },
];

const REASONS: WasteReason[] = [
  "Expired",
  "Overprepared",
  "OpenedNotUsed",
  "Spillage",
  "StockRotation",
  "Other",
];


function toISODateOnly(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

/*
 * helpers functions
*/
// Finds price of a waste event
function eurForEvent(e: WasteEvent, drugById: Map<string, Drug>) {
  const drug = drugById.get(e.drugid);
  const rate = drug?.costPerMlEur ?? 0;
  return e.volume * rate;
}

// Format currency to euro
function formatEur(x: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(x);
}

function formatMl(x: number) {
  return `${Math.round(x)} mL`;
}

function shortDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

function shortTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/*
 * UI
*/
function Card(props: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold text-slate-700">{props.title}</div>
        {props.right}
      </div>
      {props.children}
    </div>
  );
}

function KpiCard(props: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-4">
      <div className="text-xs font-medium text-slate-500">{props.label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900">{props.value}</div>
      {props.sub ? <div className="mt-1 text-xs text-slate-500">{props.sub}</div> : null}
    </div>
  );
}

function Select(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-slate-600">
      <span className="font-medium">{props.label}</span>
      <select
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-sky-200"
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function Page() {
  const user = { name: "User", role: "Admin" as Role, hospitalName: "" };
  const [events, setEvents] = useState<WasteEvent[]>([]);

  useEffect(() => {
  async function fetchData() {
    const { data: wasteData, error: wasteError } = await supabase
      .from("karolinska_university_hospital_waste")
      .select("*");

    const { data: binData, error: binError } = await supabase
      .from("karolinska_university_hospital_bins")
      .select("*");

    if (wasteError) console.error(wasteError);
    if (binError) console.error(binError);

    if (wasteData) setEvents(wasteData);
    if (binData) setBins(binData);
  }

  fetchData();
}, []);

  const drugById = useMemo(() => new Map(DEMO_DRUGS.map((d) => [d.id, d])), []);

  const [range, setRange] = useState<"7" | "30" | "90">("30");
  const [department, setDepartment] = useState<string>("all");
  const [bins, setBins] = useState<any[]>([]);

  const binToDepartment = useMemo(() => {
  const map = new Map<string, string>();

  for (const b of bins) {
    map.set(b.binid, b.department);
  }

  return map;
}, [bins]);

  const filteredEvents = useMemo(() => {
  const now = new Date();
  const min = new Date(now);
  min.setDate(now.getDate() - Number(range));
  const minTs = min.getTime();

  return events.filter((e) => {
    const t = new Date(e.time).getTime();
    if (t < minTs) return false;

    if (department !== "all") {
      const dept = binToDepartment.get(e.binid);
      if (dept !== department) return false;
    }

    return true;
  });
}, [events, range, department, binToDepartment]);


  const totals = useMemo(() => {
    let totalMl = 0;
    let totalEur = 0;

    for (const e of filteredEvents) {
      totalMl += e.volume;
      totalEur += eurForEvent(e, drugById);
    }

    const eventCount = filteredEvents.length;
    const avgEur = eventCount > 0 ? totalEur / eventCount : 0;

    return { totalMl, totalEur, eventCount, avgEur };
  }, [filteredEvents, drugById]);

  const timeSeries = useMemo(() => {
    const m = new Map<string, { day: string; eur: number; ml: number; events: number }>();

    for (const e of filteredEvents) {
      const day = toISODateOnly(startOfDay(new Date(e.time)));
      const prev = m.get(day) ?? { day, eur: 0, ml: 0, events: 0 };
      prev.eur += eurForEvent(e, drugById);
      prev.ml += e.volume;
      prev.events += 1;
      m.set(day, prev);
    }

    return Array.from(m.values()).sort((a, b) => (a.day < b.day ? -1 : 1));
  }, [filteredEvents, drugById]);

  const topDrugs = useMemo(() => {
    const m = new Map<string, { name: string; eur: number; ml: number; events: number }>();

    for (const e of filteredEvents) {
      const drug = drugById.get(e.drugid);
      const name = drug?.name ?? e.drugid;

      const prev = m.get(e.drugid) ?? { name, eur: 0, ml: 0, events: 0 };
      prev.eur += eurForEvent(e, drugById);
      prev.ml += e.volume;
      prev.events += 1;
      m.set(e.drugid, prev);
    }

    return Array.from(m.values())
      .sort((a, b) => b.eur - a.eur)
      .slice(0, 6);
  }, [filteredEvents, drugById]);

  const topDepartments = useMemo(() => {
  const m = new Map<string, { name: string; eur: number; ml: number; events: number }>();

  for (const e of filteredEvents) {
    const department = binToDepartment.get(e.binid) ?? "Unknown";

    const prev = m.get(department) ?? { name: department, eur: 0, ml: 0, events: 0 };

    prev.eur += eurForEvent(e, drugById);
    prev.ml += e.volume;
    prev.events += 1;

    m.set(department, prev);
  }

  return Array.from(m.values())
    .sort((a, b) => b.eur - a.eur)
    .slice(0, 6);
}, [filteredEvents, drugById, binToDepartment]);


  const recommendations = useMemo(() => {
    const total = totals.totalEur || 1;
    const drug = topDrugs[0];
    const dept = topDepartments[0];
    const recs: string[] = [];

    if (drug && drug.eur / total > 0.25) {
      recs.push(
        `Investigate preparation practices for ${drug.name}. It accounts for ~${Math.round(
          (drug.eur / total) * 100
        )}% of waste cost in the selected period.`
      );
    } else if (drug) {
      recs.push(`Top waste contributor is ${drug.name}. Review ordering and prep volumes for this drug.`);
    }

    if (dept && dept.eur / total > 0.25) {
      recs.push(
        `Focus on ${dept.name}. It contributes ~${Math.round((dept.eur / total) * 100)}% of waste cost.`
      );
    } else if (dept) {
      recs.push(`Highest-waste department is ${dept.name}. Consider a short audit of workflows and stock rotation.`);
    }

  
    return recs.slice(0, 3);
  }, [filteredEvents, totals.totalEur, topDrugs, topDepartments]);

  const deptOptions = useMemo(() => {
  const uniqueDepartments = Array.from(
    new Set(bins.map((b) => b.department))
  );

  return [
    { value: "all", label: "All departments" },
    ...uniqueDepartments.map((d) => ({
      value: d,
      label: d,
    })),
  ];
}, [bins]);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image
              src="/Binsight-logo-vector.svg"
              alt="Binsight"
              width={48}
              height={48}
              className="rounded"
              priority
            />
            <div>
              <div className="text-sm text-slate-500">{user.hospitalName}</div>
              <div className="text-xl font-semibold text-slate-900">BinCalc Waste Dashboard</div>
            </div>
          </div>
          <div className="text-sm text-slate-600">
            {user.name} · <span className="font-medium">{user.role}</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-4">
        <div className="flex flex-wrap gap-3 items-end">
          <Select
            label="Date range"
            value={range}
            onChange={(v) => setRange(v as any)}
            options={[
              { value: "7", label: "Last 7 days" },
              { value: "30", label: "Last 30 days" },
              { value: "90", label: "Last 90 days" },
            ]}
          />
          <Select label="Department" value={department} onChange={setDepartment} options={deptOptions} />
          <div className="ml-auto text-xs text-slate-500">
            Showing <span className="font-medium text-slate-700">{filteredEvents.length}</span> events
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total waste volume" value={formatMl(totals.totalMl)} sub={`Period: last ${range} days`} />
        <KpiCard label="Total waste cost" value={formatEur(totals.totalEur)} sub="Estimated from drug cost/mL" />
        <KpiCard label="Waste events" value={`${totals.eventCount}`} sub="Count of recorded events" />
        <KpiCard label="Avg cost per event" value={formatEur(totals.avgEur)} sub="Useful for targeting big spikes" />
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-8 grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2">
          <Card title="Waste cost over time (€)">
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <AreaChart data={timeSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" tickFormatter={(v) => v.slice(5)} />
                  <YAxis tickFormatter={(v) => `${Math.round(v)}`} />
                  <Tooltip
                    formatter={(value: any, name: any) => {
                      if (name === "eur") return [formatEur(Number(value)), "Cost"];
                      if (name === "ml") return [formatMl(Number(value)), "Volume"];
                      return [value, name];
                    }}
                    labelFormatter={(label) => `Day: ${label}`}
                  />
                  <Area type="monotone" dataKey="eur" strokeWidth={2} fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Tip: spikes usually indicate workflow changes, batching, or stock expiry issues.
            </div>
          </Card>
        </div>

        <Card title="Recommendations">
          <ul className="space-y-2 text-sm text-slate-700">
            {recommendations.map((r, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="mt-1 h-2 w-2 rounded-full bg-sky-500 shrink-0" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 text-xs text-slate-500">
          
          </div>
        </Card>

        <Card title="Top drugs by waste cost (€)">
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={topDrugs} layout="vertical" margin={{ top: 10, right: 16, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tickFormatter={(v) => `${Math.round(v)}`} />
                <YAxis type="category" dataKey="name" width={140} />
                <Tooltip formatter={(value: any) => [formatEur(Number(value)), "Cost"]} labelFormatter={() => ""} />
                <Bar dataKey="eur" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Top departments by waste cost (€)">
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={topDepartments} layout="vertical" margin={{ top: 10, right: 16, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tickFormatter={(v) => `${Math.round(v)}`} />
                <YAxis type="category" dataKey="name" width={220} />
                <Tooltip formatter={(value: any) => [formatEur(Number(value)), "Cost"]} labelFormatter={() => ""} />
                <Bar dataKey="eur" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <div className="lg:col-span-3">
          <Card title="Recent waste events" right={<span className="text-xs text-slate-500">Prototype table</span>}>
            <div className="overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Department</th>
                    <th className="py-2 pr-4">Drug</th>
                    <th className="py-2 pr-4">Volume</th>
                    <th className="py-2 pr-4">Est. cost</th>
                  </tr>
                </thead>
                <tbody className="text-slate-700">
                  {filteredEvents.slice(0, 12).map((e) => {
                    const dept = binToDepartment.get(e.binid) ?? "Unknown";
                    const drug = drugById.get(e.drugid)?.name ?? e.drugid;
                    const cost = eurForEvent(e, drugById);
                    console.log("Fetched events:", events);

                    return (
                      <tr key={e.wasteid} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2 pr-4 whitespace-nowrap">{shortDate(e.time)}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{shortTime(e.time)}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{dept}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{drug}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{formatMl(e.volume)}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{formatEur(cost)}</td>
                      </tr>
                    );
                  })}
                  {filteredEvents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No events found for this filter.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}