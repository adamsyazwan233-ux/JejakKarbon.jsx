import React, { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'jejak_karbon_v1_data';

const CATEGORIES = [
  {
    id: 'electricity',
    label: 'Tenaga Elektrik',
    unit: 'kWh',
    factor: 0.758, // kg CO2e / kWh (rujukan umum grid)
    color: '#f59e0b',
    defaultLimitMonthly: 250,
    placeholder: 'cth. 8.5',
  },
  {
    id: 'water',
    label: 'Air',
    unit: 'liter',
    factor: 0.000344, // kg CO2e / liter
    color: '#38bdf8',
    defaultLimitMonthly: 4500,
    placeholder: 'cth. 180',
  },
  {
    id: 'broadband',
    label: 'Internet Broadband',
    unit: 'jam',
    factor: 0.06, // kg CO2e / jam aktif
    color: '#a78bfa',
    defaultLimitMonthly: 240,
    placeholder: 'cth. 10',
  },
  {
    id: 'streaming',
    label: 'Streaming (Netflix dll.)',
    unit: 'jam',
    factor: 0.055, // kg CO2e / jam tontonan
    color: '#f43f5e',
    defaultLimitMonthly: 90,
    placeholder: 'cth. 3',
  },
];

function formatDateISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  return d.toISOString().slice(0, 10);
}

function seedLogs() {
  const logs = [];
  for (let i = 0; i < 365; i += 3) {
    const date = formatDateISO(i);
    const seasonal = 1 + 0.15 * Math.sin((i / 365) * Math.PI * 2);
    logs.push(
      { id: `${date}-el`, date, category: 'electricity', amount: Number((7.2 * seasonal + (i % 4)).toFixed(2)) },
      { id: `${date}-wa`, date, category: 'water', amount: Number((130 * seasonal + (i % 3) * 15).toFixed(1)) },
      { id: `${date}-bb`, date, category: 'broadband', amount: Number((7.5 + (i % 3)).toFixed(1)) },
      { id: `${date}-st`, date, category: 'streaming', amount: Number((2.2 + (i % 5) * 0.6).toFixed(1)) }
    );
  }
  return logs;
}

const DEFAULT_STATE = {
  userName: 'Pengguna Saya',
  logs: seedLogs(),
  monthlyLimits: {
    electricity: 250,
    water: 4500,
    broadband: 240,
    streaming: 90,
  },
  community: [
    { name: 'Aina (Rakan)', monthlyKg: 148.2 },
    { name: 'Faris (Rakan)', monthlyKg: 212.6 },
    { name: 'Mei Ling (Rakan)', monthlyKg: 176.4 },
  ],
};

function getRangeStart(period) {
  const now = new Date();
  if (period === 'daily') return formatDateISO(0);
  if (period === 'weekly') return formatDateISO(6);
  if (period === 'monthly') return formatDateISO(29);
  now.setFullYear(now.getFullYear() - 1);
  return now.toISOString().slice(0, 10);
}

function periodMultiplier(period) {
  if (period === 'daily') return 1 / 30;
  if (period === 'weekly') return 7 / 30;
  if (period === 'monthly') return 1;
  return 12;
}

