import React, { useState, useEffect, useMemo } from "react";
import {
  Leaf,
  Zap,
  Droplets,
  Wifi,
  Tv,
  Car,
  AlertTriangle,
  Bell,
  Plus,
  Share2,
  Download,
  Upload,
  Settings,
  Users,
  BarChart3,
  Trash2,
  CheckCircle2,
  Copy,
  Check,
  TrendingUp,
  Calendar,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

/**
 * JejakKarbon - Aplikasi Pemantauan Jejak Karbon Bersepadu (Bahasa Melayu)
 * Ciri utama:
 * - Kategori: Elektrik (kWh), Air (m³), Broadband (GB), Streaming (jam), Pengangkutan (km)
 * - Tempoh: Harian, Mingguan, Bulanan, Tahunan (Setahun)
 * - Sistem amaran & had tersuai (kuning hampir had, merah melebihi had)
 * - Kalkulator & borang kemasukan data dengan faktor pelepasan CO2e boleh suai (lalai Malaysia/TNB)
 * - Kongsi & rakan: Eksport/Import JSON & CSV, pautan ringkas berkod, papan pendahulu rakan
 * - Simpanan automatik ke localStorage + data contoh realistik
 */

const STORAGE_KEY = "jejakkarbon_state_v1";

const CATEGORIES = [
  {
    id: "electricity",
    label: "Tenaga Elektrik",
    unit: "kWh",
    defaultFactor: 0.758, // kg CO2e / kWh (anggaran grid TNB Malaysia)
    color: "#10b981",
    bgClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: Zap,
    hint: "Contoh: Aircond, peti sejuk, lampu, pengecas EV.",
  },
  {
    id: "water",
    label: "Air",
    unit: "m³",
    defaultFactor: 0.419, // kg CO2e / m³
    color: "#0ea5e9",
    bgClass: "bg-sky-50 text-sky-700 border-sky-200",
    icon: Droplets,
    hint: "1 m³ bersamaan 1,000 liter air paip.",
  },
  {
    id: "broadband",
    label: "Internet Broadband",
    unit: "GB",
    defaultFactor: 0.06, // kg CO2e / GB
    color: "#8b5cf6",
    bgClass: "bg-violet-50 text-violet-700 border-violet-200",
    icon: Wifi,
    hint: "Muat turun, kerja awan, panggilan video.",
  },
  {
    id: "streaming",
    label: "Streaming (Netflix dll.)",
    unit: "jam",
    defaultFactor: 0.44, // kg CO2e / jam (HD/4K purata)
    color: "#f59e0b",
    bgClass: "bg-amber-50 text-amber-700 border-amber-200",
    icon: Tv,
    hint: "Netflix, YouTube, Disney+ dalam kualiti HD/4K.",
  },
  {
    id: "transport",
    label: "Pengangkutan / Bahan Api",
    unit: "km",
    defaultFactor: 0.192, // kg CO2e / km (kereta petrol purata)
    color: "#ef4444",
    bgClass: "bg-rose-50 text-rose-700 border-rose-200",
    icon: Car,
    hint: "Perjalanan kereta petrol, e-hailing, motosikal.",
  },
];

const PERIODS = [
  { id: "daily", label: "Harian", days: 1 },
  { id: "weekly", label: "Mingguan", days: 7 },
  { id: "monthly", label: "Bulanan", days: 30 },
  { id: "yearly", label: "Setahun (Tahunan)", days: 365 },
];

const DEFAULT_FACTORS = CATEGORIES.reduce((acc, c) => {
  acc[c.id] = c.defaultFactor;
  return acc;
}, {});

const DEFAULT_LIMITS = {
  overall: { daily: 18, weekly: 115, monthly: 460, yearly: 5400 }, // kg CO2e
  byCategory: {
    electricity: { daily: 9, weekly: 58, monthly: 230, yearly: 2700 },
    water: { daily: 1.2, weekly: 8, monthly: 32, yearly: 380 },
    broadband: { daily: 1.5, weekly: 10, monthly: 40, yearly: 480 },
    streaming: { daily: 2.2, weekly: 14, monthly: 56, yearly: 650 },
    transport: { daily: 5, weekly: 32, monthly: 130, yearly: 1500 },
  },
};

function formatDateISO(date) {
  return date.toISOString().slice(0, 10);
}

function generateSampleLogs() {
  const logs = [];
  const today = new Date();

  // Jana 45 hari rekod harian + beberapa rekod bulanan lalu untuk graf tahunan yang bermakna
  for (let i = 0; i < 45; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = formatDateISO(d);
    const wave = Math.sin(i * 0.45) * 0.22 + 1;
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;

    logs.push({
      id: `log-el-${i}`,
      date: dateStr,
      category: "electricity",
      amount: Number((10.5 * wave + (isWeekend ? 2.2 : 0)).toFixed(2)),
      note: isWeekend ? "Hujung minggu - aircond & rumah" : "Penggunaan rumah harian",
    });

    logs.push({
      id: `log-wa-${i}`,
      date: dateStr,
      category: "water",
      amount: Number((0.55 * wave).toFixed(2)),
      note: "Air domestik",
    });

    logs.push({
      id: `log-bb-${i}`,
      date: dateStr,
      category: "broadband",
      amount: Number((14 * wave).toFixed(1)),
      note: "Kerja & belajar dalam talian",
    });

    logs.push({
      id: `log-st-${i}`,
      date: dateStr,
      category: "streaming",
      amount: Number((isWeekend ? 4.5 : 2.1).toFixed(1)),
      note: isWeekend ? "Maraton siri Netflix" : "Tontonan malam",
    });

    logs.push({
      id: `log-tr-${i}`,
      date: dateStr,
      category: "transport",
      amount: Number((isWeekend ? 36 : 18).toFixed(1)),
      note: isWeekend ? "Bersiar-siar / keluarga" : "Ulang-alik kerja",
    });
  }

  // Tambah rekod bulanan ringkas untuk bulan-bulan sebelumnya dalam tahun semasa
  const year = today.getFullYear();
  for (let m = 0; m < 10; m++) {
    const dateStr = `${year}-${String(m + 1).padStart(2, "0")}-15`;
    if (new Date(dateStr) < new Date(today.getFullYear(), today.getMonth(), 1) - 45 * 86400000) {
      logs.push(
        { id: `hist-el-${m}`, date: dateStr, category: "electricity", amount: 265, note: "Rekod bulanan" },
        { id: `hist-wa-${m}`, date: dateStr, category: "water", amount: 15, note: "Rekod bulanan" },
        { id: `hist-bb-${m}`, date: dateStr, category: "broadband", amount: 340, note: "Rekod bulanan" },
        { id: `hist-st-${m}`, date: dateStr, category: "streaming", amount: 72, note: "Rekod bulanan" },
        { id: `hist-tr-${m}`, date: dateStr, category: "transport", amount: 540, note: "Rekod bulanan" }
      );
    }
  }

  return logs;
}

const DEFAULT_FRIENDS = [
  { id: "f-1", name: "Aina Razak", city: "Shah Alam", monthlyKg: 365, sharedAt: "2026-12-10" },
  { id: "f-2", name: "Farid Hakim", city: "George Town", monthlyKg: 448, sharedAt: "2026-12-14" },
  { id: "f-3", name: "Mei Ling", city: "Johor Bahru", monthlyKg: 312, sharedAt: "2026-12-18" },
];

function getStatusBadge(ratio) {
  if (ratio >= 1) {
    return {
      label: "Melebihi Had",
      classes: "bg-red-100 text-red-800 border-red-200",
      barClass: "bg-red-500",
      level: "danger",
    };
  }
  if (ratio >= 0.8) {
    return {
      label: "Hampir Had",
      classes: "bg-amber-100 text-amber-800 border-amber-200",
      barClass: "bg-amber-500",
      level: "warning",
    };
  }
  return {
    label: "Selamat",
    classes: "bg-emerald-100 text-emerald-800 border-emerald-200",
    barClass: "bg-emerald-500",
    level: "safe",
  };
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Ralat tidak dijangka." };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-red-700 mb-2">Ralat Aplikasi</h2>
            <p className="text-sm text-slate-600 mb-4">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
            >
              Muat Semula
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function JejakKarbonApp() {
  const [activeTab, setActiveTab] = useState("dashboard"); // dashboard | logs | limits | share
  const [period, setPeriod] = useState("monthly"); // daily | weekly | monthly | yearly
  const [profileName, setProfileName] = useState("Pengguna Peribadi");
  const [profileCity, setProfileCity] = useState("Seremban / Siliau");
  const [logs, setLogs] = useState(() => generateSampleLogs());
  const [factors, setFactors] = useState(DEFAULT_FACTORS);
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [friends, setFriends] = useState(DEFAULT_FRIENDS);
  const [toast, setToast] = useState(null);

  // Borang tambah rekod
  const [formCategory, setFormCategory] = useState("electricity");
  const [formAmount, setFormAmount] = useState("");
  const [formDate, setFormDate] = useState(() => formatDateISO(new Date()));
  const [formNote, setFormNote] = useState("");

  // Kongsi & rakan
  const [shareLink, setShareLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState("");
  const [friendName, setFriendName] = useState("");
  const [friendCity, setFriendCity] = useState("");
  const [friendKg, setFriendKg] = useState("");

  // Muat dari localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.profileName) setProfileName(parsed.profileName);
      if (parsed.profileCity) setProfileCity(parsed.profileCity);
      if (Array.isArray(parsed.logs) && parsed.logs.length > 0) setLogs(parsed.logs);
      if (parsed.factors) setFactors((prev) => ({ ...prev, ...parsed.factors }));
      if (parsed.limits) setLimits(parsed.limits);
      if (Array.isArray(parsed.friends)) setFriends(parsed.friends);
    } catch (err) {
      console.error("Gagal memuatkan data localStorage:", err);
    }
  }, []);

  // Simpan ke localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          profileName,
          profileCity,
          logs,
          factors,
          limits,
          friends,
        })
      );
    } catch (err) {
      console.error("Gagal menyimpan ke localStorage:", err);
    }
  }, [profileName, profileCity, logs, factors, limits, friends]);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  // Penapisan tarikh mengikut tempoh
  const periodRange = useMemo(() => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    const start = new Date(end);

    if (period === "daily") {
      start.setHours(0, 0, 0, 0);
    } else if (period === "weekly") {
      start.setDate(end.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    } else if (period === "monthly") {
      start.setDate(end.getDate() - 29);
      start.setHours(0, 0, 0, 0);
    } else {
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
    }
    return { start, end };
  }, [period]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      const d = new Date(l.date + "T12:00:00");
      return d >= periodRange.start && d <= periodRange.end;
    });
  }, [logs, periodRange]);

  // Pengiraan CO2e mengikut kategori
  const categoryStats = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const catLogs = filteredLogs.filter((l) => l.category === cat.id);
      const usage = catLogs.reduce((sum, l) => sum + Number(l.amount || 0), 0);
      const factor = Number(factors[cat.id] ?? cat.defaultFactor);
      const kg = usage * factor;
      const limitKg = limits.byCategory?.[cat.id]?.[period] ?? 100;
      const ratio = limitKg > 0 ? kg / limitKg : 0;
      const status = getStatusBadge(ratio);
      return {
        ...cat,
        usage: Number(usage.toFixed(2)),
        factor,
        kg: Number(kg.toFixed(2)),
        limitKg,
        ratio,
        status,
      };
    });
  }, [filteredLogs, factors, limits, period]);

  const totalKg = useMemo(
    () => Number(categoryStats.reduce((sum, c) => sum + c.kg, 0).toFixed(2)),
    [categoryStats]
  );

  const overallLimit = limits.overall?.[period] ?? 460;
  const overallRatio = overallLimit > 0 ? totalKg / overallLimit : 0;
  const overallStatus = getStatusBadge(overallRatio);

  // Senarai amaran aktif
  const alerts = useMemo(() => {
    const list = [];
    if (overallRatio >= 0.8) {
      list.push({
        id: "overall-alert",
        level: overallRatio >= 1 ? "danger" : "warning",
        title:
          overallRatio >= 1
            ? "Amaran: Jumlah Jejak Karbon Melebihi Had!"
            : "Peringatan: Jumlah Jejak Karbon Hampir Had",
        detail: `${totalKg.toFixed(1)} kg CO2e daripada had ${overallLimit} kg CO2e (${Math.round(
          overallRatio * 100
        )}%) untuk tempoh ${PERIODS.find((p) => p.id === period)?.label.toLowerCase()}.`,
      });
    }
    categoryStats.forEach((c) => {
      if (c.ratio >= 0.8) {
        list.push({
          id: `cat-${c.id}`,
          level: c.ratio >= 1 ? "danger" : "warning",
          title: `${c.label}: ${c.ratio >= 1 ? "Melebihi Had" : "Hampir Had"}`,
          detail: `${c.kg.toFixed(1)} kg CO2e (${c.usage} ${c.unit}) vs had ${c.limitKg} kg CO2e.`,
        });
      }
    });
    return list;
  }, [overallRatio, totalKg, overallLimit, categoryStats, period]);

  // Data graf garis/area mengikut tempoh
  const trendData = useMemo(() => {
    const map = new Map();

    if (period === "yearly") {
      const months = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
      months.forEach((m, idx) => {
        map.set(idx, { label: m, kg: 0, limit: Number((overallLimit / 12).toFixed(1)) });
      });
      filteredLogs.forEach((l) => {
        const mIdx = new Date(l.date + "T12:00:00").getMonth();
        const kg = Number(l.amount || 0) * Number(factors[l.category] ?? 0);
        const cur = map.get(mIdx);
        if (cur) cur.kg = Number((cur.kg + kg).toFixed(2));
      });
      return Array.from(map.values());
    }

    const daysCount = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
    const now = new Date();
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = formatDateISO(d);
      map.set(iso, {
        label: iso.slice(5),
        kg: 0,
        limit: Number((overallLimit / daysCount).toFixed(1)),
      });
    }
    filteredLogs.forEach((l) => {
      const entry = map.get(l.date);
      if (entry) {
        const kg = Number(l.amount || 0) * Number(factors[l.category] ?? 0);
        entry.kg = Number((entry.kg + kg).toFixed(2));
      }
    });
    return Array.from(map.values());
  }, [filteredLogs, factors, period, overallLimit]);

  // Tambah rekod baharu
  const handleAddLog = (e) => {
    e.preventDefault();
    const num = parseFloat(formAmount);
    if (Number.isNaN(num) || num <= 0) {
      showToast("Sila masukkan nilai penggunaan yang sah (> 0).", "error");
      return;
    }
    const newLog = {
      id: `log-${Date.now()}`,
      date: formDate || formatDateISO(new Date()),
      category: formCategory,
      amount: num,
      note: formNote.trim() || "Rekod manual",
    };
    setLogs((prev) => [newLog, ...prev]);
    setFormAmount("");
    setFormNote("");
    showToast("Rekod penggunaan berjaya ditambah!");
  };

  const handleDeleteLog = (id) => {
    setLogs((prev) => prev.filter((l) => l.id !== id));
    showToast("Rekod dipadam.");
  };

  // Eksport CSV
  const handleExportCSV = () => {
    const header = "Tarikh,Kategori,Jumlah,Unit,Faktor_CO2e,Anggaran_kgCO2e,Catatan\n";
    const rows = logs
      .map((l) => {
        const cat = CATEGORIES.find((c) => c.id === l.category);
        const factor = factors[l.category] ?? cat?.defaultFactor ?? 0;
        const kg = (Number(l.amount || 0) * factor).toFixed(2);
        return `"${l.date}","${cat?.label || l.category}",${l.amount},"${cat?.unit || ""}",${factor},${kg},"${(
          l.note || ""
        ).replace(/"/g, '""')}"`;
      })
      .join("\n");

    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jejakkarbon-${formatDateISO(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Laporan CSV berjaya dimuat turun.");
  };

  // Eksport JSON
  const handleExportJSON = () => {
    const payload = {
      app: "JejakKarbon",
      exportedAt: new Date().toISOString(),
      profile: { name: profileName, city: profileCity },
      factors,
      limits,
      logs,
      friends,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jejakkarbon-backup-${formatDateISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Sandaran JSON berjaya dimuat turun.");
  };

  // Import JSON
  const handleImportJSON = () => {
    try {
      const parsed = JSON.parse(importText);
      if (parsed.profile?.name) setProfileName(parsed.profile.name);
      if (parsed.profile?.city) setProfileCity(parsed.profile.city);
      if (Array.isArray(parsed.logs)) setLogs(parsed.logs);
      if (parsed.factors) setFactors((prev) => ({ ...prev, ...parsed.factors }));
      if (parsed.limits) setLimits(parsed.limits);
      if (Array.isArray(parsed.friends)) setFriends(parsed.friends);
      setImportText("");
      showToast("Data JSON berjaya diimport!");
    } catch {
      showToast("Format JSON tidak sah. Sila semak semula.", "error");
    }
  };

  // Jana pautan kongsi ringkas
  const handleGenerateShareLink = () => {
    const summary = {
      n: profileName,
      c: profileCity,
      p: period,
      kg: totalKg,
      t: formatDateISO(new Date()),
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(summary))));
    const url = `${window.location.origin}${window.location.pathname}?jk_share=${encoded}`;
    setShareLink(url);
    showToast("Pautan ringkas perkongsian dijana!");
  };

  const handleCopyShareLink = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showToast("Pautan disalin ke papan keratan.");
    } catch {
      showToast("Gagal menyalin pautan secara automatik.", "error");
    }
  };

  const handleAddFriend = (e) => {
    e.preventDefault();
    const kg = parseFloat(friendKg);
    if (!friendName.trim() || Number.isNaN(kg) || kg <= 0) {
      showToast("Sila isi nama rakan dan nilai kg CO2e bulanan yang sah.", "error");
      return;
    }
    setFriends((prev) => [
      ...prev,
      {
        id: `f-${Date.now()}`,
        name: friendName.trim(),
        city: friendCity.trim() || "Malaysia",
        monthlyKg: kg,
        sharedAt: formatDateISO(new Date()),
      },
    ]);
    setFriendName("");
    setFriendCity("");
    setFriendKg("");
    showToast("Rakan ditambah ke papan pendahulu!");
  };

  const handleResetDemo = () => {
    setLogs(generateSampleLogs());
    setFactors(DEFAULT_FACTORS);
    setLimits(DEFAULT_LIMITS);
    setFriends(DEFAULT_FRIENDS);
    showToast("Data contoh telah ditetapkan semula.");
  };

  // Papan pendahulu (termasuk pengguna semasa)
  const leaderboard = useMemo(() => {
    const monthlyLogs = logs.filter((l) => {
      const d = new Date(l.date + "T12:00:00");
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 29);
      return d >= cutoff;
    });
    const myMonthlyKg = Number(
      monthlyLogs
        .reduce((sum, l) => sum + Number(l.amount || 0) * Number(factors[l.category] ?? 0), 0)
        .toFixed(1)
    );

    const combined = [
      {
        id: "me",
        name: `${profileName} (Anda)`,
        city: profileCity,
        monthlyKg: myMonthlyKg,
        isMe: true,
      },
      ...friends.map((f) => ({ ...f, isMe: false })),
    ];
    return combined.sort((a, b) => a.monthlyKg - b.monthlyKg);
  }, [logs, factors, profileName, profileCity, friends]);

  // Kalkulator pantas preview
  const previewKg = useMemo(() => {
    const val = parseFloat(formAmount);
    if (Number.isNaN(val) || val <= 0) return 0;
    return Number((val * (factors[formCategory] ?? 0)).toFixed(2));
  }, [formAmount, formCategory, factors]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50/70 via-slate-50 to-teal-50/60 text-slate-800">
      {/* Toast Notifikasi */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium border ${
            toast.type === "error"
              ? "bg-red-600 text-white border-red-700"
              : "bg-emerald-900 text-emerald-50 border-emerald-700"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-white/90 border-b border-emerald-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Leaf className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-emerald-950">JejakKarbon</h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Bersepadu
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {profileName} • {profileCity}
              </p>
            </div>
          </div>

          {/* Navigasi Tab */}
          <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
            {[
              { id: "dashboard", label: "Papan Pemuka", icon: BarChart3 },
              { id: "logs", label: "Rekod & Kalkulator", icon: Plus },
              { id: "limits", label: "Had & Faktor CO2e", icon: Settings },
              { id: "share", label: "Kongsi & Rakan", icon: Share2 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition whitespace-nowrap ${
                    active
                      ? "bg-white text-emerald-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Pemilih Tempoh Global */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span className="font-medium text-slate-800">Tempoh Pemantauan:</span>
            <span className="hidden md:inline text-slate-400">
              ({formatDateISO(periodRange.start)} hingga {formatDateISO(periodRange.end)})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                  period === p.id
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Banner Amaran Aktif */}
        {alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.map((al) => (
              <div
                key={al.id}
                className={`flex items-start gap-3 p-4 rounded-2xl border ${
                  al.level === "danger"
                    ? "bg-red-50 border-red-200 text-red-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <AlertTriangle
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    al.level === "danger" ? "text-red-600" : "text-amber-600"
                  }`}
                />
                <div className="flex-1">
                  <div className="font-semibold text-sm">{al.title}</div>
                  <div className="text-xs opacity-90 mt-0.5">{al.detail}</div>
                </div>
                <Bell className="w-4 h-4 opacity-60 shrink-0" />
              </div>
            ))}
          </div>
        )}

        {/* TAB 1: PAPAN PEMUKA */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* Kad Ringkasan Utama */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Jumlah Jejak Karbon
                  </span>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${overallStatus.classes}`}>
                    {overallStatus.label}
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-slate-900">{totalKg.toFixed(1)}</span>
                  <span className="text-sm font-medium text-slate-500">kg CO2e</span>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-slate-500 mb-1">
                    <span>Had: {overallLimit} kg CO2e</span>
                    <span>{Math.round(overallRatio * 100)}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${overallStatus.barClass}`}
                      style={{ width: `${Math.min(100, overallRatio * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Penyumbang Tertinggi
                  </span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                {(() => {
                  const top = [...categoryStats].sort((a, b) => b.kg - a.kg)[0];
                  return (
                    <>
                      <div className="text-2xl font-bold text-slate-900">{top?.label}</div>
                      <p className="text-sm text-slate-600 mt-1">
                        {top?.kg.toFixed(1)} kg CO2e ({top?.usage} {top?.unit})
                      </p>
                      <p className="text-xs text-emerald-700 mt-2">
                        Tip: Kurangkan {top?.label.toLowerCase()} sebanyak 15% untuk jimat karbon.
                      </p>
                    </>
                  );
                })()}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Status Peringatan
                  </span>
                  <Sparkles className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-2xl font-bold text-slate-900">{alerts.length} Amaran</div>
                <p className="text-sm text-slate-600 mt-1">
                  {alerts.length === 0
                    ? "Semua kategori berada dalam had selamat."
                    : "Semak kategori yang hampir atau melebihi had."}
                </p>
                <button
                  onClick={() => setActiveTab("logs")}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah rekod penggunaan hari ini
                </button>
              </div>
            </div>

            {/* Grid Kategori Sumber */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {categoryStats.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div
                    key={cat.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${cat.bgClass}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cat.status.classes}`}>
                          {cat.status.label}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{cat.label}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {cat.usage} {cat.unit}
                      </p>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <div className="flex items-baseline justify-between">
                        <span className="text-lg font-bold text-slate-900">{cat.kg.toFixed(1)}</span>
                        <span className="text-[11px] text-slate-400">/ {cat.limitKg} kg</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                        <div
                          className={`h-full ${cat.status.barClass}`}
                          style={{ width: `${Math.min(100, cat.ratio * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Graf Interaktif */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Aliran Pelepasan Karbon ({PERIODS.find((p) => p.id === period)?.label})
                    </h2>
                    <p className="text-xs text-slate-500">Perbandingan kg CO2e sebenar berbanding sasaran purata</p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData}>
                      <defs>
                        <linearGradient id="kgGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#64748b" />
                      <YAxis tick={{ fontSize: 12 }} stroke="#64748b" />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="kg"
                        name="Sebenar (kg CO2e)"
                        stroke="#059669"
                        strokeWidth={2.5}
                        fill="url(#kgGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="limit"
                        name="Sasaran Had"
                        stroke="#f59e0b"
                        strokeWidth={1.8}
                        strokeDasharray="5 5"
                        fill="none"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900 mb-1">Agihan Mengikut Sumber</h2>
                <p className="text-xs text-slate-500 mb-4">Peratusan kg CO2e mengikut kategori</p>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryStats}
                        dataKey="kg"
                        nameKey="label"
                        cx="50%"
                        cy="46%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {categoryStats.map((entry) => (
                          <Cell key={entry.id} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: REKOD & KALKULATOR */}
        {activeTab === "logs" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddLog}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4 h-fit"
            >
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">Kalkulator & Tambah Rekod</h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kategori Sumber</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({c.unit})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {CATEGORIES.find((c) => c.id === formCategory)?.hint}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Jumlah ({CATEGORIES.find((c) => c.id === formCategory)?.unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="cth: 12.5"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tarikh</label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Catatan (Pilihan)</label>
                <input
                  type="text"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="cth: Aircond malam, kerja jauh..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-900">Anggaran Pelepasan:</span>
                <span className="text-base font-bold text-emerald-700">{previewKg} kg CO2e</span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition"
              >
                Simpan Rekod Penggunaan
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Senarai Rekod ({filteredLogs.length})</h2>
                  <p className="text-xs text-slate-500">Rekod dalam tempoh terpilih</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[520px]">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-3">Tarikh</th>
                      <th className="py-2.5 px-3">Kategori</th>
                      <th className="py-2.5 px-3">Jumlah</th>
                      <th className="py-2.5 px-3">CO2e</th>
                      <th className="py-2.5 px-3">Catatan</th>
                      <th className="py-2.5 pl-2 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLogs.slice(0, 80).map((log) => {
                      const cat = CATEGORIES.find((c) => c.id === log.category);
                      const kg = (Number(log.amount || 0) * Number(factors[log.category] ?? 0)).toFixed(2);
                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-slate-600">{log.date}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-800">
                            {cat?.label || log.category}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                            {log.amount} {cat?.unit}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-emerald-700">
                            {kg} kg
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-500 max-w-[200px] truncate">
                            {log.note}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              onClick={() => handleDeleteLog(log.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                              title="Padam"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: HAD & FAKTOR CO2e */}
        {activeTab === "limits" && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-1">
                Had Keseluruhan (kg CO2e) Mengikut Tempoh
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Amaran kuning dipaparkan pada 80% had, dan amaran merah pada 100% ke atas.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {PERIODS.map((p) => (
                  <div key={p.id}>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">{p.label}</label>
                    <input
                      type="number"
                      min="1"
                      value={limits.overall[p.id]}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setLimits((prev) => ({
                          ...prev,
                          overall: { ...prev.overall, [p.id]: val },
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Faktor Pelepasan CO2e & Had Kategori ({PERIODS.find((p) => p.id === period)?.label})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Nilai lalai dioptimumkan untuk konteks Malaysia (termasuk anggaran grid TNB).
                  </p>
                </div>
                <button
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Set Semula Lalai
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {CATEGORIES.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="font-bold text-sm text-slate-900">{c.label}</div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">
                        Faktor (kg CO2e / {c.unit})
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={factors[c.id]}
                        onChange={(e) =>
                          setFactors((prev) => ({
                            ...prev,
                            [c.id]: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">
                        Had {PERIODS.find((p) => p.id === period)?.label} (kg CO2e)
                      </label>
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={limits.byCategory[c.id]?.[period] ?? 0}
                        onChange={(e) => {
                          const val = Math.max(0.1, Number(e.target.value) || 0.1);
                          setLimits((prev) => ({
                            ...prev,
                            byCategory: {
                              ...prev.byCategory,
                              [c.id]: { ...prev.byCategory[c.id], [period]: val },
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: KONGSI & RAKAN */}
        {activeTab === "share" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-6">
              {/* Profil & Perkongsian */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
                <h2 className="text-base font-bold text-slate-900">Profil & Kongsi Dengan Rakan</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Profil</label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Lokasi / Bandar</label>
                    <input
                      type="text"
                      value={profileCity}
                      onChange={(e) => setProfileCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleGenerateShareLink}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold"
                  >
                    <Share2 className="w-4 h-4" /> Jana Pautan Ringkas
                  </button>
                  <button
                    onClick={handleExportJSON}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="w-4 h-4" /> Eksport JSON
                  </button>
                  <button
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="w-4 h-4" /> Eksport CSV
                  </button>
                </div>

                {shareLink && (
                  <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                    <input
                      readOnly
                      value={shareLink}
                      className="flex-1 bg-transparent text-xs text-emerald-950 outline-none"
                    />
                    <button
                      onClick={handleCopyShareLink}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-medium"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? "Disalin" : "Salin"}
                    </button>
                  </div>
                )}
              </div>

              {/* Import JSON */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <Upload className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">Import Data Rakan / Sandaran (JSON)</h3>
                </div>
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='Tampal kandungan JSON yang dikongsi oleh rakan di sini...'
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                <button
                  onClick={handleImportJSON}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  Import JSON
                </button>
              </div>
            </div>

            {/* Papan Pendahulu Rakan */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4 h-fit">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">Papan Pendahulu Komuniti (30 Hari)</h2>
                  <p className="text-xs text-slate-500">Kedudukan berdasarkan jejak karbon terendah (kg CO2e)</p>
                </div>
              </div>

              <div className="space-y-2.5">
                {leaderboard.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      item.isMe
                        ? "bg-emerald-50/80 border-emerald-300"
                        : "bg-slate-50/70 border-slate-200/70"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-700">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500">{item.city}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-emerald-700">{item.monthlyKg} kg</div>
                      <div className="text-[11px] text-slate-400">CO2e / bulan</div>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddFriend} className="pt-3 border-t border-slate-100 space-y-3">
                <div className="text-xs font-semibold text-slate-700">Tambah Skor Rakan Secara Manual</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={friendName}
                    onChange={(e) => setFriendName(e.target.value)}
                    placeholder="Nama rakan"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={friendCity}
                    onChange={(e) => setFriendCity(e.target.value)}
                    placeholder="Bandar"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={friendKg}
                    onChange={(e) => setFriendKg(e.target.value)}
                    placeholder="kg CO2e"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Tambah ke Papan Pendahulu
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <JejakKarbonApp />
    </ErrorBoundary>
  );
}
