'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Printer,
  ExternalLink,
  Copy,
  Check,
  UtensilsCrossed,
  Sun,
  Moon,
} from 'lucide-react';

interface SessionData {
  restaurantId: string;
  restaurantName: string;
  city: string;
  totalTables: number;
  role: 'owner' | 'staff';
}

type UiThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'restrosync_ui_theme';

export default function TableQRCodesPage() {
  const router = useRouter();
  const [uiTheme, setUiTheme] = useState<UiThemeMode>('dark');
  const [session, setSession] = useState<SessionData | null>(null);
  const [origin, setOrigin] = useState('');
  const [copiedTable, setCopiedTable] = useState<number | null>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setUiTheme(savedTheme);
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const handleToggleTheme = (nextTheme?: UiThemeMode) => {
    setUiTheme((prev) => {
      const target: UiThemeMode =
        nextTheme ?? (prev === 'dark' ? 'light' : 'dark');
      try {
        localStorage.setItem(THEME_STORAGE_KEY, target);
        document.documentElement.setAttribute('data-theme', target);
      } catch {
        // Ignore storage write error
      }
      return target;
    });
  };

  const isDark = uiTheme === 'dark';

  useEffect(() => {
    const saved = localStorage.getItem('restro_session');
    if (!saved) {
      router.push('/');
      return;
    }
    const parsed: SessionData = JSON.parse(saved);
    if (parsed.role !== 'owner') {
      router.push('/dashboard');
      return;
    }
    setSession(parsed);
    setOrigin(window.location.origin);
  }, [router]);

  const handleCopyUrl = (tableNum: number, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedTable(tableNum);
    setTimeout(() => setCopiedTable(null), 2000);
  };

  const handlePrintAll = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  if (!session || !origin) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          isDark ? 'bg-[#0d1322] text-slate-300' : 'bg-slate-50 text-slate-500'
        }`}
      >
        <p className="font-medium text-sm lg:text-base">
          Generating Table QR Codes...
        </p>
      </div>
    );
  }

  const tablesArray = Array.from({ length: session.totalTables }, (_, i) => i + 1);

  return (
    <div
      className={`min-h-screen w-full pb-16 text-sm lg:text-[15px] overflow-x-clip transition-colors print:bg-white print:text-slate-900 print:pb-0 print:overflow-visible ${
        isDark
          ? 'bg-[#0d1322] text-slate-100'
          : 'bg-slate-50 text-slate-900'
      }`}
    >
      <style jsx>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          html,
          body {
            background: #ffffff !important;
            color: #0f172a !important;
            overflow: visible !important;
            height: auto !important;
          }
          .rs-qr-print-grid {
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            gap: 12px !important;
            width: 100% !important;
          }
          .rs-qr-print-card {
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            background: #ffffff !important;
            color: #0f172a !important;
            border: 1.5px solid #cbd5e1 !important;
            border-radius: 14px !important;
            padding: 12px !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Full-Width Sticky Header (Hidden when printing) */}
      <header
        className={`w-full border-b sticky top-0 z-30 backdrop-blur-md transition-colors print:hidden ${
          isDark
            ? 'bg-[#121a2e]/95 border-slate-800/90'
            : 'bg-white/95 border-slate-200'
        }`}
      >
        <div className="w-full px-3 sm:px-6 min-h-16 lg:min-h-[68px] py-2 flex items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className={`p-2 rounded-xl transition shrink-0 cursor-pointer ${
                isDark
                  ? 'hover:bg-[#18223a] text-slate-300 hover:text-white'
                  : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg lg:text-xl font-extrabold truncate">
                Table QR Codes
              </h1>
              <p
                className={`text-xs lg:text-[13px] truncate ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {session.restaurantName} • {session.totalTables} Tables
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Theme Switcher"
              className={`inline-flex items-center p-1 rounded-xl border shrink-0 ${
                isDark
                  ? 'bg-[#18223a] border-slate-700/80'
                  : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => handleToggleTheme('dark')}
                title="Dark Theme"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Dark</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleTheme('light')}
                title="Light Theme"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  !isDark
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="hidden sm:inline">Light</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrintAll}
              className="bg-orange-600 hover:bg-orange-700 text-white font-bold px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm transition shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print All QRs</span>
            </button>
          </div>
        </div>
      </header>

      <main className="w-full px-3 sm:px-6 pt-6 print:px-0 print:pt-0 print:overflow-visible">
        {/* Instruction Banner (Hidden when printing) */}
        <div
          className={`border rounded-2xl p-4 sm:p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors print:hidden ${
            isDark
              ? 'bg-orange-500/10 border-orange-500/30 text-orange-100'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}
        >
          <div>
            <p className="text-sm lg:text-base font-extrabold">
              Scan to Order — Ready for Every Table
            </p>
            <p
              className={`text-xs lg:text-sm mt-0.5 leading-relaxed ${
                isDark ? 'text-orange-200/80' : 'text-orange-700'
              }`}
            >
              Click &ldquo;Print All QRs&rdquo; to save or print as PDF, or open{' '}
              <strong>Open Menu</strong> on any table to preview customer ordering.
            </p>
          </div>
        </div>

        {/* QR Cards Grid */}
        <div className="rs-qr-print-grid grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 sm:gap-6">
          {tablesArray.map((tableNum) => {
            const tableOrderUrl = `${origin}/order/${session.restaurantId}/${tableNum}`;

            return (
              <div
                key={tableNum}
                className={`rs-qr-print-card border-2 rounded-3xl p-6 flex flex-col items-center text-center shadow-sm break-inside-avoid transition-colors ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 hover:border-orange-500/50'
                    : 'bg-white border-slate-200 hover:border-orange-300'
                }`}
              >
                {/* Restaurant Branding */}
                <div className="flex items-center gap-1.5 text-orange-500 font-bold text-xs uppercase tracking-wider mb-1.5">
                  <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{session.restaurantName}</span>
                </div>

                {/* Table Badge */}
                <div
                  className={`font-extrabold text-base lg:text-lg px-5 py-1 rounded-full mb-4 ${
                    isDark
                      ? 'bg-[#11192c] text-white border border-slate-700'
                      : 'bg-slate-900 text-white'
                  }`}
                >
                  TABLE {tableNum}
                </div>

                {/* Crisp Vector QR Code (Visible on Screen + Print + PDF) */}
                <div className="p-3 bg-white border border-slate-200 rounded-2xl mb-4">
                  <QRCodeSVG
                    value={tableOrderUrl}
                    size={156}
                    bgColor="#ffffff"
                    fgColor="#0f172a"
                    level="H"
                  />
                </div>

                <p className="text-xs lg:text-sm font-bold">
                  Scan to View Menu &amp; Order
                </p>
                <p className="text-xs text-slate-400 mt-0.5 mb-4 print:mb-1">
                  No app download needed
                </p>

                {/* Action Buttons (Hidden when printing) */}
                <div
                  className={`w-full grid grid-cols-1 gap-2 pt-3 border-t print:hidden ${
                    isDark ? 'border-slate-800' : 'border-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(tableNum, tableOrderUrl)}
                    className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isDark
                        ? 'bg-[#11192c] hover:bg-[#1a2644] text-slate-200 border border-slate-700/80'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {copiedTable === tableNum ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" /> Copy Link
                      </>
                    )}
                  </button>

                  <a
                    href={tableOrderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
                      isDark
                        ? 'bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 border border-orange-500/30'
                        : 'bg-orange-50 hover:bg-orange-100 text-orange-700'
                    }`}
                  >
                    <ExternalLink className="w-4 h-4" /> Open Menu
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}