export default function App() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return DEFAULT_STATE;
  });

  const [period, setPeriod] = useState('monthly');
  const [form, setForm] = useState({
    date: formatDateISO(0),
    category: 'electricity',
    amount: '',
  });
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }, [state]);

  const startDate = useMemo(() => getRangeStart(period), [period]);

  const filteredLogs = useMemo(
    () => state.logs.filter((l) => l.date >= startDate),
    [state.logs, startDate]
  );

  const summaryByCategory = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const catLogs = filteredLogs.filter((l) => l.category === cat.id);
      const totalUsage = catLogs.reduce((acc, l) => acc + Number(l.amount || 0), 0);
      const kgCO2 = totalUsage * cat.factor;
      const limitUnits = (state.monthlyLimits[cat.id] ?? cat.defaultLimitMonthly) * periodMultiplier(period);
      const ratio = limitUnits > 0 ? totalUsage / limitUnits : 0;
      return {
        ...cat,
        totalUsage,
        kgCO2,
        limitUnits,
        ratio,
        overLimit: totalUsage > limitUnits,
      };
    });
  }, [filteredLogs, state.monthlyLimits, period]);

  const totalKgCO2 = useMemo(
    () => summaryByCategory.reduce((acc, c) => acc + c.kgCO2, 0),
    [summaryByCategory]
  );

  const monthlyKgForLeaderboard = useMemo(() => {
    const mStart = formatDateISO(29);
    return state.logs
      .filter((l) => l.date >= mStart)
      .reduce((sum, l) => {
        const cat = CATEGORIES.find((c) => c.id === l.category);
        return sum + Number(l.amount || 0) * (cat ? cat.factor : 0);
      }, 0);
  }, [state.logs]);

  const alerts = summaryByCategory.filter((c) => c.overLimit);

  const trendPoints = useMemo(() => {
    const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : period === 'monthly' ? 30 : 12;
    if (period === 'yearly') {
      return Array.from({ length: 12 }, (_, idx) => {
        const d = new Date();
        d.setMonth(d.getMonth() - (11 - idx));
        const ym = d.toISOString().slice(0, 7);
        const kg = state.logs
          .filter((l) => l.date.startsWith(ym))
          .reduce((sum, l) => {
            const cat = CATEGORIES.find((c) => c.id === l.category);
            return sum + Number(l.amount || 0) * (cat ? cat.factor : 0);
          }, 0);
        return { label: ym.slice(5), value: kg };
      });
    }
    return Array.from({ length: days }, (_, idx) => {
      const offset = days - 1 - idx;
      const iso = formatDateISO(offset);
      const kg = state.logs
        .filter((l) => l.date === iso)
        .reduce((sum, l) => {
          const cat = CATEGORIES.find((c) => c.id === l.category);
          return sum + Number(l.amount || 0) * (cat ? cat.factor : 0);
        }, 0);
      return { label: iso.slice(5), value: kg };
    });
  }, [state.logs, period]);

  const maxTrend = Math.max(1, ...trendPoints.map((p) => p.value));

  function handleAddLog(e) {
    e.preventDefault();
    const num = Number(form.amount);
    if (!num || num <= 0) {
      setStatusMsg('Masukkan nilai penggunaan yang sah (> 0).');
      return;
    }
    const newEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: form.date,
      category: form.category,
      amount: num,
    };
    setState((prev) => ({ ...prev, logs: [newEntry, ...prev.logs] }));
    setForm((prev) => ({ ...prev, amount: '' }));
    setStatusMsg('Rekod penggunaan berjaya disimpan.');
  }

  function handleExportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jejak-karbon-${formatDateISO(0)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Fail JSON dieksport untuk dikongsi dengan rakan.');
  }

  function handleImportJSON(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.logs) && parsed.monthlyLimits) {
          setState({ ...DEFAULT_STATE, ...parsed });
          setStatusMsg('Data rakan berjaya diimport.');
        } else {
          setStatusMsg('Format JSON tidak sepadan.');
        }
      } catch {
        setStatusMsg('Gagal membaca fail JSON.');
      }
    };
    reader.readAsText(file);
  }

  const leaderboard = useMemo(() => {
    const combined = [
      ...state.community,
      { name: `${state.userName || 'Anda'} (Anda)`, monthlyKg: monthlyKgForLeaderboard, isMe: true },
    ];
    return combined.sort((a, b) => a.monthlyKg - b.monthlyKg);
  }, [state.community, state.userName, monthlyKgForLeaderboard]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-emerald-400">JejakKarbon</h1>
            <p className="text-sm text-slate-400">
              Pemantau bersepadu elektrik, air, broadband &amp; streaming dengan amaran had tersuai.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {['daily', 'weekly', 'monthly', 'yearly'].map((p) => {
              const labels = { daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan', yearly: 'Tahunan' };
              return (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                    period === p
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {labels[p]}
                </button>
              );
            })}
          </div>
        </header>

        {/* Alerts */}
        {alerts.length > 0 && (
          <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-4">
            <h2 className="font-semibold text-rose-300">
              Peringatan Pembaziran: {alerts.length} kategori melebihi had!
            </h2>
            <ul className="mt-2 text-sm text-rose-200 list-disc list-inside space-y-1">
              {alerts.map((a) => (
                <li key={a.id}>
                  <strong>{a.label}</strong>: {a.totalUsage.toFixed(1)} {a.unit} (had tempoh ini:{' '}
                  {a.limitUnits.toFixed(1)} {a.unit})
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {summaryByCategory.map((cat) => {
            const pct = Math.min(100, Math.round(cat.ratio * 100));
            return (
              <div key={cat.id} className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-300">{cat.label}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      cat.overLimit ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {pct}% had
                  </span>
                </div>
                <div className="text-2xl font-bold">{cat.kgCO2.toFixed(2)} kg CO₂e</div>
                <div className="text-xs text-slate-400">
                  {cat.totalUsage.toFixed(1)} / {cat.limitUnits.toFixed(1)} {cat.unit}
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: cat.overLimit ? '#f43f5e' : cat.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </section>

        {/* Chart + Input Form */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold">Trend Pelepasan Karbon</h2>
              <span className="text-sm text-emerald-400 font-semibold">
                Jumlah: {totalKgCO2.toFixed(2)} kg CO₂e
              </span>
            </div>
            <div className="h-56 flex items-end gap-1.5 pt-4 border-b border-slate-800">
              {trendPoints.map((pt, i) => {
                const heightPct = Math.max(4, Math.round((pt.value / maxTrend) * 100));
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      title={`${pt.label}: ${pt.value.toFixed(2)} kg CO₂e`}
                      className="w-full rounded-t bg-emerald-500/80 hover:bg-emerald-400 transition"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[10px] text-slate-500 truncate w-full text-center">{pt.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleAddLog} className="rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-lg font-semibold">Tambah Rekod Penggunaan</h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tarikh</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Sumber</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({c.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Jumlah Penggunaan</label>
              <input
                type="number"
                step="any"
                placeholder="cth. 12.5"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2 text-sm"
            >
              Simpan Rekod
            </button>
            {statusMsg && <p className="text-xs text-emerald-300">{statusMsg}</p>}
          </form>
        </section>

        {/* Limits + Community & Sharing */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-lg font-semibold">Tetapan Had Bulanan (Amaran)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CATEGORIES.map((cat) => (
                <div key={cat.id} className="space-y-1">
                  <label className="text-xs text-slate-400">
                    {cat.label} ({cat.unit}/bulan)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={state.monthlyLimits[cat.id] ?? cat.defaultLimitMonthly}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        monthlyLimits: {
                          ...prev.monthlyLimits,
                          [cat.id]: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-lg font-semibold">Perkongsian &amp; Papan Pendahulu (30 Hari)</h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={state.userName}
                onChange={(e) => setState((prev) => ({ ...prev, userName: e.target.value }))}
                placeholder="Nama anda"
                className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={handleExportJSON}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-sm"
              >
                Eksport JSON
              </button>
              <label className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-sm cursor-pointer text-center">
                Import JSON
                <input type="file" accept="application/json" onChange={handleImportJSON} className="hidden" />
              </label>
            </div>

            <div className="space-y-2">
              {leaderboard.map((row, idx) => (
                <div
                  key={`${row.name}-${idx}`}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
                    row.isMe ? 'bg-emerald-500/15 border border-emerald-500/40' : 'bg-slate-800/70'
                  }`}
                >
                  <span>
                    #{idx + 1} {row.name}
                  </span>
                  <span className="font-semibold">{row.monthlyKg.toFixed(1)} kg CO₂e</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
