'use client';

// Linked-sheet loading is a single centered rotating circle; no popup card.

import { useState, useEffect, useMemo, useCallback, useRef, Fragment } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Trophy, CalendarDays, BarChart3, Flag, BookOpen, Star, Home as HomeIcon,
  ArrowLeft, ChevronDown, Clipboard, Award, Crown, Medal, X, Settings, Plus, LockKeyhole, Download
} from 'lucide-react';
import { BackButton } from '@/components/back-button';
import { AppLoader } from '@/components/app-loader';
import { KpiContestNotice } from '@/components/kpi-contest-notice';
import { KpiEmbeddedHeader } from '@/components/kpi-embedded-header';
import { useAppData } from '@/lib/app-data-context';
import { bangkokMonth } from '@/lib/carryover-contracts';
// nmc-kpi-modern-ui-v1: lớp giao diện hiện đại, chỉ đổi trình bày, không đổi dữ liệu/logic.
import './kpi-modern-ui.css';
import { getActivityRoundThreshold, getCurrentBusinessYear, getDataYearOptions, readYearFromLocation, yearScopedSettingKey } from '@/lib/business-year';

// Keep embedded sheets same-origin so they can reuse the app's session cache.
const MAIN_APP_URL = 'https://angiang2026.vercel.app';
const buildMainUrl = (path: string, standalone: boolean) => {
  const normalizedPath = `/${path.replace(/^\/+/, '')}`;
  return standalone ? `${MAIN_APP_URL}${normalizedPath}` : normalizedPath;
};

// Kỳ đăng ký mục tiêu đang mở. Giữ đồng bộ với ACTIVE_TARGET_MONTH trong
// /api/kpi-target-registrations để tiêu đề, dữ liệu và file Excel cùng một tháng.
const ACTIVE_TARGET_MONTH = '2026-09';
const [ACTIVE_TARGET_YEAR, ACTIVE_TARGET_MONTH_NUMBER] = ACTIVE_TARGET_MONTH.split('-');
const ACTIVE_TARGET_MONTH_LABEL = `${Number(ACTIVE_TARGET_MONTH_NUMBER)}/${ACTIVE_TARGET_YEAR}`;

/* ================= CSS ================= */
const CSS = `
@import url('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css');
:root {
  --bg: #041828; --bg2: #0a2a40; --bg-card: #12243a; --fg: #f0f4f8;
  --muted: #8a9ab0; --accent: #5ee89c; --accent-strong: #ffd040;
  --accent-glow: #5ee89c52; --green: #4ade80; --red: #f87171;
  --blue: #60a5fa; --border: #ffffff1a; --gold: #e8b84a;
  --track: #0d1e30; --track-fill: #3de890; --track-soft: #1a5a3a;
  --notice-h: 44px;
}
*, *::before, *::after { box-sizing: border-box; }
button { border: none; background: none; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; }
.kpi-app { background: transparent; font-family: Tahoma, Arial, Helvetica, sans-serif; margin: 0; padding: 0; color: var(--fg); overflow-x: hidden; -webkit-font-smoothing: antialiased; min-height: 100vh; position: relative; z-index: 1; }
.kpi-app .bg-scene { display: none; }
.kpi-app .bg-orb { position: absolute; border-radius: 50%; filter: blur(100px); opacity: .22; animation: orbFloat 18s ease-in-out infinite alternate; will-change: transform; }
.kpi-app .bg-orb-1 { width: 500px; height: 500px; background: #0a3060; top: -15%; left: -10%; }
.kpi-app .bg-orb-2 { width: 400px; height: 400px; background: #0c2050; bottom: -10%; right: -10%; animation-delay: -6s; }
.kpi-app .bg-orb-3 { width: 300px; height: 300px; background: #104070; top: 50%; left: 60%; animation-delay: -12s; }
@keyframes orbFloat { 0% { transform: translate(0,0) scale(1); } 50% { transform: translate(30px,-40px) scale(1.08); } 100% { transform: translate(-15px,15px) scale(.95); } }

.kpi-app .app-wrap { position: relative; z-index: 1; max-width: 860px; margin: 0 auto; padding: 24px 16px 24px; }
@media (min-width: 900px) { .kpi-app .app-wrap { max-width: 1100px; padding: 24px 32px; margin: 0 auto; } }

.kpi-app .view { display: none; animation: viewIn .4s ease-out; }
.kpi-app .view.active { display: block; }
@keyframes viewIn { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
@keyframes cardSlideIn { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }

/* Hero */
.kpi-app .hero-title { font-family: Tahoma, Arial, Helvetica, sans-serif; font-size: clamp(1.4rem, 5.5vw, 3rem); font-weight: 900; font-style: italic; text-transform: uppercase; letter-spacing: 0; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; background: linear-gradient(135deg, #ffffff 0%, #c0e8ff 28%, #60b8ff 54%, #40e898 82%, #c0fff0 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; }
.kpi-app .hero-sub { font-size: 11px; font-weight: 800; color: #e0c060; text-transform: uppercase; letter-spacing: .18em; margin-top: 4px; }
.kpi-app .main-header { display: flex; align-items: center; gap: 6px; position: relative; }
.kpi-app .main-header > div { flex: 1; text-align: center; }
.kpi-app #view-tamthu-detail { padding-bottom: 84px; }

/* Thông báo trạng thái đăng ký — gọn, luôn ở trung tâm màn hình. */
.kpi-app .target-registration-lock-notice {
  position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
  padding: 20px; background: rgba(1, 10, 22, .48); backdrop-filter: blur(3px);
}
.kpi-app .target-registration-lock-notice-card {
  width: min(340px, 100%); display: flex; align-items: center; gap: 12px; padding: 15px 17px;
  background: linear-gradient(145deg, #10233a, #091524); border: 1px solid #d8a93b88; border-radius: 14px;
  box-shadow: 0 18px 48px #00000090, 0 0 24px #d8a93b24; color: #eef7ff;
}
.kpi-app .target-registration-lock-notice-icon {
  width: 34px; height: 34px; display: grid; place-items: center; flex: 0 0 auto; border-radius: 10px;
  color: #ffda75; background: #d8a93b1c; border: 1px solid #d8a93b55;
}
.kpi-app .target-registration-lock-notice p { margin: 0; color: #dce9f6; font-size: 13px; font-weight: 700; line-height: 1.4; }

/* Controls */
.kpi-app .ctrl-bar { display: flex; gap: 10px; margin-top: 16px; flex-wrap: nowrap; align-items: center; position: relative; }
.kpi-app .ctrl-select-wrap { position: static; }
.kpi-app .kpi-contract-mode-switch { display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto; }
@media (max-width: 899px) { .kpi-app .desktop-mode-switch { display: none !important; } }
.kpi-app .kpi-contract-mode-btn { min-height: 32px; padding: 0 11px; border-radius: 8px; border: 1px solid transparent; font-family: inherit; font-size: 10px; line-height: 1; font-weight: 900; letter-spacing: .025em; white-space: nowrap; cursor: pointer; opacity: .78; transition: transform .2s ease, box-shadow .2s ease, opacity .2s ease, filter .2s ease; }
.kpi-app .kpi-contract-mode-btn:hover { opacity: 1; filter: brightness(1.12); }
.kpi-app .kpi-contract-mode-btn:active { transform: scale(.96); }
.kpi-app .kpi-contract-mode-btn.tamthu { color: #fff2d2; background: linear-gradient(135deg,#9a5a18,#6f3d12); border-color: #e4a64d88; }
.kpi-app .kpi-contract-mode-btn.phathanh { color: #d9f7ff; background: linear-gradient(135deg,#087e91,#07516d); border-color: #39c4d988; }
.kpi-app .kpi-contract-mode-btn.active { opacity: 1; transform: translateY(-1px); box-shadow: 0 0 0 2px #ffffff24, 0 5px 14px #00000040; animation: kpiModeSelect .28s ease-out; }
@keyframes kpiModeSelect { 0% { transform: scale(.94); } 65% { transform: scale(1.04); } 100% { transform: translateY(-1px) scale(1); } }
.kpi-app .ctrl-select { height: 36px; padding: 0 12px; border-radius: 99px; background: rgba(255,255,255,.06); border: 1.5px solid #2a4a70; color: #90b0d0; font-weight: 600; font-size: 11px; outline: none; font-family: inherit; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: all .2s; }
.kpi-app .ctrl-select:hover { background: rgba(255,255,255,.1); border-color: #3a7cc8; color: #c8e0ff; }
.kpi-app .ctrl-select .ctrl-icon { display: inline-flex; color: #60b0f0; }
.kpi-app .ctrl-select-period { padding: 0 14px; min-width: 44px; }
.kpi-app .ctrl-select-period.carryover-active { min-width: 150px; white-space: nowrap; }
.kpi-app .ctrl-select-period .ctrl-period-label {
  font-size: 13px; font-weight: 900; letter-spacing: .02em;
  background: linear-gradient(135deg, #60b0f0 0%, #a0d8ff 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  text-shadow: 0 0 12px #60b0f044;
}
.kpi-app .ctrl-select-period:hover .ctrl-period-label {
  background: linear-gradient(135deg, #80c8ff 0%, #c8e8ff 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.kpi-app .ctrl-hint { font-style: italic; font-size: 10px; color: #5a7a9a; font-weight: 400; white-space: nowrap; }
.kpi-app .ctrl-select-popup { position: absolute; top: calc(100% + 8px); left: 0; right: 0; width: auto; max-width: none; background: #0f2040ee; border: 1px solid #2a5a8a; border-radius: 14px; box-shadow: 0 18px 36px #00000066; backdrop-filter: blur(14px); padding: 10px; display: none; grid-template-columns: repeat(6, minmax(0,1fr)); gap: 6px; z-index: 30; max-height: 260px; overflow-y: auto; }
.kpi-app .desktop-period-filter { display: none; }
.kpi-app .ctrl-select-wrap.open .ctrl-select-popup { display: grid; }
.kpi-app .ctrl-select-opt { min-height: 34px; border-radius: 8px; border: 1px solid #2a4a70; background: #132a4a; color: #c0d8f0; font-family: inherit; font-size: 11px; font-weight: 800; cursor: pointer; transition: all .2s; }
.kpi-app .ctrl-select-opt.carryover-option { grid-column: span 2; white-space: nowrap; }
.kpi-app .ctrl-select-opt:hover { background: #1a3a5e; color: #fff; border-color: #3a7cc8; }
.kpi-app .ctrl-select-opt.on { background: linear-gradient(135deg, #3a7cc8, #2a6ab8); color: #fff; border-color: #5090d8; box-shadow: 0 4px 12px #3a7cc844; }
.kpi-app .sync-status { position: relative; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #0a2a3a; border: 1.5px solid #1a5a3a; flex-shrink: 0; }
.kpi-app .sync-status .sync-check { color: #4ade80; }
.kpi-app .sync-status.syncing { border-color: #c8a848; animation: syncPulse 1s ease-in-out infinite; }
.kpi-app .sync-status.syncing .sync-check { display: none; }
.kpi-app .sync-status .sync-spinner { display: none; color: #fbbf24; animation: spin 1s linear infinite; }
.kpi-app .sync-status.syncing .sync-spinner { display: inline-flex; }
@keyframes syncPulse { 0%,100% { box-shadow: 0 0 0 0 #c8a84844; } 50% { box-shadow: 0 0 0 6px #c8a84800; } }
@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

/* Company Card */
.kpi-app #kpi-company { margin-top: 18px; }
.kpi-app .kpi-cty { background: linear-gradient(180deg, #1a3460, #152c52); border: 1.5px solid #e0a84066; border-top: 4px solid #f2b24d; box-shadow: 0 20px 50px #0000005c, inset 0 1px 0 #ffffff14; padding: 18px 20px 22px; margin-bottom: 10px; border-radius: 14px; position: relative; overflow: visible; }
.kpi-app .kpi-cty.glow-full { border-color: #f2d38d; box-shadow: 0 0 0 2px #f2d38d6b, 0 24px 54px #00000066, 0 0 34px #f2d38d38; }
.kpi-app .kpi-cty.glow-full::before, .kpi-app .kpi-ad.glow-full::before { content: 'HTKH'; position: absolute; top: 10px; left: 10px; z-index: 4; padding: 4px 8px; border-radius: 999px; background: linear-gradient(135deg, #a8ffa8, #6fff6f); color: #2d5c26; font-size: 10px; font-weight: 900; letter-spacing: .05em; box-shadow: 0 8px 18px #73f26e35; }
.kpi-app .cty-inner { position: relative; z-index: 1; }
.kpi-app .company-period-pin { position: absolute; top: -19px; left: 14px; z-index: 8; display: flex; align-items: center; gap: 4px; width: max-content; min-width: 0; height: 32px; padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; overflow: visible; }
.kpi-app .company-period-pin::after { display: none; }
.kpi-app .company-period-pin .ctrl-select { position: relative; z-index: 1; height: 29px; min-width: 78px; width: auto; padding: 0 7px; gap: 5px; border: 1.5px solid #f2b24d; border-radius: 6px; background: #fff; color: #17345d; box-shadow: 0 3px 7px #00000026; }
.kpi-app .company-period-pin .kpi-contract-mode-btn { min-height: 29px; padding: 0 9px; font-size: 9px; }
.kpi-app .company-period-pin .ctrl-select .ctrl-icon { color: #d58d19; }
.kpi-app .company-period-pin .ctrl-period-label { color: #17345d; font-size: 12px; text-shadow: none; }
.kpi-app .company-period-pin .ctrl-select:hover { background: #fffdf7; border-color: #f2b24d; color: #17345d; }
.kpi-app .company-period-pin .ctrl-select-popup { top: calc(100% + 7px); left: 0; right: auto; width: min(300px, calc(100vw - 42px)); }
.kpi-app .cty-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.kpi-app .cty-name { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 900; text-transform: uppercase; color: #ffb040; }
.kpi-app .cty-pct-num { font-size: clamp(2rem, 6vw, 2.5rem); font-weight: 900; line-height: 1; color: #ffe0a0; }
.kpi-app .cty-body { display: grid; grid-template-columns: minmax(0,1fr) minmax(180px, 340px); gap: 18px; align-items: center; }
.kpi-app .afyp-kh-row { display: flex; align-items: baseline; gap: 4px; flex-wrap: wrap; }
.kpi-app .afyp-big { font-weight: 900; line-height: 1.1; color: #fff; }
.kpi-app .kh-small { font-weight: 400; color: #b7aa982e; font-size: .8em; }
.kpi-app .cty .afyp-big { font-size: clamp(2rem, 6vw, 2.7rem); }
.kpi-app .cty .kh-small { font-size: clamp(.8rem, 2vw, 1rem); color: #c5def4; font-weight: 800; text-shadow: 0 0 8px #8fc8f044; }
.kpi-app .cty-progress { width: 100%; height: 12px; border-radius: 2px; background: repeating-linear-gradient(105deg, #9bc9e5 0 4px, #edf8ff 4px 6px); border: 1px solid rgba(255,255,255,.78); overflow: hidden; box-shadow: inset 0 1px 2px #1b477033, 0 0 0 1px rgba(74,130,174,.28); }
.kpi-app .cty-progress-fill { height: 100%; width: 0; border-radius: 1px; transition: width 1s cubic-bezier(.22,1,.36,1); background: repeating-linear-gradient(105deg, #22c55e 0 4px, #86efac 4px 6px); will-change: width; box-shadow: 0 0 8px #22c55e66; }
.kpi-app .cty-stats { display: grid; grid-template-columns: repeat(4,1fr); gap: 3px; margin-top: 10px; }
.kpi-app .cty-stat { border-radius: 5px; padding: 4px 3px 4px; text-align: center; border: none; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 38px; }
.kpi-app .cty-stat-label { font-size: 7px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; color: rgba(255,255,255,.85); line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; letter-spacing: .03em; }
.kpi-app .cty-stat-val { font-size: 13px; font-weight: 800; line-height: 1.05; white-space: nowrap; color: #fff; }
.kpi-app .cty-stat-sub { font-size: 0.55em; font-weight: 700; opacity: .7; margin-left: 1px; }
.kpi-app .cty-stat.hd { background: #3a7cc8; } .kpi-app .cty-stat.hd .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.td { background: #8a7ab8; } .kpi-app .cty-stat.td .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.chuan { background: #2a9aaa; } .kpi-app .cty-stat.chuan .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.ip { background: #c8a848; } .kpi-app .cty-stat.ip .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.ns { background: #5a9a68; } .kpi-app .cty-stat.ns .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.dl { background: #a08050; } .kpi-app .cty-stat.dl .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.sl { background: #6a88a8; } .kpi-app .cty-stat.sl .cty-stat-val { color: #ffffff; }
.kpi-app .cty-stat.tbtn { background: #7C3AED; } .kpi-app .cty-stat.tbtn .cty-stat-val { color: #ffffff; }
.kpi-app .cty-progress-bar { margin-top: 10px; width: 100%; height: 5px; border-radius: 99px; background: #1a2a44; overflow: hidden; }
.kpi-app .cty-progress-bar-fill { height: 100%; border-radius: inherit; transition: width 1s cubic-bezier(.22,1,.36,1); background: linear-gradient(90deg, #11b76f, #16cb74); }

/* Phong Card - New Design (Mobile) */
.kpi-app .kpi-phong { background: transparent; border: none; margin-top: 10px; box-shadow: none; border-radius: 0; overflow: visible; position: relative; }
.kpi-app .kpi-phong.glow-full { border-color: transparent; box-shadow: none; }
.kpi-app .phong-inner { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 6px; }
.kpi-app .phong-main-card { border-radius: 10px; overflow: hidden; box-shadow: 0 4px 16px #00000050; }
.kpi-app .phong-main-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 12px; background: linear-gradient(135deg, #e8a838, #d49428); }
.kpi-app .phong-main-name { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 900; text-transform: uppercase; color: #fff; letter-spacing: .06em; }
.kpi-app .phong-main-pct { font-size: 17px; font-weight: 900; color: #fff; text-shadow: 0 0 12px #ffffff44; white-space: nowrap; }
.kpi-app .phong-main-body { padding: 10px 14px 12px; background: #0e2240; }
.kpi-app .phong-main-afyp-row { display: flex; align-items: baseline; gap: 4px; flex-wrap: wrap; }
.kpi-app .phong-main-afyp { font-size: 1.5rem; font-weight: 900; color: #ffe0a0; line-height: 1.1; text-shadow: 0 0 16px #f2b24d33; }
.kpi-app .phong-main-kh { font-size: .75rem; color: #6ab0e8; font-weight: 700; }
.kpi-app .phong-main-prog { width: 100%; height: 6px; border-radius: 99px; overflow: hidden; background: #0a1830; margin-top: 8px; }
.kpi-app .phong-main-prog-fill { width: 0; height: 100%; border-radius: inherit; transition: width 1s cubic-bezier(.22,1,.36,1); background: linear-gradient(90deg, #40d890, #70f0b8); will-change: width; box-shadow: 0 0 8px #40d89044; }
.kpi-app .phong-sub-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
.kpi-app .phong-sub { border-radius: 8px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 2px 8px #00000060, 0 0 12px #00000030; }
.kpi-app .phong-sub-head { width: 100%; padding: 5px 3px; text-align: center; }
.kpi-app .phong-sub-label { font-size: 6.5px; font-weight: 900; text-transform: uppercase; color: #fff; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; letter-spacing: .04em; text-shadow: 0 1px 3px #00000066; }
.kpi-app .phong-sub-body { width: 100%; background: #0c1e38; padding: 8px 3px; text-align: center; box-shadow: inset 0 2px 6px #00000044; }
.kpi-app .phong-sub-val { font-size: 14px; font-weight: 900; line-height: 1.1; white-space: nowrap; text-shadow: 0 0 10px currentColor; }
.kpi-app .phong-sub.hd .phong-sub-head { background: #2a6cb8; box-shadow: inset 0 -2px 4px #1a4c8866; } .kpi-app .phong-sub.hd .phong-sub-body { border: 1px solid #2a6cb866; border-top: none; } .kpi-app .phong-sub.hd .phong-sub-val { color: #6cb8f8; }
.kpi-app .phong-sub.td .phong-sub-head { background: #7a68b0; box-shadow: inset 0 -2px 4px #5a489066; } .kpi-app .phong-sub.td .phong-sub-body { border: 1px solid #7a68b066; border-top: none; } .kpi-app .phong-sub.td .phong-sub-val { color: #c0a8f0; }
.kpi-app .phong-sub.chuan .phong-sub-head { background: #208a9a; box-shadow: inset 0 -2px 4px #106a7a66; } .kpi-app .phong-sub.chuan .phong-sub-body { border: 1px solid #208a9a66; border-top: none; } .kpi-app .phong-sub.chuan .phong-sub-val { color: #58d8e8; }
.kpi-app .phong-sub.ip .phong-sub-head { background: #b89838; box-shadow: inset 0 -2px 4px #98782866; } .kpi-app .phong-sub.ip .phong-sub-body { border: 1px solid #b8983866; border-top: none; } .kpi-app .phong-sub.ip .phong-sub-val { color: #f0d060; }
.kpi-app .phong-progress-bar { display: none; }
/* Legacy phong classes hidden on mobile */
.kpi-app .phong-head { display: none; }
.kpi-app .phong-main { display: none; }
.kpi-app .phong-stats { display: none; }
/* Mobile: hide old phong card design, use mob-region-wrap instead */
.kpi-app .kpi-phong { display: none; }

/* Mobile Region - Circular Progress Design */
.kpi-app .mob-region-wrap { display: flex; flex-direction: column; gap: 16px; margin-top: 8px; }
.kpi-app .mob-phong-block { border-radius: 16px; overflow: hidden; box-shadow: 0 6px 28px #00000080; border: 2px solid #3a6a9a; background: #143050; }
/* Phong Header with circle */
.kpi-app .mob-phong-header { display: flex; align-items: center; gap: 12px; padding: 12px 14px 10px; background: linear-gradient(135deg, #1a5080, #143a60); }
.kpi-app .mob-phong-circle-wrap { flex-shrink: 0; position: relative; width: 68px; height: 68px; }
.kpi-app .mob-phong-circle-wrap svg { width: 68px; height: 68px; transform: rotate(-90deg); }
.kpi-app .mob-phong-circle-track { fill: none; stroke: #0a2040; stroke-width: 5; }
.kpi-app .mob-phong-circle-fill { fill: none; stroke-width: 5; stroke-linecap: round; transition: stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1); }
.kpi-app .mob-phong-circle-pct { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 900; color: #fff; text-shadow: 0 0 8px #00000088; }
.kpi-app .mob-phong-circle-pct.green { color: #4ade80; text-shadow: 0 0 12px #4ade8044; }
.kpi-app .mob-phong-circle-pct.gold { color: #fbbf24; text-shadow: 0 0 12px #fbbf2444; }
.kpi-app .mob-phong-circle-pct.red { color: #f87171; text-shadow: 0 0 12px #f8717144; }
.kpi-app .mob-phong-header-info { flex: 1; min-width: 0; }
.kpi-app .mob-phong-title { font-size: 13px; font-weight: 900; text-transform: uppercase; color: #e8f4ff; letter-spacing: .06em; display: flex; align-items: center; gap: 6px; margin-bottom: 2px; }
.kpi-app .mob-phong-afyp-kh { display: flex; align-items: baseline; gap: 4px; flex-wrap: wrap; }
.kpi-app .mob-phong-afyp { font-size: 1.2rem; font-weight: 900; color: #ffe0a0; line-height: 1.1; }
.kpi-app .mob-phong-kh { font-size: .68rem; color: #8ac8f0; font-weight: 700; }
/* Metrics bar - 4 columns */
.kpi-app .mob-phong-metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px; background: #2a4468; border-top: 1px solid #2a4468; }
.kpi-app .mob-metric { background: #1c3a5c; padding: 8px 4px 7px; text-align: center; display: flex; flex-direction: column; align-items: center; }
.kpi-app .mob-metric-label { font-size: 7px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; color: #8ab8d8; line-height: 1.2; margin-bottom: 3px; white-space: nowrap; }
.kpi-app .mob-metric-val { font-size: 16px; font-weight: 900; line-height: 1.1; white-space: nowrap; }
.kpi-app .mob-metric-val.hd { color: #6cb8f8; }
.kpi-app .mob-metric-val.td { color: #c0a8f0; }
.kpi-app .mob-metric-val.chuan { color: #58d8e8; }
.kpi-app .mob-metric-val.ip { color: #f0d060; }
/* AD Rows */
.kpi-app .mob-ad-rows { display: flex; flex-direction: column; }
.kpi-app .mob-ad-row { display: grid; grid-template-columns: 44px 44px 1fr repeat(4, 1fr); align-items: center; gap: 0; padding: 7px 10px; border-top: 1px solid #1a3456; background: #162e4c; transition: background .15s; }
.kpi-app .mob-ad-row:hover { background: #1a3a5e; }
.kpi-app .mob-ad-row-name { font-weight: 900; color: #e0f0ff; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kpi-app .mob-ad-row-afyp { font-weight: 900; color: #90d8ff; font-size: 10px; white-space: nowrap; text-align: center; }
.kpi-app .mob-ad-row-kh { font-weight: 700; color: #7ab0d8; font-size: 10px; white-space: nowrap; text-align: center; }
.kpi-app .mob-ad-row-val { font-weight: 700; color: #c0d8f0; font-size: 10px; white-space: nowrap; text-align: center; }
.kpi-app .mob-ad-row-val.ip { color: #f0d060; }
/* Mini circle for AD */
.kpi-app .mob-ad-circle-wrap { position: relative; width: 38px; height: 38px; flex-shrink: 0; }
.kpi-app .mob-ad-circle-wrap svg { width: 38px; height: 38px; transform: rotate(-90deg); }
.kpi-app .mob-ad-circle-track { fill: none; stroke: #0a2040; stroke-width: 3.5; }
.kpi-app .mob-ad-circle-fill { fill: none; stroke-width: 3.5; stroke-linecap: round; transition: stroke-dashoffset 1s cubic-bezier(.22,1,.36,1); }
.kpi-app .mob-ad-circle-pct { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 900; color: #fff; }
.kpi-app .mob-ad-circle-pct.green { color: #4ade80; }
.kpi-app .mob-ad-circle-pct.gold { color: #fbbf24; }
.kpi-app .mob-ad-circle-pct.red { color: #f87171; }

/* Desktop-only AD table */
.kpi-app .ad-grid { display: none; }
.kpi-app .kpi-ad { display: none; }



/* Navigation */
.kpi-app .nav-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 18px; }
.kpi-app .nav-row-3 { display: contents; }
.kpi-app .nav-btn { padding: 10px 8px; border-radius: 12px; border: 1px solid rgba(255,255,255,.16); cursor: pointer; font-family: inherit; font-weight: 800; font-size: 10px; text-transform: uppercase; letter-spacing: .03em; color: #fff; display: flex; align-items: center; justify-content: center; gap: 6px; transition: transform .18s ease, filter .18s ease, box-shadow .18s ease; position: relative; overflow: hidden; box-shadow: 0 5px 12px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.14); min-height: 52px; text-align: center; }
.kpi-app .nav-btn:hover { transform: translateY(-2px); filter: brightness(1.08); box-shadow: 0 10px 22px rgba(0,0,0,.55); }
.kpi-app .nav-btn:active { transform: translateY(0) scale(.98); filter: brightness(.92); box-shadow: 0 3px 8px rgba(0,0,0,.40); }
.kpi-app .nav-btn .nav-icon { font-size: 12px; line-height: 1; flex-shrink: 0; }
.kpi-app .nav-btn .nav-label { white-space: normal; line-height: 1.1; }
/* 6 nút — mỗi nút 1 màu solid, bỏ glow halo, chỉ giữ drop shadow đen */
.kpi-app .nav-detail { background: #2563EB; }   /* blue-600 */
.kpi-app .nav-plan   { background: #16A34A; }   /* green-600 */
.kpi-app .nav-race   { background: #0891B2; }   /* cyan-600 */
.kpi-app .nav-policy { background: #CA8A04; }   /* yellow-600 */
.kpi-app .nav-clb    { background: #EA580C; }   /* orange-600 */
.kpi-app .nav-target-reg { background: linear-gradient(135deg, #c89828, #a87818); } /* gold — ĐK mục tiêu */

/* Section Divider */
.kpi-app .section-divider { text-align: center; margin: 20px 0 10px; font-size: 10px; font-weight: 900; color: var(--accent); text-transform: uppercase; letter-spacing: .3em; position: relative; }
.kpi-app .region-divider { display: flex; align-items: center; gap: 10px; margin: 24px 0 12px; }
.kpi-app .region-divider::before, .kpi-app .region-divider::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, #2a5a8a, transparent); }
.kpi-app .region-divider-title { font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: .2em; color: #5ee89c; white-space: nowrap; }

/* KPI Stack */
.kpi-app .kpi-stack { display: flex; flex-direction: column; gap: 8px; margin-top: 24px; }
.kpi-app .dept-section { display: flex; flex-direction: column; gap: 0; }

/* === REDESIGN: Region card (sáng hơn, nổi khối 3D) === */
.kpi-app .rg-wrap { display: flex; flex-direction: column; gap: 22px; margin-top: 8px; }
.kpi-app .rg-card {
  background: linear-gradient(180deg, #f4f8fc 0%, #e2ecf6 100%);
  border: 1.5px solid #6a8aaa;
  border-top: 4px solid #3a7cc8;
  border-radius: 6px;
  box-shadow:
    0 1px 0 #ffffff inset,
    0 -2px 4px rgba(180,200,220,.4) inset,
    0 8px 18px rgba(10,30,60,.18),
    0 2px 5px rgba(10,30,60,.14),
    0 12px 28px rgba(20,50,90,.16);
  overflow: hidden;
  animation: cardSlideIn .4s ease-out both;
  transition: transform .2s, box-shadow .2s;
}
.kpi-app .rg-card:hover {
  transform: translateY(-3px);
  box-shadow:
    0 1px 0 #ffffff inset,
    0 -2px 4px rgba(180,200,220,.4) inset,
    0 14px 26px rgba(10,30,60,.24),
    0 4px 8px rgba(10,30,60,.16),
    0 18px 36px rgba(20,50,90,.20);
}
.kpi-app .rg-card.is-banca { border-top-color: #b89838; }
.kpi-app .rg-card.is-pa { border-top-color: #6a88a8; }
.kpi-app .rg-card.glow-full {
  box-shadow: 0 0 0 2px #86efacaa, 0 16px 36px rgba(10,30,60,.28), 0 0 28px #86efac99, 0 0 60px #86efac44;
  border-color: #86efac;
  animation: rgGlowPulse 3s ease-in-out infinite;
}
@keyframes rgGlowPulse {
  0%, 100% { box-shadow: 0 0 0 2px #86efacaa, 0 16px 36px rgba(10,30,60,.28), 0 0 22px #86efac88, 0 0 48px #86efac33; }
  50% { box-shadow: 0 0 0 3px #4ade80cc, 0 16px 36px rgba(10,30,60,.28), 0 0 36px #4ade80aa, 0 0 72px #4ade8055; }
}
.kpi-app .rg-card.glow-full .rg-head {
  background: linear-gradient(135deg, #16a34a 0%, #15803d 100%) !important;
  text-shadow: 0 0 12px #86efac66;
}
.kpi-app .rg-card.is-banca.glow-full .rg-head {
  background: linear-gradient(135deg, #16a34a 0%, #15803d 100%) !important;
}

/* Phong header (inside rg-card) */
.kpi-app .rg-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 12px 12px;
  background: linear-gradient(135deg, #3a7cc8 0%, #2a6ab8 100%);
  color: #fff;
}
.kpi-app .rg-card.is-banca .rg-head { background: linear-gradient(135deg, #c89828 0%, #a87818 100%); }
.kpi-app .rg-card.is-pa .rg-head { background: linear-gradient(135deg, #6a88a8 0%, #4a6890 100%); }
.kpi-app .rg-head-left { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
.kpi-app .rg-head-name { font-size: 13px; font-weight: 900; text-transform: uppercase; letter-spacing: .05em; line-height: 1.2; }
.kpi-app .rg-head-pct { font-size: 18px; font-weight: 900; line-height: 1; white-space: nowrap; }

/* Phong summary row (4 stats) */
.kpi-app .rg-summary {
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1px;
  background: #c0d4e8;
  border-bottom: 1px solid #c0d4e8;
}
.kpi-app .rg-sum-cell {
  background: #e8f0fa;
  padding: 6px 4px 5px;
  text-align: center;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  min-height: 44px;
}
.kpi-app .rg-sum-label { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; color: #5a78a0; line-height: 1.15; margin-bottom: 2px; white-space: nowrap; }
.kpi-app .rg-sum-val { font-size: 16px; font-weight: 900; line-height: 1.1; white-space: nowrap; }
.kpi-app .rg-sum-val.hd { color: #2563eb; }
.kpi-app .rg-sum-val.td { color: #9333ea; }
.kpi-app .rg-sum-val.chuan { color: #0891b2; }
.kpi-app .rg-sum-val.ip { color: #ea580c; }
.kpi-app .rg-sum-val.active-tvv { color: #047857; }
.kpi-app .rg-sum-val.afyp { color: #1a4a7a; }
.kpi-app .rg-sum-val.kh { color: #6a8aaa; }

/* Thin separator between summary and AD table */
.kpi-app .rg-divider {
  height: 1px;
  background: linear-gradient(90deg, transparent 0%, #b8cae0 20%, #b8cae0 80%, transparent 100%);
  margin: 0 12px;
}

/* Banca-PA summary: only 2 columns (Lượt + HĐC) */
.kpi-app .rg-summary.rg-summary-banca {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

/* AFYP + KH row */
.kpi-app .rg-afyp-row {
  display: flex; align-items: baseline; justify-content: space-between; gap: 10px;
  padding: 10px 12px;
  background: #fff;
  border-bottom: 1px solid #e0e8f0;
}
.kpi-app .rg-afyp { font-size: 1.45rem; font-weight: 900; color: #1a4a7a; line-height: 1.1; }
.kpi-app .rg-afyp-unit { font-size: .55em; font-weight: 700; color: #5a78a0; margin-left: 3px; }
.kpi-app .rg-kh { font-size: 11px; color: #6a8aaa; font-weight: 700; }
.kpi-app .rg-prog { width: 100%; height: 8px; border-radius: 0; overflow: hidden; background: #4a6080; margin: 0 0 10px; }
.kpi-app .rg-prog-fill { height: 100%; border-radius: inherit; transition: width 1s cubic-bezier(.22,1,.36,1); }

/* AD Table (compact, ngay hàng) — 3D raised block, hẹp hơn, viền nhẹ 2 bên */
.kpi-app .rg-ad-wrap {
  background: transparent;
  padding: 8px 0 10px;
  /* căn trái-phải bằng 0 để bảng AD dùng margin 12px — cùng lề với rg-head/rg-afyp-row */
}
.kpi-app .rg-ad-table {
  width: calc(100% - 24px); margin: 0 12px; border-collapse: separate; border-spacing: 0; table-layout: fixed; font-size: 11px;
  background: linear-gradient(180deg, #ffffff 0%, #eef4fa 100%);
  border-radius: 3px; overflow: hidden;
  border: 1px solid #c8d8ea;
  box-shadow:
    0 1px 0 #ffffff inset,
    0 -2px 4px #d0deec inset,
    0 3px 7px rgba(20, 50, 90, .10),
    0 1px 2px rgba(20, 50, 90, .08);
}
.kpi-app .rg-ad-table thead th {
  background: #1559a4;
  color: #ffffff;
  font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em;
  padding: 7px 4px; text-align: center; white-space: nowrap; border-right: 0;
  border-bottom: 1.5px solid #1a4a7a;
  text-shadow: 0 1px 0 rgba(0,0,0,.25);
}
.kpi-app .rg-ad-table thead th:first-child { text-align: center; padding-left: 4px; }
.kpi-app .rg-ad-table thead th:nth-child(1) { width: 20%; }
.kpi-app .rg-ad-table thead th:nth-child(2) { width: 28%; }
.kpi-app .rg-ad-table thead th:nth-child(n+3) { width: 10.4%; white-space: normal; line-height: 1.05; }
.kpi-app .rg-ad-table tbody tr { transition: background .15s, box-shadow .15s; }
.kpi-app .rg-ad-table tbody tr.rg-ad-data-row { transition: background .4s ease; }
.kpi-app .rg-ad-table tbody tr.rg-ad-data-row > td { background: transparent; }
.kpi-app .rg-ad-table tbody tr:hover {
  background: linear-gradient(180deg, #f0f8ff 0%, #e0ecfa 100%);
  box-shadow: 0 1px 0 #ffffff inset;
}
.kpi-app .rg-ad-table tbody tr:first-child td { border-top: none; }
.kpi-app .rg-ad-table tbody td {
  padding: 8px 4px; text-align: center;
  border-top: 1px solid #d0deec;
  font-weight: 700; color: #2a4a6a; white-space: nowrap; overflow: hidden;
  background: linear-gradient(180deg, rgba(255,255,255,.5) 0%, rgba(255,255,255,0) 100%);
}
.kpi-app .rg-ad-table tbody td:first-child { text-align: left; padding-left: 10px; }
.kpi-app .rg-ad-main-cell { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 3px; min-width: 0; padding-top: 4px; }
.kpi-app .rg-ad-avatar {
  position: relative; flex: 0 0 auto; width: 42px; height: 42px;
  border-radius: 50%; display: grid; place-items: center;
  background: radial-gradient(circle at 30% 25%, #6f8eae, #243b57 78%);
  border: 1.5px solid rgba(58, 124, 200, .58);
  box-shadow: 0 0 0 1px rgba(0,0,0,.12), inset 0 1px 3px rgba(255,255,255,.16);
  overflow: visible;
}
.kpi-app .rg-ad-avatar img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
.kpi-app .rg-ad-avatar-ph { font-size: 12px; font-weight: 900; letter-spacing: .02em; color: #d6ecff; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
.kpi-app .rg-ad-avatar-admin { position: absolute; right: -7px; bottom: -7px; display: flex; gap: 3px; z-index: 3; }
.kpi-app .rg-ad-avatar-edit {
  width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center;
  background: #0d4d4d; color: #f3ffff; border: 1px solid #008080; cursor: pointer; padding: 0;
}
.kpi-app .rg-ad-avatar-edit.rg-ad-avatar-del { background: #6b1d1d; border-color: #a03030; }
.kpi-app .rg-ad-avatar-updating { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(125,200,240,.3); border-top-color: #7dc8f0; animation: nmc-kpi-spin .8s linear infinite; }
.kpi-app .rg-ad-avatar-upload-label {
  flex: 0 0 auto; border: 1px dashed #0f7d83; border-radius: 999px; padding: 4px 7px;
  background: #e7fbfb; color: #075e63; font-size: 9px; font-weight: 900; line-height: 1;
  cursor: pointer; white-space: nowrap; box-shadow: 0 1px 2px rgba(0,0,0,.12);
}
.kpi-app .rg-ad-avatar-upload-label:hover { background: #d4f5f5; }
.kpi-app .rg-ad-name-cell > .rg-ad-name-content { min-width: 0; display: flex; flex-direction: column; gap: 0; line-height: 1.2; }
.kpi-app .rg-ad-name { font-weight: 900; color: #1a3a5e; }
.kpi-app .rg-ad-val { font-weight: 900; text-shadow: 0 1px 0 #ffffff; }
.kpi-app .rg-ad-val.lhd { color: #DC2626; }     /* red - Lượt */
.kpi-app .rg-ad-val.td { color: #DB2777; }      /* pink - TD */
.kpi-app .rg-ad-val.hdc { color: #65A30D; }     /* lime - HĐC */
.kpi-app .rg-ad-val.ip { color: #B45309; }      /* dark amber - IP% */
.kpi-app .rg-ad-val.active-tvv { color: #047857; }
.kpi-app .rg-ad-pct { font-weight: 900; }
.kpi-app .rg-ad-pct.green { color: #16a34a; }
.kpi-app .rg-ad-pct.gold { color: #d97706; }
.kpi-app .rg-ad-pct.red { color: #dc2626; }
.kpi-app .rg-ad-mini-prog { width: 44px; height: 5px; border-radius: 99px; background: #e0e8f0; display: inline-block; vertical-align: middle; overflow: hidden; }
.kpi-app .rg-ad-mini-prog-fill { height: 100%; border-radius: inherit; transition: width .8s cubic-bezier(.22,1,.36,1); }
.kpi-app .rg-ad-empty { padding: 14px 10px; text-align: center; font-size: 10px; color: #8aa0b8; font-style: italic; }

/* Banca TVV count (right side of AFYP row) */
.kpi-app .rg-banca-tvv-count {
  font-size: 11px; color: #8a6818; font-weight: 800;
  background: #fff8e0; padding: 4px 10px; border-radius: 99px;
  border: 1px solid #d4b428; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 4px;
}
.kpi-app .rg-banca-tvv-count::before {
  content: ''; display: inline-block; width: 6px; height: 6px; border-radius: 50%;
  background: #c89828; box-shadow: 0 0 6px #c8982888;
}

/* AD row glow when 100% KH */
.kpi-app .rg-ad-table tbody tr.rg-ad-glow {
  background: linear-gradient(90deg, #ecfdf5 0%, #d1fae5 50%, #ecfdf5 100%) !important;
  box-shadow: inset 0 0 0 1px #4ade80aa, inset 0 0 12px #4ade8033;
  animation: rgAdGlowPulse 3s ease-in-out infinite;
}
@keyframes rgAdGlowPulse {
  0%, 100% { box-shadow: inset 0 0 0 1px #4ade80aa, inset 0 0 10px #4ade8022; }
  50% { box-shadow: inset 0 0 0 2px #16a34acc, inset 0 0 18px #4ade8055; }
}
.kpi-app .rg-ad-table tbody tr.rg-ad-glow td { color: #166534 !important; font-weight: 900; }
.kpi-app .rg-ad-table tbody tr.rg-ad-glow .rg-ad-name { color: #14532d !important; text-shadow: 0 0 8px #4ade8044; }
.kpi-app .rg-ad-table tbody tr.rg-ad-glow .rg-ad-sub { color: #4a7c5a !important; }
.kpi-app .rg-ad-table tbody tr.rg-ad-glow .rg-ad-afyp { color: #166534 !important; }

/* AD name cell: name + small KH under */
.kpi-app .rg-ad-name-cell { display: flex; flex-direction: column; align-items: center; gap: 0; line-height: 1.1; max-width: 100%; }
.kpi-app .rg-ad-name-line { display: flex; align-items: baseline; gap: 3px; min-width: 0; }
.kpi-app .rg-ad-name { font-weight: 900; color: #1a3a5e; font-size: .9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.kpi-app .rg-ad-name-pct { flex: 0 0 auto; font-size: 8px; font-weight: 900; }
.kpi-app .rg-ad-name-pct.green { color: #16a34a; }
.kpi-app .rg-ad-name-pct.gold { color: #d97706; }
.kpi-app .rg-ad-name-pct.red { color: #dc2626; }
.kpi-app .rg-ad-sub { font-size: 7px; color: #9aa8be; font-weight: 600; white-space: nowrap; opacity: 0.85; }
.kpi-app .rg-ad-afyp { color: #1a4a7a; font-weight: 900; white-space: nowrap; }
.kpi-app .rg-ad-afyp-unit { font-size: 0.7em; color: #6a8aaa; font-weight: 700; margin-left: 2px; }
.kpi-app .rg-ad-afyp-cell { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; line-height: 1.05; }
.kpi-app .rg-ad-afyp-plan { color: #dc2626; font-size: .72em; font-style: italic; font-weight: 700; white-space: nowrap; }

/* %KH on progress bar (overlay) */
.kpi-app .rg-ad-prog-wrap { position: relative; width: 100%; min-width: 50px; }
.kpi-app .rg-ad-pct-on-prog {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  font-size: 9px; font-weight: 900; color: #1a4a7a;
  text-shadow: 0 0 4px #fff, 0 0 4px #fff, 0 0 4px #fff;
  white-space: nowrap; z-index: 2; pointer-events: none;
}
.kpi-app .rg-ad-pct-on-prog.green { color: #0f5132; }
.kpi-app .rg-ad-pct-on-prog.gold { color: #6a4010; }
.kpi-app .rg-ad-pct-on-prog.red { color: #6a1010; }

/* %KH on phong progress bar */
.kpi-app .rg-prog-wrap { position: relative; width: 100%; margin: 0 16px 10px; width: calc(100% - 32px); }
.kpi-app .rg-prog-pct-on-bar {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  font-size: 9px; font-weight: 900; color: #1a4a7a;
  text-shadow: 0 0 4px #fff, 0 0 4px #fff, 0 0 4px #fff;
  white-space: nowrap; z-index: 2;
}

/* Region divider: TIẾN ĐỘ KHU VỰC — gold text + gold gradient lines, no bg fill */
.kpi-app .region-divider { display: flex; align-items: center; gap: 14px; margin: 32px 0 18px !important; padding: 0 4px; background: transparent !important; }
.kpi-app .region-divider::before, .kpi-app .region-divider::after { content: ''; flex: 1; height: 2px; background: linear-gradient(90deg, transparent, #d4a843, #ffd76b, #d4a843, transparent); }
.kpi-app .region-divider-title {
  font-size: 16px !important; font-weight: 900; text-transform: uppercase; letter-spacing: .15em;
  color: #ffd76b; white-space: nowrap;
  text-shadow: 0 1px 6px rgba(255,215,107,.35), 0 0 18px rgba(212,168,67,.30);
  padding: 4px 14px; border-radius: 4px;
  background: transparent; border: none; box-shadow: none;
}

/* ============= TIẾN ĐỘ KHU VỰC COLLAPSE ============= */
/* Make region-divider clickable: button-like with hover */
.kpi-app .region-divider.is-collapse-btn { cursor: pointer; user-select: none; transition: opacity .2s; }
.kpi-app .region-divider.is-collapse-btn:hover { opacity: .85; }
.kpi-app .region-divider.is-collapse-btn .region-divider-title {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 16px; border-radius: 6px;
  background: linear-gradient(135deg, rgba(212,168,67,.18), rgba(255,215,107,.10));
  border: 1px solid rgba(255,215,107,.30);
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title .collapse-icon {
  display: inline-block; width: 14px; height: 14px; transition: transform .25s ease;
  border: solid #ffd76b; border-width: 0 2px 2px 0; padding: 2px; transform: rotate(45deg);
}
.kpi-app .region-divider.is-collapse-btn.collapsed .region-divider-title .collapse-icon {
  transform: rotate(-45deg);
}
/* Hidden content when collapsed — applied to wrapper containing the cards */
.kpi-app .khuvuc-region { display: grid; grid-template-rows: 1fr; overflow: hidden; opacity: 1; transform: translateY(0); transition: grid-template-rows .42s cubic-bezier(.22,1,.36,1), opacity .22s ease, transform .42s cubic-bezier(.22,1,.36,1), margin .42s ease; }
.kpi-app .khuvuc-region > * { min-height: 0; overflow: hidden; }
.kpi-app .khuvuc-region.collapsed { grid-template-rows: 0fr; height: 0 !important; opacity: 0; transform: translateY(-8px); margin-top: 0 !important; margin-bottom: 0 !important; pointer-events: none; }

/* Mã mở TIẾN ĐỘ KHU VỰC */
.kpi-app .region-lock-modal { position: fixed; inset: 0; z-index: 360; display: flex; align-items: center; justify-content: center; padding: 18px; background: rgba(3,14,27,.72); backdrop-filter: blur(5px); }
.kpi-app .region-lock-card { width: min(100%, 320px); padding: 20px; border: 1px solid rgba(99,196,223,.5); border-radius: 14px; background: linear-gradient(145deg,#102b45,#081727); box-shadow: 0 22px 60px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.1); text-align: center; }
.kpi-app .region-lock-icon { width: 40px; height: 40px; margin: 0 auto 10px; display: grid; place-items: center; border-radius: 50%; color: #8de2f7; background: rgba(38,139,177,.2); border: 1px solid rgba(141,226,247,.4); }
.kpi-app .region-lock-title { color: #e9f8ff; font-size: 14px; font-weight: 900; letter-spacing: .06em; text-transform: uppercase; }
.kpi-app .region-lock-note { margin: 7px 0 14px; color: #9dc3d6; font-size: 11px; }
.kpi-app .region-lock-input { width: 100%; height: 42px; box-sizing: border-box; border: 1px solid #4589a8; border-radius: 8px; background: #07131f; color: #fff; text-align: center; letter-spacing: .32em; font-size: 18px; outline: none; }
.kpi-app .region-lock-input:focus { border-color: #8de2f7; box-shadow: 0 0 0 3px rgba(80,190,224,.14); }
.kpi-app .region-lock-error { min-height: 15px; margin-top: 7px; color: #ff9e9e; font-size: 10px; }
.kpi-app .region-lock-actions { display: flex; gap: 8px; justify-content: center; margin-top: 9px; }
.kpi-app .region-lock-actions button { min-width: 100px; height: 34px; border-radius: 7px; cursor: pointer; font: inherit; font-size: 11px; font-weight: 800; }
.kpi-app .region-lock-cancel { color: #c4d5df; background: transparent; border: 1px solid #426078; }
.kpi-app .region-lock-submit { color: #062232; background: linear-gradient(135deg,#8de2f7,#3fb5db); border: 1px solid #a5edff; }

/* ============= VINH DANH (17 ô tròn) — Wall of Fame style ============= */
/* User request (v2): bố trí so le, to nhỏ ngẫu hứng như bức tường vinh danh.
   Nền dark, ảnh chèn lên có hiệu ứng bắt mắt. 50% ô trống phía trên chứa ảnh,
   50% phía dưới để trống. */
.kpi-app .banca-imgs-section {
  margin-top: 14px;
  padding: 0;
  background:
    radial-gradient(ellipse at 20% 20%, rgba(255,215,107,.06) 0%, transparent 50%),
    radial-gradient(ellipse at 80% 60%, rgba(192,132,252,.04) 0%, transparent 50%),
    linear-gradient(180deg, #0a0e1a 0%, #050810 100%);
  border: 1px solid rgba(255,215,107,.22);
  border-radius: 14px;
  /* Section cao cố định: 50% trên chứa ảnh (wall-of-fame), 50% dưới để trống */
  min-height: 80vh;
  display: flex; flex-direction: column;
  position: relative;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,215,107,.10);
}
/* Decorative gold top border accent */
.kpi-app .banca-imgs-section::before {
  content: '';
  position: absolute; top: 0; left: 8%; right: 8%; height: 2px;
  background: linear-gradient(90deg, transparent, rgba(255,215,107,.6), rgba(212,168,67,.9), rgba(255,215,107,.6), transparent);
  z-index: 1;
}
.kpi-app .banca-imgs-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 14px 6px; flex-wrap: wrap; gap: 8px;
  position: relative; z-index: 2;
}
.kpi-app .banca-imgs-title {
  font-size: 11px; font-weight: 800; color: #ffd76b; letter-spacing: .12em;
  text-transform: uppercase; display: flex; align-items: center; gap: 6px;
  text-shadow: 0 0 12px rgba(255,215,107,.4);
}
.kpi-app .banca-imgs-wall {
  /* Wall-of-fame container: chiếm 50% phía trên của section.
     Dùng position: relative + absolute placement để ảnh so le ngẫu hứng. */
  position: relative;
  flex: 0 0 50%;
  min-height: 280px;
  margin: 0 8px;
  z-index: 2;
}
.kpi-app .banca-img-cell {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 30%, #fff8d8, #f3d77a 60%, #b89838 100%);
  border: 3px solid #ffd76b;
  box-shadow:
    0 0 0 2px rgba(255,215,107,.18),
    0 4px 14px rgba(184,152,56,.40),
    0 0 20px rgba(255,215,107,.15);
  overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer;
  transition: transform .25s ease, box-shadow .25s ease, z-index 0s;
}
.kpi-app .banca-img-cell:hover {
  transform: scale(1.12) translateZ(0);
  box-shadow:
    0 0 0 3px rgba(255,215,107,.55),
    0 8px 24px rgba(184,152,56,.60),
    0 0 32px rgba(255,215,107,.40);
  z-index: 10;
}
.kpi-app .banca-img-cell img {
  width: 100%; height: 100%; object-fit: cover; display: block;
}
.kpi-app .banca-img-cell .banca-img-placeholder {
  font-size: 10px; color: #7a5c14; font-weight: 800; text-align: center;
  padding: 2px; line-height: 1;
}
.kpi-app .banca-img-cell .banca-img-del {
  position: absolute; top: -4px; right: -4px;
  width: 18px; height: 18px;
  background: #ef4444; color: white;
  border: 2px solid #1a1a2e; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 900; cursor: pointer;
  box-shadow: 0 2px 6px rgba(0,0,0,.5);
  opacity: 0; transition: opacity .2s;
}
.kpi-app .banca-img-cell:hover .banca-img-del { opacity: 1; }
.kpi-app .banca-img-cell.is-uploading { opacity: .5; pointer-events: none; }
.kpi-app .banca-img-empty-hint {
  text-align: center; font-size: 10px; color: #8a7530; font-style: italic;
  padding: 12px 14px;
  position: relative; z-index: 2;
}
/* Bottom 50% empty space — giữ trống theo yêu cầu user.
   Thêm subtle decoration để không bị trống trải. */
.kpi-app .banca-imgs-bottom-empty {
  flex: 0 0 50%;
  position: relative;
  background:
    repeating-linear-gradient(45deg, transparent 0, transparent 20px, rgba(255,215,107,.012) 20px, rgba(255,215,107,.012) 40px);
}
.kpi-app .banca-imgs-bottom-empty::after {
  content: '';
  position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
  width: 60px; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255,215,107,.30), transparent);
}
@media (max-width: 640px) {
  .kpi-app .banca-imgs-section { min-height: 70vh; }
  .kpi-app .banca-imgs-wall { min-height: 220px; }
  /* Mobile: ảnh nhỏ hơn để vừa màn hình */
  .kpi-app .banca-img-cell { transform: scale(.85) translate(-50%, -50%); transform-origin: 0 0; }
  .kpi-app .banca-img-cell:hover { transform: scale(.95) translate(-50%, -50%); }
}
@media (min-width: 641px) {
  .kpi-app .desktop-period-filter { display: inline-flex; position: relative; }
  .kpi-app .desktop-period-filter .ctrl-select { min-width: 78px; }
  .kpi-app .desktop-period-filter .ctrl-select-popup { left: 0; right: auto; width: 300px; }
}

/* ============= VINH DANH NGÔI SAO — 2 HẠNG ĐỒNG NHẤT ============= */
.kpi-app .banca-imgs-section { min-height: 680px; border-radius: 18px; }
.kpi-app .banca-imgs-header { padding: 18px 18px 6px; }
.kpi-app .banca-imgs-title { font-size: 14px; letter-spacing: .16em; }
.kpi-app .banca-imgs-wall { flex-basis: 62%; min-height: 410px; margin: 0 12px; }
.kpi-app .banca-imgs-wall::before, .kpi-app .banca-imgs-wall::after { position: absolute; left: 50%; transform: translateX(-50%); z-index: 1; display: inline-flex; white-space: nowrap; font-size: 10px; font-weight: 900; letter-spacing: .16em; text-transform: uppercase; padding: 5px 13px; border-radius: 999px; backdrop-filter: blur(4px); }
.kpi-app .banca-imgs-wall::before { content: '✦ NGÔI SAO BẠCH KIM ✦'; top: 1px; color: #e9f7ff; border: 1px solid rgba(213,239,255,.72); background: linear-gradient(135deg, rgba(225,245,255,.20), rgba(130,190,225,.10)); box-shadow: 0 0 18px rgba(177,224,255,.24); }
.kpi-app .banca-imgs-wall::after { content: '✦ NGÔI SAO VÀNG ✦'; top: 57%; color: #ffd76b; border: 1px solid rgba(255,215,107,.62); background: linear-gradient(135deg, rgba(255,215,107,.16), rgba(184,152,56,.10)); box-shadow: 0 0 18px rgba(255,215,107,.18); }
.kpi-app .banca-imgs-wall .banca-img-cell:nth-of-type(-n+8) { border-color: #d9f1ff; background: radial-gradient(circle at 30% 30%, #fff, #d7f0ff 58%, #719bb8 100%); box-shadow: 0 0 0 2px rgba(210,239,255,.20), 0 4px 16px rgba(136,204,242,.38), 0 0 26px rgba(194,232,255,.20); }
.kpi-app .banca-imgs-wall .banca-img-cell:nth-of-type(n+9) { border-color: #ffd76b; }
.kpi-app .banca-imgs-bottom-empty { flex-basis: 38%; }
@media (max-width: 640px) { .kpi-app .banca-imgs-section { min-height: 600px; } .kpi-app .banca-imgs-wall { min-height: 360px; } .kpi-app .banca-imgs-wall::before, .kpi-app .banca-imgs-wall::after { font-size: 8px; letter-spacing: .11em; padding: 4px 9px; } }

/* Admin modal grid (upload): dùng grid đều để dễ upload — khác với wall-of-fame ở section chính */
.kpi-app .banca-admin-modal .banca-imgs-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 14px;
  align-content: center;
  justify-items: center;
  padding: 12px 4px;
}
.kpi-app .banca-admin-modal .banca-img-cell {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  max-width: 90px;
  transform: none;
  left: auto; top: auto;
}
.kpi-app .banca-admin-modal .banca-img-cell:hover {
  transform: scale(1.05);
  z-index: auto;
}
.kpi-app .banca-admin-modal .banca-img-cell .banca-img-del {
  opacity: 1; /* luôn hiện trong modal để dễ xóa */
}
@media (max-width: 640px) {
  .kpi-app .banca-admin-modal .banca-imgs-grid { grid-template-columns: repeat(3, 1fr); gap: 10px; }
}

/* ============= BANCA ADMIN MODAL (upload 22 ảnh) ============= */
.kpi-app .banca-admin-modal {
  position: fixed; inset: 0; z-index: 200;
  background: rgba(0,0,0,.7); backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
.kpi-app .banca-admin-modal-inner {
  background: #0e1424; border: 1px solid rgba(255,215,107,.30);
  border-radius: 14px; padding: 20px;
  max-width: 720px; width: 100%; max-height: 85vh; overflow-y: auto;
  box-shadow: 0 20px 60px rgba(0,0,0,.6);
}
.kpi-app .banca-admin-modal-title {
  font-size: 14px; font-weight: 800; color: #ffd76b; text-transform: uppercase;
  letter-spacing: .08em; margin-bottom: 14px;
  display: flex; align-items: center; justify-content: space-between;
}

/* ============= ĐĂNG KÝ MỤC TIÊU THÁNG — button + popup ============= */
.kpi-app .target-reg-section {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid rgba(255,255,255,.10);
}
.kpi-app .target-reg-btn {
  width: 100%;
  padding: 14px 18px;
  background: linear-gradient(135deg, #c89828 0%, #a87818 100%);
  color: #fff;
  border: none; border-radius: 10px;
  font-size: 13px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase;
  cursor: pointer; transition: transform .15s, box-shadow .15s;
  box-shadow: 0 4px 12px rgba(184,152,56,.30);
  display: flex; align-items: center; justify-content: center; gap: 8px;
}
.kpi-app .target-reg-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(184,152,56,.45); }
.kpi-app .target-reg-btn:active { transform: translateY(0); }

.kpi-app .tgr-modal {
  position: fixed; inset: 0; z-index: 200;
  background: rgba(0,0,0,.75); backdrop-filter: blur(4px);
  display: flex; align-items: stretch; justify-content: center; padding: 0;
}
.kpi-app .tgr-modal.registration-view {
  background: transparent; backdrop-filter: none; padding: 0;
}
.kpi-app .tgr-modal-inner {
  background-color: #062c72; background-image: linear-gradient(180deg, rgba(4,25,78,.08), rgba(4,25,78,.20)), url('/kpi-target-registration-poster.png');
  background-repeat: no-repeat; background-position: top center; background-size: 100% auto; border: 0;
  border-radius: 0; padding: 24px 18px 30px;
  max-width: none; width: 100vw; min-height: 100vh; height: 100%; overflow: hidden;
  box-shadow: 0 20px 60px rgba(0,0,0,.6);
}
.kpi-app .tgr-modal-inner.role-picker {
  width: min(620px, calc(100vw - 24px)); min-height: 0; height: auto; max-height: calc(100vh - 24px);
  overflow: hidden; padding: 24px 18px 22px;
  background-image: linear-gradient(180deg, #0b2b52 0%, #123f6d 52%, #0a294b 100%);
  background-color: #0b2b52;
}
.kpi-app .tgr-modal-inner.registration {
  background-attachment: fixed;
}
.kpi-app .tgr-modal-title {
  font-size: 14px; font-weight: 800; color: #6cc78a; text-transform: uppercase;
  letter-spacing: .08em; margin-bottom: 16px; text-align: center;
}
.kpi-app .tgr-choice-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin: 18px auto 0; max-width: 760px;
}
.kpi-app .tgr-choice-btn {
  min-height: 150px; padding: 24px 16px; border-radius: 12px; border: 2px solid #e6b83e;
  background: linear-gradient(180deg, rgba(9,65,145,.96), rgba(6,38,104,.96)); color: #fff;
  font-size: 17px; font-weight: 900; cursor: pointer; transition: all .15s;
  display: flex; flex-direction: column; align-items: center; gap: 6px;
}
.kpi-app .tgr-choice-btn:hover {
  background: linear-gradient(180deg, rgba(20,91,183,.98), rgba(8,51,126,.98)); transform: translateY(-2px);
  border-color: #ffe48a; box-shadow: 0 8px 22px rgba(0,0,0,.32);
}
.kpi-app .tgr-choice-btn .tgr-choice-icon { font-size: 34px; }
.kpi-app .tgr-choice-btn .tgr-choice-sub { font-size: 11px; color: #ffe08a; opacity: 1; font-weight: 700; }
.kpi-app .tgr-choice-targets { width: 100%; margin-top: 5px; padding-top: 7px; border-top: 1px solid #ffffff45; color: #dff3ff; font-size: 10px; line-height: 1.45; text-align: left; font-weight: 700; }
.kpi-app .tgr-choice-targets span { display: block; }

.kpi-app .tgr-form { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; }
.kpi-app .tgr-brand { text-align: center; padding: 4px 0 18px; border-bottom: 1px solid #d8a93b66; margin-bottom: 18px; }
.kpi-app .tgr-brand-main { color: #f4cc62; font-size: 20px; font-weight: 900; letter-spacing: .06em; text-transform: uppercase; }
.kpi-app .tgr-brand-sub { color: #86d9f4; font-size: 12px; font-weight: 800; margin-top: 5px; letter-spacing: .08em; }
.kpi-app .tgr-target-panel { margin: 12px 0 18px; padding: 14px; border: 1px solid #d8a93b88; border-radius: 10px; background: #173352; }
.kpi-app .tgr-target-panel-title { color: #ffe08a; font-size: 13px; font-weight: 900; text-align: center; text-transform: uppercase; margin-bottom: 10px; }
.kpi-app .tgr-target-row { display: grid; grid-template-columns: 1fr auto; gap: 10px; padding: 10px 0; border-bottom: 1px solid #ffffff24; color: #edf7ff; font-size: 13px; }
.kpi-app .tgr-target-row:last-child { border-bottom: 0; }
.kpi-app .tgr-check-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.kpi-app .tgr-check-card { display: flex; align-items: center; gap: 9px; padding: 12px; border: 2px solid #cfa02e; border-radius: 8px; background: rgba(18,58,111,.94); color: #fff4bd; font-size: 12px; font-weight: 900; transition: background .16s, border-color .16s, color .16s, transform .16s; }
.kpi-app .tgr-check-card.selected { background: linear-gradient(135deg, #f5c84b, #c88717); border-color: #fff2a5; color: #102f5a; transform: translateY(-1px); box-shadow: 0 5px 14px #0004; }
.kpi-app .tgr-check-card input { width: 19px; height: 19px; accent-color: #f5c84b; }
.kpi-app .tgr-check-card.selected input { accent-color: #123b70; }
.kpi-app .tgr-track-switch { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0 0; }
.kpi-app .tgr-track-switch button { min-height: 38px; border: 1px solid #d8a93b99; border-radius: 8px; background: #12305b; color: #ffe08a; font-weight: 900; cursor: pointer; }
.kpi-app .tgr-track-switch button.active { background: linear-gradient(135deg, #e3ad25, #9d6712); color: #fff; box-shadow: 0 3px 10px #0005; }
.kpi-app .tgr-field { display: flex; flex-direction: column; gap: 4px; }
.kpi-app .tgr-field-label {
  font-size: 11px; font-weight: 900; color: #ffe08a; text-transform: uppercase;
  letter-spacing: .06em;
}
.kpi-app .tgr-modal .tgr-field-input,
.kpi-app .tgr-modal .tgr-field-select {
  height: 42px; padding: 0 13px;
  background: rgba(255,249,218,.94); border: 2px solid #d9a832;
  border-radius: 9px; color: #123b70; font-size: 14px; font-weight: 800;
  outline: none; transition: border-color .15s;
  font-family: inherit;
}
.kpi-app .tgr-modal .tgr-field-input:focus,
.kpi-app .tgr-modal .tgr-field-select:focus { border-color: #fff0a3; box-shadow: 0 0 0 3px #ffd45a55; }
.kpi-app .tgr-field-select option {
  /* Danh sách native trên điện thoại dùng nền sáng: phải ép màu chữ tối
     để tên Nhóm không bị trắng trên nền trắng. */
  background: #ffffff;
  color: #142033;
  font-weight: 600;
}
.kpi-app .tgr-group-picker { position: relative; }
.kpi-app .tgr-group-picker-trigger {
  width: 100%; min-height: 42px; padding: 0 12px; border-radius: 8px;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: linear-gradient(135deg, #172238, #101a2c); border: 1px solid #57c991;
  color: #f3f8ff; font: inherit; font-size: 13px; font-weight: 700; text-align: left;
  box-shadow: inset 0 1px 0 #ffffff0d, 0 4px 14px #00000028;
}
.kpi-app .tgr-group-picker-trigger.open { border-color: #88efbd; box-shadow: 0 0 0 3px #6cc78a22; }
.kpi-app .tgr-group-picker-arrow { color: #82ddaa; font-size: 15px; line-height: 1; transition: transform .18s ease; }
.kpi-app .tgr-group-picker-trigger.open .tgr-group-picker-arrow { transform: rotate(180deg); }
.kpi-app .tgr-group-picker-menu {
  position: absolute; z-index: 260; top: calc(100% + 7px); left: 0; right: 0;
  max-height: min(300px, 42vh); overflow-y: auto; overscroll-behavior: contain;
  border: 1px solid #377b62; border-radius: 10px; background: #101b2e;
  box-shadow: 0 16px 34px #000000a0, inset 0 1px 0 #ffffff0d; padding: 4px 0;
}
.kpi-app .tgr-group-picker-option {
  width: 100%; min-height: 48px; padding: 10px 13px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  color: #e8f2fb; font: inherit; font-size: 13px; font-weight: 700; text-align: left;
  border-radius: 0; background: transparent;
}
.kpi-app .tgr-group-picker-option + .tgr-group-picker-option { border-top: 1px solid #ffffff16; }
.kpi-app .tgr-group-picker-option:hover, .kpi-app .tgr-group-picker-option:focus-visible { background: #1b3550; color: #a5f2c7; }
.kpi-app .tgr-group-picker-option.selected { background: #1a4b3a; color: #aaf4cc; }
.kpi-app .tgr-group-picker-code { color: #7ea6c8; font-size: 10px; font-weight: 800; white-space: nowrap; }
.kpi-app .tgr-group-picker-option.selected .tgr-group-picker-code { color: #91dcb3; }
.kpi-app .tgr-modal .tgr-field-input:read-only { background: rgba(230,242,255,.94); color: #31547a; border-color: #8db8dc; }
.kpi-app .tgr-field-row { display: flex; gap: 10px; }
.kpi-app .tgr-field-row > .tgr-field { flex: 1; }
.kpi-app .tgr-field-suffix {
  font-size: 10px; color: #8ab8e0; font-weight: 600; padding-top: 4px;
}
.kpi-app .tgr-actions {
  display: flex; gap: 10px; margin-top: 6px;
}
.kpi-app .tgr-btn {
  flex: 1; height: 40px; border-radius: 8px; border: none;
  font-size: 12px; font-weight: 800; letter-spacing: .05em;
  cursor: pointer; transition: all .15s;
  display: flex; align-items: center; justify-content: center; gap: 6px;
}
.kpi-app .tgr-btn-cancel { background: rgba(255,255,255,.08); color: #c0c8d0; }
.kpi-app .tgr-btn-cancel:hover { background: rgba(255,255,255,.14); }
.kpi-app .tgr-btn-confirm { background: #6cc78a; color: #062a14; }
.kpi-app .tgr-btn-confirm:hover { background: #7ed3a0; }
.kpi-app .tgr-btn-confirm:disabled { opacity: .5; cursor: not-allowed; }

/* ============= TARGET REG LIST VIEW ============= */
.kpi-app .tgr-list-shell { margin-top: 0; margin-left: auto; margin-right: auto; max-width: 100%; padding: 0 8px; }
.kpi-app .tgr-list-heading {
  min-height: 72px; display: grid; grid-template-columns: 32px minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding: 2px 0 10px;
}
.kpi-app .tgr-list-heading-copy { min-width: 0; width: 100%; justify-self: center; text-align: center; line-height: 1.08; }
.kpi-app .tgr-list-heading-top { color: #f3b144; font-size: clamp(18px, 5vw, 28px); font-weight: 950; letter-spacing: .06em; text-transform: uppercase; }
.kpi-app .tgr-list-heading-bottom { margin-top: 6px; color: #f3b144; font-size: clamp(13px, 3.2vw, 17px); font-weight: 900; letter-spacing: .035em; }
.kpi-app .tgr-list-heading-spacer { width: 32px; }
.kpi-app .tgr-list-table-wrap {
  overflow-x: auto; -webkit-overflow-scrolling: touch;
  background: transparent; border: 0; border-radius: 0; padding: 0; margin-top: 14px;
  box-shadow: none;
}
.kpi-app .tgr-list-table-meta {
  display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
  min-width: 0; padding: 0 2px 8px; color: #b9d2c5; font-size: 10px; background: transparent; border: 0;
}
.kpi-app .tgr-list-table-meta em { color: #8dab9b; font-size: 9px; font-style: italic; white-space: nowrap; margin-left: auto; }
.kpi-app .tgr-list-table { width: 100%; min-width: 0; border-collapse: separate; border-spacing: 0; table-layout: fixed; font-size: 12px; background: #fff; border: 1px solid #c9dfd4; box-shadow: 0 10px 22px #00000052; }
.kpi-app .tgr-list-table thead th {
  background: linear-gradient(180deg, #239a69, #16845a); color: #ffffff;
  padding: 10px 8px; text-align: center !important; font-size: 10px; font-weight: 900;
  text-transform: uppercase; letter-spacing: .05em; border-right: 1px solid #ffffff30; border-bottom: 2px solid #117049;
  white-space: normal; line-height: 1.15;
}
.kpi-app .tgr-list-table tbody td {
  padding: 11px 9px; color: #183548; border-right: 1px solid #e0ebe5; border-bottom: 1px solid #d8e7df;
  vertical-align: middle; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: #ffffff;
}
.kpi-app .tgr-list-table tbody tr:nth-child(even) td { background: #f4faf6; }
.kpi-app .tgr-list-table tbody tr:hover td { background: #e6f6eb; }
.kpi-app .tgr-list-table th:last-child, .kpi-app .tgr-list-table td:last-child { border-right: 0; }
.kpi-app .tgr-list-table .tgr-col-stt { width: 5%; text-align: center; }
.kpi-app .tgr-list-table .tgr-col-nhom { width: 15%; }
.kpi-app .tgr-list-table .tgr-col-name { width: 18%; }
.kpi-app .tgr-list-table .tgr-col-cv { width: 6%; text-align: center; }
.kpi-app .tgr-list-table .tgr-col-afyp { width: 17%; text-align: center; }
.kpi-app .tgr-list-table .tgr-col-luot { width: 7%; text-align: center; }
.kpi-app .tgr-list-table .tgr-col-note { width: 20%; }
.kpi-app .tgr-list-empty {
  text-align: center; padding: 30px 16px; color: #668274; font-size: 12px; font-style: italic; background: #fff;
}
.kpi-app .tgr-list-actions { display: flex; gap: 6px; justify-content: flex-end; }
.kpi-app .tgr-list-action-btn {
  height: 26px; padding: 0 8px; border-radius: 6px; border: none;
  font-size: 10px; font-weight: 700; cursor: pointer; transition: all .15s;
  display: inline-flex; align-items: center; gap: 4px;
}
.kpi-app .tgr-list-action-btn.edit { background: rgba(108,199,138,.16); color: #6cc78a; }
.kpi-app .tgr-list-action-btn.edit:hover { background: rgba(108,199,138,.30); }
.kpi-app .tgr-list-action-btn.del { background: rgba(239,68,68,.16); color: #f87171; }
.kpi-app .tgr-list-action-btn.del:hover { background: rgba(239,68,68,.30); }

/* Mobile compact: smaller fonts/padding */
@media (max-width: 640px) {
  .kpi-app .tgr-modal-inner { padding: 18px 12px 24px; background-size: auto 100%; background-position: top center; }
  .kpi-app .tgr-choice-grid { grid-template-columns: 1fr; gap: 12px; margin-top: 12px; }
  .kpi-app .tgr-choice-btn { min-height: 112px; padding: 16px 12px; font-size: 15px; }
  .kpi-app .tgr-choice-btn .tgr-choice-icon { font-size: 28px; }
  .kpi-app .tgr-list-heading { grid-template-columns: 30px minmax(0, 1fr) 30px; }
  .kpi-app .tgr-list-heading-top { font-size: 20px; }
  .kpi-app .tgr-list-heading-bottom { font-size: 14px; }
  .kpi-app .tgr-list-table-meta { min-width: 0; font-size: 8px; padding-bottom: 7px; }
  .kpi-app .tgr-list-table-meta em { display: block; font-size: 8px; }
  .kpi-app .tgr-list-table { font-size: 9px; }
  .kpi-app .tgr-list-table thead th { padding: 8px 3px; font-size: 8px; letter-spacing: 0; }
  .kpi-app .tgr-list-table tbody td { padding: 9px 3px; }
  .kpi-app .tgr-list-table .tgr-col-stt { width: 7%; }
  .kpi-app .tgr-list-table .tgr-col-nhom { width: 21%; }
  .kpi-app .tgr-list-table .tgr-col-name { width: 28%; }
  .kpi-app .tgr-list-table .tgr-col-cv { width: 6%; }
  .kpi-app .tgr-list-table .tgr-col-afyp { width: 11%; }
  .kpi-app .tgr-list-table .tgr-col-luot { width: 7%; }
  .kpi-app .tgr-list-table .tgr-col-note { width: 8%; }
  .kpi-app .rg-head { padding: 10px 12px; }
  .kpi-app .rg-head-name { font-size: 11px; }
  .kpi-app .rg-head-pct { font-size: 15px; }
  .kpi-app .rg-afyp { font-size: 1.2rem; }
  .kpi-app .rg-sum-val { font-size: 14px; }
  .kpi-app .rg-sum-label { font-size: 8px; }
  .kpi-app .rg-summary { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
  .kpi-app .rg-summary.rg-summary-banca { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  .kpi-app .rg-ad-table thead th:nth-child(1) { width: 20%; text-align: center; padding-left: 2px; }
  .kpi-app .rg-ad-table thead th:nth-child(2) { width: 28%; }
  .kpi-app .rg-ad-table thead th:nth-child(n+3) { width: 10.4%; }
  .kpi-app .rg-ad-table thead th { font-size: 8px; padding: 5px 2px; }
  .kpi-app .rg-ad-table tbody td { font-size: 9px; padding: 6px 1px; }
  .kpi-app .rg-ad-table tbody td:first-child { padding-left: 5px; }
  .kpi-app .rg-ad-avatar { width: 36px; height: 36px; }
  .kpi-app .rg-ad-avatar-ph { font-size: 10px; }
  .kpi-app .rg-ad-name-cell,
  .kpi-app .rg-ad-name-line,
  .kpi-app .rg-ad-afyp { min-width: 0; max-width: 100%; overflow: hidden; }
  .kpi-app .rg-ad-name { font-size: 8.5px; }
  .kpi-app .rg-ad-name-pct { font-size: 7px; }
  .kpi-app .rg-ad-sub { font-size: 6.5px; }
  .kpi-app .rg-ad-afyp { display: block; font-size: 8px; letter-spacing: -.02em; }
  .kpi-app .rg-ad-val { font-size: 8.5px; }
  .kpi-app .rg-ad-mini-prog { width: 36px; }
  /* Đảm bảo bảng AD căn cùng lề 12px với header/AFYP row trên mobile */
  .kpi-app .rg-ad-table { width: calc(100% - 24px); margin: 0 12px; }
  .kpi-app .rg-afyp-row { padding: 10px 12px; }
}

/* Desktop: hide mobile-only region, use rg-wrap */
@media (min-width: 900px) {
  .kpi-app .mob-region-wrap { display: none !important; }
  .kpi-app .mobile-only { display: none !important; }
  .kpi-app .rg-wrap { display: flex; flex-direction: column; gap: 22px; }
  .kpi-app .rg-card { max-width: 900px; margin: 0 auto; }
  .kpi-app .tgr-list-shell { max-width: 1180px; padding: 0 22px; }
  .kpi-app .tgr-list-table { font-size: 13px; }
  .kpi-app .tgr-list-table thead th { padding: 12px 11px; font-size: 11px; }
  .kpi-app .tgr-list-table tbody td { padding: 12px 11px; }
}


/* Skeleton */
.kpi-app .skel { border-radius: 12px; background: linear-gradient(90deg, #ffffff08 25%, #ffffff0f 50%, #ffffff08 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; }
@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
.kpi-app .skel-cty { height: 140px; margin-bottom: 10px; margin-top: 32px; }
.kpi-app .skel-phong { height: 70px; margin-top: 12px; }
.kpi-app .skel-ad { height: 50px; }

/* Error */
.kpi-app .error-state { background: #ef44440d; border: 1px solid #ef44441f; border-radius: 16px; padding: 40px 20px; text-align: center; }
.kpi-app .error-state p { color: #fca5a5; font-size: 13px; margin-bottom: 16px; }

/* Detail View */
.kpi-app .detail-shell { margin-top: 0; margin-left: auto; margin-right: auto; max-width: 100%; }
.kpi-app .detail-topbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; position: sticky; top: 0; z-index: 50; padding: 4px 0; }
.kpi-app .btn-back-u { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 9px; border: none; background: rgba(255,255,255,.05); color: var(--muted); cursor: pointer; transition: all .2s; flex-shrink: 0; }
.kpi-app .btn-back-u:hover { color: var(--accent); background: rgba(108,199,138,.1); }
.kpi-app .detail-hero { text-align: center; padding: 0; }
.kpi-app .detail-title { font-size: clamp(1.45rem, 5vw, 2rem); font-weight: 900; text-transform: uppercase; color: #ffb12b; letter-spacing: -.03em; line-height: 1.05; }
.kpi-app .detail-meta { margin-top: 4px; font-size: 12px; color: #7da0cb; font-weight: 500; }
.kpi-app .month-grid { display: grid; grid-template-columns: repeat(9, 1fr); gap: 4px; margin-top: 10px; }
.kpi-app .month-cell { padding: 6px 2px 5px; border-radius: 8px; border: 1px solid #008080; background: #0a3434; color: #b9ffff; cursor: pointer; font-family: inherit; text-align: center; transition: all .2s; display: flex; align-items: center; justify-content: center; }
.kpi-app .month-cell:hover { background: #0d4b4b; color: #f3ffff; }
.kpi-app .month-cell.on { background: #008080; color: #003b3b; box-shadow: 0 6px 16px #00808033; }
.kpi-app .month-cell .mc-label { font-size: 9px; font-weight: 800; }
.kpi-app .detail-list-wrap { margin-top: 10px; display: flex; flex-direction: column; gap: 5px; }

/* Detail divider — thin line between top3 and group list */
.kpi-app .detail-divider {
  height: 1px; margin: 14px 8px 10px;
  background: linear-gradient(90deg, transparent 0%, #2a5a8a 20%, #3a7cc8 50%, #2a5a8a 80%, transparent 100%);
  opacity: .6;
}

/* AD Filter — slim dropdown (between top3 and group list) */
.kpi-app .detail-ad-filter-wrap { position: relative; margin: 0 8px 10px; display: flex; justify-content: center; }
.kpi-app .detail-ad-filter-btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 12px;
  border-radius: 99px;
  background: rgba(255,255,255,.05); border: 1px solid #2a4a70;
  color: #c0d8f0; font-family: inherit; font-size: 11px; font-weight: 700;
  cursor: pointer; transition: all .2s;
}
.kpi-app .detail-ad-filter-btn:hover { background: rgba(255,255,255,.1); border-color: #3a7cc8; color: #c8e0ff; }
.kpi-app .detail-ad-filter-label { white-space: nowrap; }
.kpi-app .detail-ad-filter-caret { font-size: 9px; color: #6ab0e8; transition: transform .2s; }
.kpi-app .detail-ad-filter-wrap.open .detail-ad-filter-caret { transform: rotate(180deg); }
.kpi-app .detail-ad-filter-overlay { position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,.35); }
.kpi-app .detail-ad-filter-popup {
  position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%);
  min-width: 200px; max-width: calc(100vw - 32px); max-height: 280px; overflow-y: auto;
  background: #0f2040ee; border: 1px solid #2a5a8a; border-radius: 10px;
  box-shadow: 0 18px 36px #00000066; backdrop-filter: blur(14px);
  padding: 6px; z-index: 70;
  display: flex; flex-direction: column; gap: 3px;
}
.kpi-app .detail-ad-filter-opt {
  min-height: 32px; padding: 0 12px;
  border-radius: 6px; border: 1px solid transparent;
  background: transparent; color: #c0d8f0;
  font-family: inherit; font-size: 11px; font-weight: 700;
  cursor: pointer; transition: all .15s; text-align: left;
}
.kpi-app .detail-ad-filter-opt:hover { background: #1a3a5e; color: #fff; }
.kpi-app .detail-ad-filter-opt.on { background: linear-gradient(135deg, #3a7cc8, #2a6ab8); color: #fff; border-color: #5090d8; }

/* ============= AD DETAIL POPUP ============= */
.kpi-app .adp-overlay {
  position: fixed; inset: 0; z-index: 200;
  background:
    radial-gradient(circle at 50% 38%, rgba(46, 112, 168, .22) 0%, rgba(10, 36, 60, .08) 38%, transparent 64%),
    rgba(2, 15, 28, .80);
  backdrop-filter: blur(7px) saturate(.82);
  display: flex; align-items: center; justify-content: center;
  padding: 12px;
  animation: adpFadeIn .2s ease-out;
}
@keyframes adpFadeIn { from { opacity: 0; } to { opacity: 1; } }

.kpi-app .adp-modal {
  width: 100%; max-width: 1080px;
  /* Chiều cao = 3× kích thước đã thu nhỏ (1/4 → 3/4 so với ban đầu) */
  height: calc(75vh - 18px); min-height: 450px; max-height: 570px;
  position: relative;
  background: linear-gradient(145deg, #ffffff 0%, #f5f9fd 48%, #e7eff7 100%);
  border: 2px solid #8eabc5;
  border-radius: 0; overflow: hidden;
  outline: 1px solid rgba(255,255,255,.70); outline-offset: -3px;
  box-shadow:
    0 34px 86px rgba(0, 8, 20, .62),
    0 14px 30px rgba(5, 36, 68, .34),
    0 0 0 1px rgba(10, 54, 92, .45),
    0 0 34px rgba(58, 124, 200, .16),
    inset 0 1px 0 rgba(255,255,255,.95),
    inset 0 -1px 0 rgba(42, 86, 126, .16);
  display: flex; flex-direction: column;
  transform: scale(.9);
  transform-origin: center center;
  animation: adpIn .24s cubic-bezier(.22, 1, .36, 1);
  will-change: transform, opacity;
}
/* Popup AD/nhóm ôm sát nội dung khi ít TVV; danh sách dài mới cuộn bên trong. */
.kpi-app .adp-modal.is-member-detail {
  height: auto;
  min-height: 0;
  max-height: min(570px, calc(100vh - 24px));
}
.kpi-app .adp-modal.is-member-detail .adp-body {
  flex: 0 1 auto;
  grid-template-rows: auto minmax(0, auto);
  overflow: hidden;
}
.kpi-app .adp-modal.is-member-detail .adp-table-wrap {
  flex: 0 1 auto;
  max-height: 330px;
}
@keyframes adpIn {
  from { opacity: 0; transform: scale(.18); }
  to   { opacity: 1; transform: scale(.9); }
}

.kpi-app .adp-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 7px 12px;
  background: linear-gradient(180deg, #4388d2 0%, #2f73bf 48%, #245d9e 100%);
  border-bottom: 3px solid #173f6d;
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.42),
    inset 0 -1px 0 rgba(0,0,0,.22),
    0 5px 14px rgba(10, 48, 82, .30);
  flex-shrink: 0;
}
.kpi-app .adp-header-name {
  color: #fff; font-size: 13px; font-weight: 900;
  text-shadow: 0 1px 0 rgba(0,0,0,.25);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  letter-spacing: .02em;
}
.kpi-app .adp-close {
  flex-shrink: 0; width: 26px; height: 26px; border-radius: 5px;
  background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.25);
  color: #fff; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  transition: background .15s, transform .15s;
}
.kpi-app .adp-close:hover { background: rgba(255,255,255,.32); transform: rotate(90deg); }

.kpi-app .adp-body {
  flex: 1; min-height: 0;
  display: grid; grid-template-rows: auto 1fr; gap: 4px;
  padding: 6px 8px 8px;
  overflow: auto;
  box-shadow: inset 0 10px 18px rgba(35, 76, 112, .08);
}

.kpi-app .adp-top {
  display: flex; flex-direction: column;
  min-height: 0; overflow: hidden;
  border-bottom: 1px solid #c8d8ea;
  padding-bottom: 4px;
}
.kpi-app .adp-top-grid {
  display: grid; grid-template-columns: 1fr 2fr; gap: 8px;
  flex: 1; min-height: 0;
  overflow-y: auto;
}
.kpi-app .adp-bottom {
  display: flex; flex-direction: column; gap: 4px;
  min-height: 0; overflow: hidden;
}
.kpi-app .adp-block { display: flex; flex-direction: column; gap: 4px; min-width: 0; }

.kpi-app .adp-section-label {
  font-size: 10px; font-weight: 800; color: #1a3a5e;
  text-transform: uppercase; letter-spacing: .04em;
  border-left: 3px solid #3a7cc8; padding-left: 6px;
  flex-shrink: 0;
}
.kpi-app .adp-section-name {
  text-transform: none; color: #2a6ab8; font-weight: 900; letter-spacing: 0;
}

.kpi-app .adp-nhom-buttons {
  display: flex; flex-wrap: wrap; gap: 5px;
}
.kpi-app .adp-nhom-btn {
  padding: 5px 12px; border-radius: 6px;
  background: linear-gradient(180deg, #ffffff 0%, #f0f5fa 100%);
  border: 1.5px solid #3a7cc8;
  color: #1a3a5e; font-family: inherit; font-size: 10px; font-weight: 800;
  cursor: pointer; transition: all .12s;
  box-shadow: 0 2px 4px rgba(58, 124, 200, 0.18), inset 0 1px 0 #ffffff;
  white-space: nowrap;
}
.kpi-app .adp-nhom-btn:hover {
  background: #eaf3ff; border-color: #2a6ab8;
  box-shadow: 0 3px 6px rgba(58, 124, 200, 0.25), inset 0 1px 0 #ffffff;
}
.kpi-app .adp-nhom-btn.on {
  background: linear-gradient(135deg, #3a7cc8 0%, #2a6ab8 100%);
  color: #fff; border-color: #1a4a7a;
  box-shadow: 0 3px 8px rgba(58, 124, 200, 0.45), inset 0 1px 0 #ffffff66;
}

.kpi-app .adp-info-grid {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
}
.kpi-app .adp-info-row {
  background: linear-gradient(180deg, #ffffff 0%, #f4f8fc 100%);
  border: 1.5px solid #3a7cc8; border-radius: 4px;
  padding: 5px 4px;
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  gap: 2px;
  box-shadow: 0 2px 4px rgba(58, 124, 200, 0.15), inset 0 1px 0 #ffffff;
  min-width: 0;
}
.kpi-app .adp-info-key {
  font-size: 9px; font-weight: 800; color: #5a7088;
  text-transform: uppercase; letter-spacing: .03em;
  text-align: center;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  width: 100%;
  line-height: 1.15;
}
.kpi-app .adp-info-val {
  font-size: 11px; font-weight: 900; color: #1a3a5e;
  text-align: center;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  width: 100%;
}
.kpi-app .adp-info-row-tvv { grid-column: span 4; }
.kpi-app .adp-info-sub { font-size: 9.5px; font-weight: 700; color: #5a7088; }

.kpi-app .adp-table-wrap {
  flex: 1; min-height: 0;
  border: 1px solid #c8d8ea; border-radius: 4px; overflow: auto;
  box-shadow: 0 2px 6px rgba(20, 50, 90, .12);
  background: #ffffff;
  scrollbar-width: thin;
  scrollbar-color: #b8c8d8 transparent;
}
.kpi-app .adp-table-wrap::-webkit-scrollbar { width: 5px; height: 5px; }
.kpi-app .adp-table-wrap::-webkit-scrollbar-track { background: transparent; }
.kpi-app .adp-table-wrap::-webkit-scrollbar-thumb {
  background: #b8c8d8; border-radius: 3px;
}
.kpi-app .adp-table-wrap::-webkit-scrollbar-thumb:hover { background: #8aa0b8; }
.kpi-app .adp-table {
  width: 100%; border-collapse: separate; border-spacing: 0;
  font-size: 10px;
  background: transparent;
}
.kpi-app .adp-table thead {
  background: #3a7cc8;
  position: sticky; top: 0; z-index: 2;
}
.kpi-app .adp-table thead tr { background: #3a7cc8; }
.kpi-app .adp-table thead th {
  background: #3a7cc8;
  color: #fff; font-weight: 800; text-transform: uppercase; letter-spacing: .03em;
  padding: 5px 4px; text-align: center; white-space: nowrap;
  border-right: 1px solid #2a5a8a;
  border-bottom: 1px solid #2a5a8a;
  font-size: 9px;
}
.kpi-app .adp-table thead th:last-child { border-right: none; }
.kpi-app .adp-table thead tr:nth-child(2) th {
  border-top: 1px solid #2a5a8a;
}
.kpi-app .adp-th-stt { width: 28px; }
.kpi-app .adp-th-code { width: 84px; }
.kpi-app .adp-th-name { min-width: 130px; max-width: 190px; }
.kpi-app .adp-th-pos { width: 30px; }
.kpi-app .adp-th-ip { border-left: 1px solid #2a5a8a; padding: 5px 4px !important; position: relative; }
.kpi-app .adp-th-ip-label { display: inline-block; }
.kpi-app .adp-th-ip-unit {
  position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
  font-style: italic; font-weight: 500;
  font-size: 6.5px; opacity: 0.85;
  pointer-events: none;
}
.kpi-app .adp-th-month { width: 32px; font-size: 9px; padding: 4px 1px; }

.kpi-app .adp-table tbody tr { transition: background .12s; }
.kpi-app .adp-table tbody tr:hover {
  background: linear-gradient(180deg, #f0f8ff 0%, #e0ecfa 100%);
}
.kpi-app .adp-table tbody tr:first-child td { border-top: none; }
.kpi-app .adp-table tbody td {
  padding: 4px 3px; text-align: center;
  border-top: 1px dashed #c8d4e0;
  border-right: 1px solid #d8e2ec;
  font-weight: 700; color: #2a4a6a; white-space: nowrap;
  font-size: 9.5px;
}
.kpi-app .adp-table tbody td:last-child { border-right: none; }
.kpi-app .adp-td-stt { color: #8aa0b8; font-weight: 800; }
.kpi-app .adp-td-code { font-family: monospace; font-size: 8.5px; color: #5a7088; }
.kpi-app .adp-td-name {
  text-align: left !important; color: #1a3a5e; font-weight: 800;
  max-width: 190px; overflow: hidden; text-overflow: ellipsis;
}
.kpi-app .adp-td-pos {
  font-weight: 900; color: #2a6ab8;
  background: #eaf2fb;
  border-left: 1px solid #d0deec; border-right: 1px solid #d0deec;
}
.kpi-app .adp-td-ip { color: #8aa0b8; font-weight: 700; }
.kpi-app .adp-td-ip.has { color: #B45309; font-weight: 900; background: #fff8e8; }
.kpi-app .adp-empty {
  padding: 20px 10px; text-align: center;
  color: #8aa0b8; font-style: italic; font-size: 11px;
}

.kpi-app .rg-ad-row-clickable { cursor: pointer; }
.kpi-app .rg-ad-table tbody tr.rg-ad-row-clickable:hover {
  background: linear-gradient(180deg, #e8f3ff 0%, #d4e5f8 100%) !important;
  box-shadow: inset 0 0 0 1.5px #3a7cc8aa;
}

/* Mobile: shrink everything, fit one viewport, table scrolls internally */
@media (max-width: 720px) {
  .kpi-app .adp-overlay { padding: 4px; }
  .kpi-app .adp-modal {
    max-width: 100%; height: 75vh; min-height: 390px; max-height: 570px;
    border-radius: 0;
    border-width: 1.5px;
    box-shadow:
      0 24px 58px rgba(0, 8, 20, .65),
      0 10px 24px rgba(5, 36, 68, .38),
      0 0 0 1px rgba(10, 54, 92, .42),
      inset 0 1px 0 rgba(255,255,255,.92);
  }
  .kpi-app .adp-modal.is-member-detail {
    height: auto;
    min-height: 0;
    max-height: calc(100dvh - 8px);
  }
  .kpi-app .adp-modal.is-member-detail .adp-table-wrap { max-height: 48dvh; }
  .kpi-app .adp-header { padding: 5px 9px; }
  .kpi-app .adp-header-name { font-size: 11px; }
  .kpi-app .adp-close { width: 22px; height: 22px; }
  .kpi-app .adp-body {
    grid-template-rows: auto 1fr; gap: 3px; padding: 4px 5px 5px;
  }
  .kpi-app .adp-top { padding-bottom: 3px; }
  .kpi-app .adp-top-grid { gap: 5px; }
  .kpi-app .adp-section-label { font-size: 8px; padding-left: 5px; }
  .kpi-app .adp-nhom-btn { padding: 3px 8px; font-size: 8px; }
  .kpi-app .adp-info-grid { gap: 3px; }
  .kpi-app .adp-info-row { padding: 4px 3px; }
  .kpi-app .adp-info-key { font-size: 7px; }
  .kpi-app .adp-info-val { font-size: 9px; }
  .kpi-app .adp-info-sub { font-size: 7.5px; }
  .kpi-app .adp-table { font-size: 8px; }
  .kpi-app .adp-table thead th { padding: 3px 2px; font-size: 7.5px; }
  .kpi-app .adp-th-stt { width: 22px; }
  .kpi-app .adp-th-code { width: 62px; }
  .kpi-app .adp-th-name { min-width: 95px; max-width: 130px; }
  .kpi-app .adp-th-pos { width: 22px; }
  .kpi-app .adp-th-month { width: 22px; padding: 2px 1px; }
  .kpi-app .adp-th-ip-unit { font-size: 5.5px; }
  .kpi-app .adp-table tbody td { padding: 2.5px 2px; font-size: 7.5px; }
  .kpi-app .adp-td-code { font-size: 7px; }
  .kpi-app .adp-td-name { max-width: 130px; }
}


/* Flat detail list — no Phong/AD headers */
.kpi-app .detail-list-flat { gap: 6px; }
.kpi-app .dt-bn-flat { margin: 0; }

/* Flat group item — minimal rounding, compact */
.kpi-app .grp-item-flat {
  width: 100%; text-align: left; cursor: pointer;
  border-radius: 3px !important;
  padding: 5px 10px 5px !important;
  gap: 14px !important;
}
.kpi-app .grp-head-line {
  display: flex; align-items: center; gap: 4px;
  flex-wrap: nowrap; overflow: hidden;
  position: relative; z-index: 1;
}
.kpi-app .grp-head-line .grp-name {
  font-size: 11px; flex: 0 1 auto; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.kpi-app .grp-tn-inline {
  font-size: 9px; font-weight: 600; color: #8ab8e0;
  font-style: italic; flex: 1 1 auto; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.kpi-app .grp-head-line .grp-pct {
  font-size: 11px; font-weight: 900; flex-shrink: 0; margin-left: auto;
}
.kpi-app .grp-item-flat .grp-bot-row { margin-top: 1px; }
.kpi-app .grp-item { position: relative; display: flex; flex-direction: column; gap: 3px; padding: 6px 10px 5px; border-radius: 10px; background: #1e2f46; border: 1px solid #008080; overflow: hidden; animation: cardSlideIn .4s ease-out both; transition: transform .2s, border-color .2s; }
.kpi-app .grp-item:hover { border-color: #008080; transform: translateY(-1px); }
.kpi-app .grp-fill { position: absolute; inset: 0 auto 0 0; width: 0; background: linear-gradient(90deg, #2b4a6a, #365d84); opacity: .55; transition: width .9s cubic-bezier(.22,1,.36,1); }
.kpi-app .grp-item.is-top .grp-fill { background: linear-gradient(90deg, #1a5c54, #22796e); opacity: .6; }
.kpi-app .grp-item > * { position: relative; z-index: 1; }
.kpi-app .grp-top-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.kpi-app .grp-name { font-weight: 800; font-size: 12px; color: #e8f0f8; line-height: 1.2; flex: 1; }
.kpi-app .grp-tn-name { font-size: 9px; font-weight: 600; color: #8ab8e0; line-height: 1.2; font-style: italic; }
.kpi-app .grp-pct { font-size: 12px; font-weight: 900; white-space: nowrap; flex-shrink: 0; }
.kpi-app .grp-bot-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.kpi-app .grp-stats-inline { display: inline-flex; align-items: baseline; gap: 3px; white-space: nowrap; }
.kpi-app .grp-stat-main { font-size: 10px; font-weight: 700; color: #b8d0ea; white-space: nowrap; }
.kpi-app .grp-stat-kh { font-size: 10px; font-weight: 600; color: #5a7da0; white-space: nowrap; }
.kpi-app .grp-prog-row { margin-top: 2px; }
.kpi-app .grp-prog { height: 4px; border-radius: 999px; overflow: hidden; background: #ffffff14; width: 100%; }
.kpi-app .grp-prog-fill { height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #4a9fd4, #7dc8f0); transition: width .9s cubic-bezier(.22,1,.36,1); will-change: width; }
.kpi-app .grp-item.is-top .grp-prog-fill { background: linear-gradient(90deg, #2fbfa8, #4ee8cc); }

/* --- Avatar nhóm tròn (trái) + đẩy nội dung thẻ sang phải (yêu cầu 19/11/2026) --- */
/* grp-fill phải giữ absolute: rule .grp-item > * (specificity bằng, đứng sau) từng ghi đè
   position thành relative → fill thành flex item in-flow chiếm width 100% → avatar
   bị đẩy lệch giữa/thẻ, không thẳng lề trái (lỗi ảnh chụp 21/11/2026). */
.kpi-app .grp-item-flat .grp-fill { position: absolute !important; inset: 0 auto 0 0 !important; -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 12px), transparent 100%); mask-image: linear-gradient(90deg, #000 calc(100% - 12px), transparent 100%); }
.kpi-app .grp-item-flat { flex-direction: row; align-items: center; justify-content: flex-start; gap: 14px; }
.kpi-app .grp-item-flat .grp-item-body { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.kpi-app .grp-avatar {
  position: relative; flex: 0 0 auto; width: 46px; height: 46px;
  border-radius: 50%; display: grid; place-items: center;
  background: radial-gradient(circle at 30% 25%, #3a5a7f, #16283e 78%);
  border: 1.6px solid rgba(125, 200, 240, .55);
  box-shadow: 0 0 0 1px rgba(0,0,0,.25), inset 0 1px 3px rgba(255,255,255,.12);
}
.kpi-app .grp-avatar img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
.kpi-app .grp-avatar-ph { font-size: 15px; font-weight: 900; letter-spacing: .02em; color: #9fd8f7; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
.kpi-app .grp-avatar-admin { position: absolute; right: -7px; bottom: -7px; display: flex; gap: 3px; z-index: 3; }
.kpi-app .grp-avatar-edit {
  width: 19px; height: 19px; border-radius: 50%; display: grid; place-items: center;
  background: #0d4d4d; color: #f3ffff; border: 1px solid #008080; cursor: pointer; padding: 0;
}
.kpi-app .grp-avatar-edit.grp-avatar-del { background: #6b1d1d; border-color: #a03030; }
.kpi-app .grp-avatar-updating { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(125,200,240,.3); border-top-color: #7dc8f0; animation: nmc-kpi-spin .8s linear infinite; }
@keyframes nmc-kpi-spin { to { transform: rotate(360deg); } }
/* --- Icon khóa quản trị KPI trên header trang chính --- */
.kpi-app .kpi-admin-btn {
  margin-left: auto; width: 30px; height: 30px; flex: 0 0 auto;
  display: grid; place-items: center; cursor: pointer;
  border-radius: 50%; padding: 0;
  background: rgba(20, 34, 54, .55); color: #7a92b4;
  border: 1px solid rgba(122, 146, 180, .35);
  transition: all .2s;
}
.kpi-app .kpi-admin-btn:hover { color: #b8d2ee; border-color: rgba(160,190,220,.55); }
.kpi-app .kpi-admin-btn.authed { color: #4ee8cc; background: rgba(13, 77, 77, .5); border-color: rgba(78, 232, 204, .55); box-shadow: 0 0 8px rgba(78,232,204,.25); }

/* Detail View Hierarchy */
.kpi-app .dt-phong { margin-top: 14px; border-radius: 10px; overflow: hidden; background: #0e1c30; border: 1px solid #1a3050; }
.kpi-app .dt-phong-head { padding: 8px 12px; font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: .08em; color: #ffe0a0; background: linear-gradient(135deg, #c89828, #a87818); }
.kpi-app .dt-ad { padding: 0 6px; }
.kpi-app .dt-ad-head { padding: 6px 10px; margin-top: 6px; font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: .06em; color: #a0c8f0; border-left: 3px solid #3a7cc8; background: #0a1a2e; border-radius: 0 6px 6px 0; }
.kpi-app .dt-bn { margin-top: 4px; }
.kpi-app .dt-bn .grp-item { margin: 0; }
.kpi-app .dt-tvv-list { padding: 4px 8px 6px 20px; display: flex; flex-wrap: wrap; gap: 3px 8px; background: #0a1525; border-radius: 0 0 8px 8px; }
.kpi-app .dt-tvv { display: inline-flex; align-items: center; gap: 4px; font-size: 9px; line-height: 1.3; }
.kpi-app .dt-tvv-idx { color: #3a5a7a; font-weight: 700; min-width: 10px; }
.kpi-app .dt-tvv-name { color: #c8d8ea; font-weight: 700; }
.kpi-app .dt-tvv-role { font-size: 7px; font-weight: 800; padding: 1px 4px; border-radius: 3px; text-transform: uppercase; letter-spacing: .02em; }
.kpi-app .dt-tvv-role.role-tb { background: #d4a03044; color: #f0d070; }
.kpi-app .dt-tvv-role.role-tn { background: #3a7cc844; color: #7ab8f0; }
.kpi-app .dt-tvv-role.role-tvv { background: #2a4a6044; color: #8aa0b8; }

/* Top 3 Podium */
.kpi-app .top3-section { margin-top: 18px; }
.kpi-app .top3-grid { display: grid; grid-template-columns: 1fr 1.32fr 1fr; gap: 12px; align-items: end; max-width: 700px; margin: 0 auto; }
.kpi-app .top3-card { border-radius: 12px; padding: 12px 8px 10px; text-align: center; animation: cardSlideIn .5s ease-out both; position: relative; overflow: hidden; box-shadow: 0 8px 20px #00000040; }
.kpi-app .top3-rank { font-size: 13px; font-weight: 900; margin-bottom: 6px; display: flex; align-items: center; justify-content: center; gap: 4px; }
.kpi-app .top3-rank-label { font-size: 9px; font-weight: 950; letter-spacing: .08em; text-transform: uppercase; }
.kpi-app .top3-rank-num { font-size: 10px; font-weight: 900; width: 20px; height: 20px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; line-height: 1; }
.kpi-app .top3-name { font-size: 10px; font-weight: 900; color: #fff8ec; margin-bottom: 5px; line-height: 1.2; padding: 0 2px; text-shadow: 0 1px 1px rgba(0,0,0,.28); }
.kpi-app .top3-val { font-size: 11px; font-weight: 900; color: #fff8ec; margin-bottom: 3px; text-shadow: 0 1px 1px rgba(0,0,0,.24); }
.kpi-app .top3-bar { height: 2px; border-radius: 999px; margin: 5px auto 4px; width: 60%; opacity: .8; }
.kpi-app .top3-pct { font-size: 10px; font-weight: 800; color: rgba(255,248,236,.9); text-shadow: 0 1px 1px rgba(0,0,0,.22); }
.kpi-app .top3-crown { font-size: 14px; margin-bottom: 5px; }
.kpi-app .top3-first { padding-top: 16px; padding-bottom: 14px; z-index: 2; transform: translateY(-6px); }
.kpi-app .top3-first .top3-name { font-size: 11px; }
.kpi-app .top3-first .top3-val { font-size: 13px; }
.kpi-app .t3-gold { background: linear-gradient(145deg, #fff2b6 0%, #e7c76c 18%, #c9942f 38%, #f7df89 56%, #b6801f 78%, #f4d774 100%); border: 1.5px solid #f2d27a; color: #4c3105; }
.kpi-app .t3-gold .top3-rank-num { background: linear-gradient(145deg, #fff3c5, #d6a22d 72%, #b17d1c); color: #4a3005; }
.kpi-app .t3-gold .top3-bar { background: linear-gradient(90deg, transparent, rgba(150,102,18,.85), transparent); }
.kpi-app .t3-gold .top3-name, .kpi-app .t3-gold .top3-val, .kpi-app .t3-gold .top3-pct { color: #4a3005; text-shadow: none; }
.kpi-app .t3-silver { background: linear-gradient(145deg, #f5f8fc 0%, #cfd7e1 22%, #9ca9b6 42%, #edf2f7 58%, #7f8b98 82%, #dfe5eb 100%); border: 1.5px solid #d8e0e8; color: #243240; }
.kpi-app .t3-silver .top3-rank-num { background: linear-gradient(145deg, #ffffff, #b8c2cc 70%, #8a97a5); color: #23303e; }
.kpi-app .t3-silver .top3-bar { background: linear-gradient(90deg, transparent, rgba(78,93,108,.8), transparent); }
.kpi-app .t3-silver .top3-name, .kpi-app .t3-silver .top3-val, .kpi-app .t3-silver .top3-pct { color: #223140; text-shadow: none; }
.kpi-app .t3-bronze { background: linear-gradient(145deg, #f2cfb3 0%, #d49763 20%, #a65e31 42%, #e1ad7d 58%, #7f431f 84%, #c98552 100%); border: 1.5px solid #d6a06f; color: #40200f; }
.kpi-app .t3-bronze .top3-rank-num { background: linear-gradient(145deg, #f4dbc5, #ba7340 72%, #8b4d25); color: #3d1f10; }
.kpi-app .t3-bronze .top3-bar { background: linear-gradient(90deg, transparent, rgba(112,55,23,.82), transparent); }
.kpi-app .t3-bronze .top3-name, .kpi-app .t3-bronze .top3-val, .kpi-app .t3-bronze .top3-pct { color: #3d1f10; text-shadow: none; }

/* Podium: ảnh tròn nhóm + khung vàng/bạc/đồng; cấp độ thể hiện bằng chất liệu, không dùng chữ TOP. */
.kpi-app .top3-avatar-frame {
  width: 52px; height: 52px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  overflow: hidden; flex: 0 0 auto;
}
.kpi-app .top3-avatar-frame img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
.kpi-app .top3-avatar-ph { font-size: 17px; font-weight: 900; letter-spacing: .02em; }
.kpi-app .top3-avatar-frame.rank-1 {
  border: 3px solid transparent;
  background: linear-gradient(#f7df89, #c9942f) padding-box, linear-gradient(145deg, #fff3c5, #d6a22d 60%, #8f6410) border-box;
  box-shadow: 0 0 16px rgba(230, 190, 70, .65);
}
.kpi-app .top3-avatar-frame.rank-2 {
  border: 3px solid transparent;
  background: linear-gradient(#eef2f7, #9ca9b6) padding-box, linear-gradient(145deg, #ffffff, #b8c2cc 60%, #6e7b89) border-box;
  box-shadow: 0 0 12px rgba(200, 215, 230, .55);
}
.kpi-app .top3-avatar-frame.rank-3 {
  border: 3px solid transparent;
  background: linear-gradient(#f4dbc5, #ba7340) padding-box, linear-gradient(145deg, #f4dbc5, #ba7340 60%, #7a3d1c) border-box;
  box-shadow: 0 0 12px rgba(220, 150, 90, .55);
}
.kpi-app .top3-avatar-frame.rank-1 .top3-avatar-ph { color: #4a3005; }
.kpi-app .top3-avatar-frame.rank-2 .top3-avatar-ph { color: #23303e; }
.kpi-app .top3-avatar-frame.rank-3 .top3-avatar-ph { color: #3d1f10; }
.kpi-app .top3-avatar-frame.rank-1 { width: 60px; height: 60px; border-width: 4px; box-shadow: 0 0 0 2px rgba(255,226,125,.28), 0 0 20px rgba(230,190,70,.72); }
.kpi-app .top3-avatar-frame.rank-2 { border-width: 3px; box-shadow: 0 0 0 1px rgba(235,243,252,.24), 0 0 14px rgba(200,215,230,.62); }
.kpi-app .top3-avatar-frame.rank-3 { border-width: 3px; box-shadow: 0 0 0 1px rgba(244,205,169,.2), 0 0 14px rgba(220,150,90,.58); }

/* Calendar View */
.kpi-app .sub-header { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 0; position: sticky; top: 0; z-index: 50; }
.kpi-app .sub-header .btn-back-u { position: absolute; left: 0; top: 50%; transform: translateY(-50%); }
.kpi-app .sub-title { font-size: clamp(1.45rem, 5vw, 2rem); font-weight: 900; color: #ffb12b; text-transform: uppercase; letter-spacing: -.03em; text-align: center; line-height: 1.05; }
.kpi-app .sub-line-wrap { padding: 0 24px; margin-top: 12px; }
.kpi-app .sub-line { height: 1px; background: linear-gradient(90deg, transparent, #d4a84340, #d4a84366, #d4a84340, transparent); }
.kpi-app .cal-filter { display: grid; grid-template-columns: repeat(6, 1fr); gap: 3px; margin-top: 10px; }
.kpi-app .cal-fbtn { padding: 4px 2px; border-radius: 6px; border: 1.2px solid #008080; background: #083636; color: #b9ffff; cursor: pointer; font-family: inherit; font-weight: 700; font-size: 8px; text-align: center; transition: all .2s; min-height: 24px; }
.kpi-app .cal-fbtn:hover { background: #0d4d4d; color: #f3ffff; }
.kpi-app .cal-fbtn.on { background: #008080; color: #003b3b; border-color: #008080; box-shadow: 0 0 10px #0080804d; font-weight: 900; }
.kpi-app .cal-scope-filter { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 5px; margin: 8px auto 0; max-width: 980px; }
.kpi-app .cal-scope-btn { min-height: 30px; padding: 5px 6px; border-radius: 7px; border: 1px solid #31566f; background: #0c2638; color: #b8cfdf; font-size: 9px; font-weight: 800; line-height: 1.15; text-align: center; transition: all .18s ease; }
.kpi-app .cal-scope-btn:hover { background: #12384f; border-color: #4b7897; color: #effaff; }
.kpi-app .cal-scope-btn.on { background: linear-gradient(135deg, #0b6d69, #0b8078); border-color: #5ed6c9; color: #f2fffd; box-shadow: 0 4px 14px #0080803d, inset 0 1px 0 #ffffff20; }
.kpi-app .cal-wrap { background: #f7ffff; border-radius: 8px; overflow: hidden; box-shadow: 0 16px 40px #0000004d; border: 1px solid #00808066; border-bottom: 3px solid #008080; margin-top: 10px; }
.kpi-app .cal-head { background: #008080; color: #f7fffe; font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: .08em; padding: 6px 0; display: grid; grid-template-columns: 42px minmax(0,1fr) 60px; text-align: center; border-radius: 8px 8px 0 0; }
.kpi-app .cal-head span { padding: 0 6px; display: flex; align-items: center; justify-content: center; min-height: 100%; }
.kpi-app .cal-row { display: grid; grid-template-columns: 42px minmax(0,1fr) 60px; gap: 0; border-bottom: 1px dashed #00808055; transition: background .2s; animation: cardSlideIn .4s ease-out both; background: #f7ffff; align-items: stretch; }
.kpi-app .cal-row:hover { background: #eef9f9; }
.kpi-app .cal-row.is-today { background: #e0f2fe; box-shadow: inset 0 0 0 2px #38bdf8; }
.kpi-app .cal-row.is-weekend { background: #e8f4f0; }
.kpi-app .cal-row.is-sunday { background: #f5e8e8; }
.kpi-app .cal-day { padding: 5px 4px; font-weight: 900; font-size: 11px; color: #008080; background: #f1fbfb; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
.kpi-app .cal-day-num { line-height: 1; font-size: 11px; }
.kpi-app .cal-day-week { font-size: 7px; font-weight: 700; color: #5a7a99; line-height: 1; }
.kpi-app .cal-row.is-sunday .cal-day { color: #dc2626; background: #fde8e8; }
.kpi-app .cal-row.is-sunday .cal-day-week { color: #dc2626; }
.kpi-app .cal-row.is-weekend .cal-day { color: #ea580c; background: #fff0e0; }
.kpi-app .cal-row.is-weekend .cal-day-week { color: #ea580c; }
.kpi-app .cal-text { border-left: 1px solid #00808055; padding: 5px 7px; font-weight: 600; font-size: 10.5px; line-height: 1.25; color: #1a2e1a; display: flex; flex-direction: column; justify-content: center; gap: 2px; background: #f7ffff; }
.kpi-app .cal-owner { min-width: 50px; border-left: 1px solid #00808055; padding: 4px 3px; font-size: 8px; color: #2a3a2a; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; text-align: center; background: #f7ffff; word-break: break-word; }
.kpi-app .cal-empty { color: #94a3b8; font-style: italic; }
.kpi-app .cal-line { display: block; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; }
.kpi-app .cal-line.editable { cursor: pointer; padding: 2px 4px; border-radius: 3px; transition: background .12s, box-shadow .12s; }
.kpi-app .cal-line.editable.authed:hover { background: #fef9c3; box-shadow: 0 0 0 1px #facc15; }
.kpi-app .cal-line.editable.locked { cursor: pointer; }
.kpi-app .cal-line.editable.locked::before {
  content: '🔒';
  display: inline-block;
  margin-right: 4px;
  font-size: 9px;
  vertical-align: middle;
  opacity: 0.55;
}
.kpi-app .cal-line.editable.locked:hover { background: #f1f5f9; box-shadow: 0 0 0 1px #94a3b8; }
.kpi-app .cal-owner-tag {
  display: inline-block; padding: 1px 4px; border-radius: 3px;
  font-size: 7.5px; font-weight: 800; line-height: 1.2;
  max-width: 100%; white-space: normal; word-break: break-word; overflow-wrap: anywhere;
}

/* Settings button (gear, top-right of calendar header) */
.kpi-app .cal-settings-btn {
  margin-left: auto; width: 30px; height: 30px; border-radius: 7px;
  background: #083636; border: 1.5px solid #008080; color: #b9ffff;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; transition: all .15s;
}
.kpi-app .cal-settings-btn:hover { background: #0d4d4d; color: #f3ffff; }
.kpi-app .cal-settings-btn.authed {
  background: #008080; color: #003b3b; border-color: #008080;
  box-shadow: 0 0 12px #00808066;
}

/* Calendar modals */
.kpi-app .cal-modal-overlay {
  position: fixed; inset: 0; z-index: 300;
  background: rgba(4, 24, 40, 0.72); backdrop-filter: blur(3px);
  display: flex; align-items: center; justify-content: center;
  padding: 16px;
  animation: calFadeIn .14s ease-out;
}
@keyframes calFadeIn { from { opacity: 0; } to { opacity: 1; } }
.kpi-app .cal-modal {
  width: 100%; max-width: 440px;
  background: linear-gradient(180deg, #ffffff 0%, #f0f5fa 100%);
  border-radius: 10px; overflow: hidden;
  box-shadow: 0 20px 50px #00000066, 0 0 0 1px #c8d8ea;
  animation: calIn .18s cubic-bezier(.22,1,.36,1);
  display: flex; flex-direction: column;
}
@keyframes calIn { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: none; } }
.kpi-app .cal-modal-pwd { max-width: 360px; }
.kpi-app .cal-modal-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 14px;
  background: linear-gradient(135deg, #008080 0%, #006666 100%);
  color: #f7fffe; font-size: 13px; font-weight: 900;
  letter-spacing: .02em;
  border-bottom: 2px solid #004d4d;
}
.kpi-app .cal-modal-x {
  background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.25);
  color: #fff; cursor: pointer; width: 24px; height: 24px; border-radius: 5px;
  font-size: 16px; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
  transition: background .15s;
}
.kpi-app .cal-modal-x:hover { background: rgba(255,255,255,.32); }
.kpi-app .cal-modal-body { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.kpi-app .cal-modal-hint { font-size: 11px; color: #475569; margin: 0 0 4px; font-weight: 600; }
.kpi-app .cal-pwd-input {
  width: 100%; padding: 9px 12px; border-radius: 6px;
  border: 1.5px solid #c8d8ea; background: #fff;
  font-size: 14px; font-family: monospace; letter-spacing: .2em;
  text-align: center; color: #1a2e1a;
  transition: border-color .12s;
}
.kpi-app .cal-pwd-input:focus { outline: none; border-color: #008080; box-shadow: 0 0 0 3px #00808022; }
.kpi-app .cal-pwd-input.err { border-color: #dc2626; box-shadow: 0 0 0 3px #dc262622; }
.kpi-app .cal-pwd-err { color: #dc2626; font-size: 10.5px; font-weight: 700; text-align: center; }
.kpi-app .cal-field { display: flex; flex-direction: column; gap: 5px; }
.kpi-app .cal-field-label {
  font-size: 10px; font-weight: 800; color: #475569;
  text-transform: uppercase; letter-spacing: .04em;
}
.kpi-app .cal-field-input {
  width: 100%; padding: 8px 10px; border-radius: 6px;
  border: 1.5px solid #c8d8ea; background: #fff;
  font-size: 12px; color: #1a2e1a; font-family: inherit;
  transition: border-color .12s;
}
.kpi-app .cal-field-input:focus { outline: none; border-color: #008080; box-shadow: 0 0 0 3px #00808022; }
.kpi-app .cal-field-textarea {
  width: 100%; min-height: 80px; padding: 8px 10px; border-radius: 6px;
  border: 1.5px solid #c8d8ea; background: #fff;
  font-size: 12px; color: #1a2e1a; font-family: inherit; line-height: 1.4;
  resize: vertical; transition: border-color .12s;
}
.kpi-app .cal-field-textarea:focus { outline: none; border-color: #008080; box-shadow: 0 0 0 3px #00808022; }
.kpi-app .cal-owner-grid {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;
}
.kpi-app .cal-owner-opt {
  padding: 6px 4px; border-radius: 5px;
  background: #fff; border: 1.5px solid #c8d8ea;
  color: #1a3a5e; font-family: inherit; font-size: 10px; font-weight: 800;
  cursor: pointer; transition: all .12s;
  white-space: nowrap;
}
.kpi-app .cal-owner-opt:hover { background: #f0f7ff; border-color: #5090d8; }
.kpi-app .cal-owner-custom { display: none !important; }
.kpi-app .cal-owner-opt.on { color: #fff; }
.kpi-app .cal-owner-custom { margin-top: 6px; }
.kpi-app .cal-edit-err { color: #dc2626; font-size: 10.5px; font-weight: 700; }
.kpi-app .cal-modal-actions {
  display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px;
}
.kpi-app .cal-modal-save {
  padding: 8px 18px; border-radius: 6px;
  background: linear-gradient(135deg, #008080 0%, #006666 100%);
  color: #f7fffe; border: none; cursor: pointer;
  font-family: inherit; font-size: 12px; font-weight: 900;
  transition: all .12s;
}
.kpi-app .cal-modal-save:hover { box-shadow: 0 3px 10px #00808055; }
.kpi-app .cal-modal-save:disabled { opacity: 0.6; cursor: wait; }
.kpi-app .cal-modal-del {
  padding: 8px 14px; border-radius: 6px;
  background: #fff; border: 1.5px solid #dc2626;
  color: #dc2626; cursor: pointer;
  font-family: inherit; font-size: 12px; font-weight: 800;
  transition: all .12s;
}
.kpi-app .cal-modal-del:hover { background: #dc2626; color: #fff; }
.kpi-app .cal-modal-del:disabled { opacity: 0.6; cursor: wait; }

/* Desktop */
.kpi-app .desktop-split { display: none; }
.kpi-app .dsk-company { display: none; }
.kpi-app .dsk-ad-wrap { display: none; }
.kpi-app .kpi-ad.is-phong { display: none; }
.kpi-app .afyp-chart-wrap { display: none; background: linear-gradient(145deg, #070e1a, #0c1b30, #0a1628); border: 1px solid #1a3355; border-radius: 16px; padding: 16px 18px 18px; box-shadow: 0 12px 40px #00000050; }
.kpi-app .afyp-chart-title { font-size: .82rem; font-weight: 700; color: #a0d4f0; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
.kpi-app .afyp-chart { position: relative; width: 100%; height: 240px; }
.kpi-app .afyp-chart svg { width: 100%; height: 100%; }
.kpi-app .afyp-chart-summary { display: grid; grid-template-columns: repeat(3,1fr); gap: 8px; margin-bottom: 14px; }
.kpi-app .sum-item { background: linear-gradient(135deg, #0a1a2e, #0d2240); border: 1px solid #1a3355; border-radius: 10px; padding: 8px 10px; text-align: center; }
.kpi-app .sum-label { font-size: .58rem; font-weight: 700; color: #5a8aaa; text-transform: uppercase; letter-spacing: .05em; margin-bottom: 3px; }
.kpi-app .sum-val { font-size: .85rem; font-weight: 900; color: #e0f0ff; line-height: 1.1; }
.kpi-app .sum-val.green { color: #4ade80; } .kpi-app .sum-val.gold { color: #fbbf24; } .kpi-app .sum-val.red { color: #f87171; }
.kpi-app .chart-legend { display: flex; gap: 12px; margin-top: 14px; justify-content: center; flex-wrap: wrap; }
.kpi-app .legend-item { display: flex; align-items: center; gap: 6px; font-size: .7rem; color: #7aa0be; }
.kpi-app .legend-dot { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }

/* ============================================================
   DESKTOP LAYOUT — Redesigned for balanced, proportional UI
   Breakpoints:
   - @media (min-width: 900px)  → base desktop (laptop 1024–1399)
   - @media (min-width: 1400px) → large desktop (1440–1699)
   - @media (min-width: 1700px) → XL desktop (≥1700)
   Container max-width: 1280 / 1440 / 1560 — centered, never stretched
   ============================================================ */

/* === Base desktop (≥900px) === */
@media (min-width: 900px) {
  /* --- Layout shell --- */
  .kpi-app .mob-region-wrap { display: none; }
  .kpi-app .region-divider { display: flex !important; margin: 28px 0 16px; }
  .kpi-app .afyp-chart-wrap { display: block; }
  .kpi-app .app-wrap { max-width: 1280px; margin: 0 auto; padding: 28px 32px 48px; }
  .kpi-app #view-main { display: flex; flex-direction: column; gap: 0; padding: 0; max-width: 100%; margin: 0; }
  /* Khi #view-main không active (đang ở detail/calendar) → phải ẩn.
     Rule #view-main { display:flex } specificity cao hơn .view/.view.active,
     cần rule tường minh để đè lại khi không có class .active. */
  .kpi-app #view-main:not(.active) { display: none !important; }
  .kpi-app #view-main header { width: 100%; margin-bottom: 0; }

  /* --- Main header --- */
  .kpi-app .ctrl-select-wrap { position: static; }
  .kpi-app .ctrl-select-popup { left: auto; right: 0; width: 380px; max-width: calc(100vw - 64px); grid-template-columns: repeat(4, minmax(0,1fr)); }
  .kpi-app .main-header { display: flex; align-items: center; gap: 14px; }
  .kpi-app .hero-title { font-size: clamp(1.8rem, 2.4vw, 2.2rem) !important; margin: 0 !important; }
  .kpi-app .hero-sub { display: block; font-size: 11px !important; }
  .kpi-app .ctrl-bar { margin-top: 12px !important; gap: 14px; }
  .kpi-app .ctrl-hint { font-size: 11px; }
  .kpi-app .ctrl-select { height: 40px; padding: 0 16px; font-size: 12px; }
  .kpi-app .ctrl-select-period { padding: 0 18px; }
  .kpi-app .ctrl-select-period .ctrl-period-label { font-size: 15px; }
  .kpi-app .ctrl-select-opt { min-height: 38px; font-size: 12px; }
  .kpi-app .sync-status { width: 40px; height: 40px; }

  /* --- Notification banner: bigger, more readable --- */
  .kpi-app .kpi-notice-banner { height: 40px; }
  .kpi-app .kpi-notice-marquee { font-size: 13px; padding: 0 32px; }

  /* --- Nav grid: ẩn trên desktop (đã move vào split-center) --- */
  .kpi-app .nav-grid.mobile-only { display: none !important; }
  /* --- Nav grid desktop (bên trong split-center): 6 nút đều nhau --- */
  .kpi-app .nav-grid.dsk-nav { display: grid !important; grid-template-columns: repeat(6, 1fr); gap: 12px; width: 100%; margin: 0 0 16px; flex-wrap: nowrap; }
  .kpi-app .nav-grid.dsk-nav .nav-row-3 { display: contents; }
  .kpi-app .nav-grid.dsk-nav .nav-btn { padding: 12px 8px; font-size: 11px; min-height: 56px; }
  .kpi-app .nav-row-3 { display: contents; }
  .kpi-app .nav-btn { flex: 1; padding: 11px 14px; font-size: 12px; border-radius: 7px; white-space: nowrap; }
  .kpi-app .nav-btn .nav-icon svg { width: 18px; height: 18px; }

  /* --- Company strip — BỎ NỀN TỔNG (các ô đã tách biệt) --- */
  .kpi-app .dsk-company {
    display: flex; flex-direction: column; gap: 0;
    background: transparent;
    border: none;
    border-radius: 0;
    overflow: visible;
    margin-top: 20px;
    box-shadow: none;
  }
  .kpi-app .dsk-cty-top { display: grid; grid-template-columns: 280px 1fr; gap: 10px; padding: 0; }
  .kpi-app .dsk-cty-left { display: flex; flex-direction: column; border-radius: 9px; overflow: hidden; }
  .kpi-app .dsk-cty-main-head { padding: 9px 18px; background: linear-gradient(135deg, #f2b24d, #d4a030); display: flex; align-items: center; gap: 8px; }
  .kpi-app .dsk-cty-main-label { font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: .14em; color: #fff; }
  .kpi-app .dsk-cty-main-body { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 18px 22px; background: #132a4a; gap: 8px; }
  .kpi-app .dsk-cty-pct { font-size: 2.8rem; font-weight: 900; line-height: 1; color: #ffe0a0; text-shadow: 0 0 24px rgba(242,178,77,.32); }
  .kpi-app .dsk-cty-prog-wrap { margin-top: 4px; }
  .kpi-app .dsk-cty-prog { width: 100%; height: 10px; border-radius: 2px; background: repeating-linear-gradient(105deg, #9bc9e5 0 4px, #edf8ff 4px 6px); border: 1px solid rgba(255,255,255,.72); overflow: hidden; box-shadow: inset 0 1px 3px rgba(27,71,112,.25), 0 0 0 1px rgba(74,130,174,.24); }
  .kpi-app .dsk-cty-prog-fill { height: 100%; border-radius: 1px; background: repeating-linear-gradient(105deg, #22c55e 0 4px, #86efac 4px 6px); transition: width 1s cubic-bezier(.22,1,.36,1); box-shadow: 0 0 12px rgba(34,197,94,.45); }
  .kpi-app .dsk-cty-afyp { margin-top: 6px; font-size: 1.5rem; font-weight: 900; color: #fff; line-height: 1.1; }
  .kpi-app .dsk-cty-kh { font-size: .8rem; font-weight: 700; color: #6ab0e8; }
  .kpi-app .dsk-cty-right { display: flex; flex-direction: column; gap: 6px; }
  .kpi-app .dsk-cty-tier { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; flex: 1; }
  .kpi-app .dsk-cty-kpi { overflow: hidden; border-radius: 8px; display: flex; flex-direction: column; box-shadow: 0 2px 6px rgba(0,0,0,.2); }
  .kpi-app .dsk-cty-kpi-head { padding: 8px 10px; display: flex; align-items: center; justify-content: center; gap: 4px; }
  .kpi-app .dsk-cty-kpi-label { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: .07em; color: #fff; line-height: 1.2; white-space: nowrap; text-align: center; }
  .kpi-app .dsk-cty-kpi-sub { font-size: 0.7em; font-weight: 700; opacity: .75; margin-left: 2px; }
  .kpi-app .dsk-cty-kpi-body { background: #132a4a; flex: 1; display: flex; align-items: center; justify-content: center; padding: 14px 8px; text-align: center; }
  .kpi-app .dsk-cty-kpi-val { font-size: 1.35rem; font-weight: 800; line-height: 1; text-shadow: 0 0 10px currentColor; }
  .kpi-app .dsk-cty-kpi.hd .dsk-cty-kpi-head { background: #3a7cc8; } .kpi-app .dsk-cty-kpi.hd .dsk-cty-kpi-val { color: #7ab8f0; }
  .kpi-app .dsk-cty-kpi.td .dsk-cty-kpi-head { background: #8a7ab8; } .kpi-app .dsk-cty-kpi.td .dsk-cty-kpi-val { color: #b8a8e0; }
  .kpi-app .dsk-cty-kpi.chuan .dsk-cty-kpi-head { background: #2a9aaa; } .kpi-app .dsk-cty-kpi.chuan .dsk-cty-kpi-val { color: #60d0d8; }
  .kpi-app .dsk-cty-kpi.ip .dsk-cty-kpi-head { background: #c8a848; } .kpi-app .dsk-cty-kpi.ip .dsk-cty-kpi-val { color: #f0d070; }
  .kpi-app .dsk-cty-kpi.ns .dsk-cty-kpi-head { background: #5a9a68; } .kpi-app .dsk-cty-kpi.ns .dsk-cty-kpi-val { color: #80d890; }
  .kpi-app .dsk-cty-kpi.dl .dsk-cty-kpi-head { background: #a08050; } .kpi-app .dsk-cty-kpi.dl .dsk-cty-kpi-val { color: #e0b870; }
  .kpi-app .dsk-cty-kpi.sl .dsk-cty-kpi-head { background: #6a88a8; } .kpi-app .dsk-cty-kpi.sl .dsk-cty-kpi-val { color: #a0c0e0; }
  .kpi-app .dsk-cty-kpi.tbtn .dsk-cty-kpi-head { background: #7C3AED; } .kpi-app .dsk-cty-kpi.tbtn .dsk-cty-kpi-val { color: #c4b5fd; }
  .kpi-app .dsk-cty-progress { width: 100%; height: 5px; background: #0d1e36; }
  .kpi-app .dsk-cty-progress-fill { height: 100%; transition: width 1s cubic-bezier(.22,1,.36,1); background: linear-gradient(90deg, #40d890, #70f0b8); box-shadow: 0 0 8px rgba(64,216,144,.32); }

  /* --- Desktop split: 2 cột, cột PHẢI co giãn theo nội dung (không cắt AD)
     TRÁI (3fr): 5 nút nav + Công ty + Biểu đồ (chart fill phần còn lại)
     PHẢI (1fr): 4 phòng dọc — mỗi card cao theo nội dung AD, không bị ẩn --- */
  .kpi-app .desktop-split {
    display: grid; grid-template-columns: 3fr 1fr; gap: 20px;
    width: 100%; align-items: stretch; margin-top: 14px;
    /* Tăng height + min-height để 4 phòng có đủ chỗ hiển thị AD không bị ẩn */
    height: calc(100vh - 200px);
    min-height: 640px;
  }
  .kpi-app .split-left { display: none; }
  .kpi-app .split-center { display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 0; height: 100%; }
  /* minmax(0, 1fr): 4 row BẰNG NHAU — row shrink được dưới content size.
     AD table scroll nội bộ (rg-ad-wrap overflow-y:auto) → không cắt info, không expand row. */
  .kpi-app .split-right { display: grid; grid-template-rows: repeat(4, minmax(0, 1fr)); gap: 10px; min-width: 0; height: 100%; padding-left: 4px; border-left: 1px solid rgba(255,255,255,.06); }
  /* Chart fill phần còn lại của split-center, co giãn được */
  .kpi-app .split-center .afyp-chart-wrap { flex: 1 1 0; min-height: 0; overflow: hidden; }
  .kpi-app .afyp-chart { min-height: 0 !important; flex: 1 1 0; }
  .kpi-app .afyp-chart-wrap { padding: 20px 22px 22px; border-radius: 14px; }
  .kpi-app .afyp-chart-title { font-size: .95rem; font-weight: 800; margin-bottom: 16px; gap: 10px; }
  .kpi-app .afyp-chart-title svg { width: 18px; height: 18px; }
  .kpi-app .afyp-chart-summary { gap: 10px; margin-bottom: 18px; }
  .kpi-app .sum-item { padding: 12px 12px; border-radius: 10px; }
  .kpi-app .sum-label { font-size: .65rem; margin-bottom: 5px; }
  .kpi-app .sum-val { font-size: 1rem; }
  .kpi-app .afyp-chart { min-height: 260px; }
  .kpi-app .chart-legend { gap: 16px; margin-top: 18px; }
  .kpi-app .legend-item { font-size: .78rem; }
  .kpi-app .legend-dot { width: 12px; height: 12px; }

  /* --- 4 ô PHÒNG xếp DỌC — BẰNG NHAU chiều cao, AD table scroll nội bộ nếu dài --- */
  /* dept-section fill 100% grid row height, overflow hidden để rg-card không grow vượt row */
  .kpi-app .dept-section { display: flex; min-width: 0; min-height: 0; height: 100%; overflow: hidden; }
  /* rg-card fill 100% dept-section, overflow hidden → clipped bởi grid row boundary */
  .kpi-app .dept-section > .rg-card,
  .kpi-app .dept-section > .banca-separator + .rg-card { flex: 1 1 0; width: 100%; min-width: 0; min-height: 0; height: 100%; overflow: hidden; }
  .kpi-app .rg-card { border-radius: 8px; display: flex; flex-direction: column; min-height: 0; height: 100%; }
  /* rg-ad-wrap scroll nội bộ — hiển thị ĐẦY ĐỦ content qua scroll, không cắt */
  .kpi-app .rg-card .rg-ad-wrap { overflow-y: auto; flex: 1 1 0; min-height: 0; }
  /* Các block fixed phía trên không co giãn, không shrink */
  .kpi-app .rg-card > .rg-head,
  .kpi-app .rg-card > .rg-afyp-row,
  .kpi-app .rg-card > .rg-prog,
  .kpi-app .rg-card > .rg-summary,
  .kpi-app .rg-card > .rg-divider { flex: 0 0 auto; }

  /* --- Region divider: ẩn trên desktop (đã bỏ theo yêu cầu user) --- */
  .kpi-app .region-divider { display: none !important; }

  /* --- Banca separator: ẩn trên desktop (rg-card.is-banca đã có border-top vàng).
     Nếu giữ separator sẽ ăn mất 15px height trong flex → card BANCA bị thấp hơn 3 card kia. --- */
  .kpi-app .split-right .banca-separator { display: none !important; }

  /* --- Department cards (rg-card) — typography cho cột hẹp, COMPACT để fit 141px height --- */
  .kpi-app .rg-head { padding: 6px 10px; }
  .kpi-app .rg-head-left { gap: 5px; }
  .kpi-app .rg-head-name { font-size: 10px; letter-spacing: .03em; line-height: 1.15; }
  .kpi-app .rg-head-pct { font-size: 14px; }
  .kpi-app .rg-afyp-row { padding: 3px 10px 4px; }
  .kpi-app .rg-afyp { font-size: .85rem; }
  .kpi-app .rg-afyp-unit { font-size: .55em; }
  .kpi-app .rg-kh { font-size: 8px; }
  .kpi-app .rg-prog { height: 4px; margin: 0 10px 4px; border-radius: 99px; }
  /* Summary: 1 row 4-col trên desktop để tiết kiệm chiều dọc cho AD table */
  .kpi-app .rg-summary { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; gap: 1px; }
  .kpi-app .rg-sum-cell { padding: 3px 2px; min-height: 26px; }
  .kpi-app .rg-sum-label { font-size: 7.5px; margin-bottom: 1px; }
  .kpi-app .rg-sum-val { font-size: 11px; }
  .kpi-app .rg-summary.rg-summary-banca { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  .kpi-app .rg-divider { display: none; }
  .kpi-app .rg-ad-wrap { padding: 2px 0 4px; flex: 1 1 auto; min-height: 0; overflow-y: auto; }
  .kpi-app .rg-ad-table { width: calc(100% - 20px); margin: 0 10px; font-size: 9px; border-radius: 4px; }
  .kpi-app .rg-ad-table thead th { font-size: 8px; padding: 3px 3px; }
  .kpi-app .rg-ad-table thead th:first-child { padding-left: 8px; }
  .kpi-app .rg-ad-table tbody td { padding: 3px 3px; font-size: 9px; line-height: 1.1; }
  .kpi-app .rg-ad-table tbody td:first-child { padding-left: 8px; }
  .kpi-app .rg-ad-name { font-size: 9px; }
  .kpi-app .rg-ad-sub { font-size: 8px; }
  .kpi-app .rg-ad-afyp { font-size: 9px; }
  .kpi-app .rg-ad-afyp-unit { font-size: .6em; }
  .kpi-app .rg-ad-val { font-size: 9px; }
  .kpi-app .rg-banca-tvv-count { font-size: 9px; padding: 3px 6px; }

  /* --- Hidden legacy desktop blocks --- */
  .kpi-app .kpi-phong { display: none !important; }
  .kpi-app .kpi-ad.is-phong { display: none !important; }
  .kpi-app .ad-grid { display: none !important; }
  .kpi-app .dsk-ad-wrap { display: none !important; }

  /* --- Detail view --- */
  .kpi-app #view-detail { padding: 0; }
  .kpi-app #view-detail .detail-shell { max-width: 100%; width: 100%; margin: 0 auto; padding: 0; }
  .kpi-app .sub-header { padding: 0 0 10px; }
  .kpi-app .sub-title { font-size: 24px; }
  .kpi-app .detail-meta { font-size: 14px; margin-top: 8px; }
  .kpi-app .month-grid { grid-template-columns: repeat(9, 1fr); gap: 6px; margin-top: 16px; max-width: 720px; margin-left: auto; margin-right: auto; }
  .kpi-app .month-cell { padding: 10px 4px; }
  .kpi-app .mc-label { font-size: 12px; }
  .kpi-app .top3-section { margin-top: 28px; }
  .kpi-app .top3-grid { max-width: 880px; gap: 18px; }
  .kpi-app .top3-card { padding: 18px 14px 14px; border-radius: 14px; }
  .kpi-app .top3-rank { font-size: 15px; margin-bottom: 8px; }
  .kpi-app .top3-rank-num { width: 24px; height: 24px; font-size: 12px; }
  .kpi-app .top3-name { font-size: 13px; margin-bottom: 7px; }
  .kpi-app .top3-val { font-size: 14px; margin-bottom: 5px; }
  .kpi-app .top3-pct { font-size: 12px; }
  .kpi-app .top3-first { padding-top: 22px; padding-bottom: 18px; }
  .kpi-app .top3-first .top3-name { font-size: 14px; }
  .kpi-app .top3-first .top3-val { font-size: 16px; }
  .kpi-app .detail-divider { margin: 28px 0 18px; }
  .kpi-app .detail-ad-filter-wrap { margin: 0 0 18px; }
  .kpi-app .detail-ad-filter-btn { padding: 10px 18px; font-size: 12px; border-radius: 99px; }
  .kpi-app .detail-ad-filter-label { font-size: 13px; }
  .kpi-app .detail-ad-filter-caret { font-size: 11px; }
  .kpi-app .detail-ad-filter-popup { width: 320px; padding: 10px; gap: 5px; }
  .kpi-app .detail-ad-filter-opt { min-height: 40px; font-size: 13px; border-radius: 7px; }
  .kpi-app #view-detail .detail-list-wrap { display: flex; flex-direction: column; gap: 8px; max-width: 100%; width: 100%; margin: 0 auto; }
  .kpi-app .grp-item { padding: 12px 16px 11px; border-radius: 12px; }
  .kpi-app .grp-head-line { gap: 8px; }
  .kpi-app .grp-head-line .grp-name { font-size: 14px; }
  .kpi-app .grp-tn-inline { font-size: 12px; }
  .kpi-app .grp-head-line .grp-pct { font-size: 16px; }
  .kpi-app .grp-stats-inline { gap: 6px; font-size: 13px; }
  .kpi-app .grp-prog { height: 8px; border-radius: 99px; }
  .kpi-app #view-detail .dt-phong { max-width: 100%; margin-left: 0; margin-right: 0; }

  /* --- Calendar view --- */
  .kpi-app #view-calendar { padding: 0; }
  .kpi-app #view-calendar .cal-filter { max-width: 720px; margin: 18px auto 0; grid-template-columns: repeat(6, 1fr); gap: 6px; }
  .kpi-app .cal-fbtn { padding: 10px 4px; font-size: 12px; border-radius: 7px; }
  .kpi-app #view-calendar .cal-wrap { max-width: 920px; margin: 18px auto 0; border-radius: 12px; }
  .kpi-app .cal-head { font-size: 11px; padding: 10px 0; grid-template-columns: 64px minmax(0,1fr) 90px; }
  .kpi-app .cal-head span { padding: 0 10px; }
  .kpi-app .cal-row { grid-template-columns: 64px minmax(0,1fr) 90px; }
  .kpi-app .cal-day { padding: 10px 6px; font-size: 14px; gap: 2px; }
  .kpi-app .cal-day-num { font-size: 15px; }
  .kpi-app .cal-day-week { font-size: 9px; }
  .kpi-app .cal-text { padding: 8px 12px; }
  .kpi-app .cal-line { font-size: 13px; padding: 5px 11px; border-radius: 6px; margin-bottom: 4px; }
  .kpi-app .cal-owner { padding: 8px 8px; display: flex; flex-direction: column; gap: 3px; align-items: center; justify-content: center; }
  .kpi-app .cal-owner-tag { font-size: 11px; padding: 3px 8px; border-radius: 99px; }
}

/* === Large desktop (≥1400px) — wider container, more breathing room === */
@media (min-width: 1400px) {
  .kpi-app .app-wrap { max-width: 1440px; padding: 36px 40px 56px; }
  .kpi-app .hero-title { font-size: 2.4rem !important; }
  .kpi-app .hero-sub { font-size: 12px !important; }
  .kpi-app .ctrl-bar { margin-top: 14px !important; }
  .kpi-app .ctrl-select { height: 42px; font-size: 13px; }
  .kpi-app .ctrl-select-period .ctrl-period-label { font-size: 16px; }
  .kpi-app .nav-btn { padding: 13px 18px; font-size: 13px; }
  .kpi-app .kpi-notice-banner { height: 44px; }
  .kpi-app .kpi-notice-marquee { font-size: 14px; }
  .kpi-app .dsk-company { margin-top: 24px; }
  .kpi-app .dsk-cty-top { grid-template-columns: 320px 1fr; gap: 14px; }
  .kpi-app .dsk-cty-tier { gap: 14px; }
  .kpi-app .dsk-cty-main-head { padding: 11px 22px; }
  .kpi-app .dsk-cty-main-label { font-size: 12px; }
  .kpi-app .dsk-cty-main-body { padding: 22px 26px; gap: 10px; }
  .kpi-app .dsk-cty-pct { font-size: 3.2rem; }
  .kpi-app .dsk-cty-prog { height: 12px; }
  .kpi-app .dsk-cty-afyp { font-size: 1.7rem; }
  .kpi-app .dsk-cty-kh { font-size: .85rem; }
  .kpi-app .dsk-cty-kpi-head { padding: 10px 12px; }
  .kpi-app .dsk-cty-kpi-label { font-size: 11px; }
  .kpi-app .dsk-cty-kpi-body { padding: 18px 10px; }
  .kpi-app .dsk-cty-kpi-val { font-size: 1.55rem; }
  /* Desktop split: 2 cột (3/4 + 1/4) — nới gap cho màn lớn, min-height (cho grow) */
  .kpi-app .desktop-split { gap: 24px; height: calc(100vh - 250px); min-height: 540px; }
  .kpi-app .split-center { gap: 14px; }
  .kpi-app .split-right { gap: 12px; }
  .kpi-app .nav-grid.dsk-nav { gap: 14px; }
  .kpi-app .afyp-chart-wrap { padding: 24px 26px 26px; }
  .kpi-app .afyp-chart-title { font-size: 1.05rem; margin-bottom: 18px; }
  .kpi-app .sum-val { font-size: 1.1rem; }
  /* Chart min-height đã bị bỏ ở base desktop — để flex co giãn tự do */
  /* Compact rg-card typography (override ≥900px base, vẫn compact để fit card height) */
  .kpi-app .rg-head { padding: 7px 11px; }
  .kpi-app .rg-head-name { font-size: 11px; }
  .kpi-app .rg-head-pct { font-size: 15px; }
  .kpi-app .rg-afyp-row { padding: 4px 11px 5px; }
  .kpi-app .rg-afyp { font-size: .95rem; }
  .kpi-app .rg-kh { font-size: 9px; }
  .kpi-app .rg-prog { margin: 0 11px 5px; }
  /* Summary: 1 row 4-col trên desktop lớn */
  .kpi-app .rg-summary { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
  .kpi-app .rg-sum-cell { padding: 4px 3px; min-height: 30px; }
  .kpi-app .rg-sum-label { font-size: 8px; }
  .kpi-app .rg-sum-val { font-size: 12px; }
  .kpi-app .rg-summary.rg-summary-banca { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  .kpi-app .rg-divider { display: none; }
  .kpi-app .rg-ad-wrap { padding: 2px 0 4px; flex: 1 1 auto; min-height: 0; overflow-y: auto; }
  .kpi-app .rg-ad-table { width: calc(100% - 22px); margin: 0 11px; font-size: 10px; }
  .kpi-app .rg-ad-table thead th { font-size: 9px; padding: 4px 4px; }
  .kpi-app .rg-ad-table thead th:first-child { padding-left: 9px; }
  .kpi-app .rg-ad-table tbody td { padding: 4px 4px; font-size: 10px; line-height: 1.15; }
  .kpi-app .rg-ad-table tbody td:first-child { padding-left: 9px; }
  .kpi-app .rg-ad-avatar { width: 40px; height: 40px; }
  .kpi-app .rg-ad-name { font-size: 10px; }
  .kpi-app .rg-ad-sub { font-size: 8px; }
  .kpi-app .rg-ad-afyp { font-size: 10px; }
  .kpi-app .rg-ad-val { font-size: 10px; }
  .kpi-app .sub-title { font-size: 28px; }
  .kpi-app .top3-grid { max-width: 980px; gap: 22px; }
  .kpi-app .top3-card { padding: 22px 18px 18px; }
  .kpi-app .top3-name { font-size: 15px; }
  .kpi-app .top3-val { font-size: 16px; }
  .kpi-app .top3-first .top3-name { font-size: 16px; }
  .kpi-app .top3-first .top3-val { font-size: 18px; }
  .kpi-app #view-calendar .cal-wrap { max-width: 1040px; }
  .kpi-app #view-calendar .cal-filter { max-width: 820px; }
  .kpi-app .cal-head { font-size: 12px; padding: 12px 0; grid-template-columns: 72px minmax(0,1fr) 100px; }
  .kpi-app .cal-row { grid-template-columns: 72px minmax(0,1fr) 100px; }
  .kpi-app .cal-day-num { font-size: 17px; }
  .kpi-app .cal-day-week { font-size: 10px; }
  .kpi-app .cal-line { font-size: 14px; padding: 6px 12px; }
  .kpi-app .cal-owner-tag { font-size: 12px; padding: 4px 10px; }
}

/* === XL desktop (≥1700px) — cap container to avoid over-stretching === */
@media (min-width: 1700px) {
  .kpi-app .app-wrap { max-width: 1560px; padding: 44px 48px 64px; }
  .kpi-app .hero-title { font-size: 2.6rem !important; }
  .kpi-app .desktop-split { gap: 28px; height: calc(100vh - 240px); min-height: 680px; }
  .kpi-app .split-center { gap: 16px; }
  .kpi-app .split-right { gap: 14px; }
  .kpi-app .nav-grid.dsk-nav { gap: 16px; }
  .kpi-app .dsk-cty-top { grid-template-columns: 360px 1fr; }
  .kpi-app .dsk-cty-tier { gap: 16px; }
  .kpi-app .dsk-cty-pct { font-size: 3.4rem; }
  .kpi-app .dsk-cty-kpi-val { font-size: 1.7rem; }
  .kpi-app .afyp-chart { min-height: 360px; }
  /* rg-card typography giữ nguyên compact từ ≥1400px (đã phù hợp) — không override nữa */
  .kpi-app .sub-title { font-size: 30px; }
  .kpi-app #view-calendar .cal-wrap { max-width: 1160px; }
}
/* Responsive mobile */
@media (max-width: 640px) {
  .kpi-app .ctrl-bar { gap: 6px; margin-top: 0; }
  .kpi-app .ctrl-bar:not(.has-notice) { height: 0; min-height: 0; overflow: visible; }
  .kpi-app .ctrl-bar:not(.has-notice) .ctrl-sync-placeholder { display: none; }
  .kpi-app .ctrl-select { height: 34px; }
  .kpi-app .ctrl-hint { font-size: 9px; }
  .kpi-app .sync-status { width: 34px; height: 34px; }
  .kpi-app .cty-body { grid-template-columns: 1fr; gap: 10px; }
  .kpi-app .phong-body { grid-template-columns: 1fr; gap: 10px; }
  .kpi-app .phong-main-prog { height: 5px; }
  .kpi-app .phong-sub-grid { grid-template-columns: repeat(4,1fr); gap: 4px; }
  .kpi-app .phong-sub-label { font-size: 5.5px; }
  .kpi-app .phong-sub-val { font-size: 12px; }
  .kpi-app .phong-sub-head { padding: 4px 2px; }
  .kpi-app .phong-sub-body { padding: 6px 2px; }
  .kpi-app .phong-main-name { font-size: 10px; }
  .kpi-app .phong-main-pct { font-size: 15px; }
  .kpi-app .phong-main-afyp { font-size: 1.3rem; }
  .kpi-app .nav-grid { gap: 10px; margin-top: 18px; }
  .kpi-app .nav-btn { padding: 9px 8px; border-radius: 6px; font-size: 9.5px; min-height: 42px; }
  .kpi-app .ad-top { grid-template-columns: 80px minmax(0, 1fr); gap: 6px; }
  .kpi-app .ad-name { font-size: 11px; }
  .kpi-app .ad-pct { font-size: 11px; }
  .kpi-app .ad-stat-label { font-size: 5.5px; }
  .kpi-app .ad-stat-val { font-size: 9px; }
  .kpi-app .ad-progress { margin-top: 3px; height: 3px; }
  .kpi-app .cal-filter { grid-template-columns: repeat(6, 1fr); gap: 2px; }
  .kpi-app .cal-fbtn { padding: 3px 1px; border-radius: 5px; min-height: 20px; font-size: 7px; }
  .kpi-app .cal-scope-filter { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 3px; margin-top: 6px; }
  .kpi-app .cal-scope-btn { min-height: 32px; padding: 4px 2px; font-size: 7px; border-radius: 5px; }
  .kpi-app .cal-row { grid-template-columns: 38px minmax(0,1fr) 52px; }
  .kpi-app .cal-head { grid-template-columns: 38px minmax(0,1fr) 52px; padding: 5px 0; font-size: 8px; }
  .kpi-app .cal-day { padding: 4px 3px; font-size: 10px; }
  .kpi-app .cal-day-num { font-size: 10px; }
  .kpi-app .cal-day-week { font-size: 6.5px; }
  .kpi-app .cal-text { padding: 4px 5px; font-size: 9px; }
  .kpi-app .cal-owner { padding: 3px 2px; font-size: 7px; }
  .kpi-app .cal-owner-tag { font-size: 6.5px; padding: 1px 3px; }
  .kpi-app .month-grid { grid-template-columns: repeat(9, 1fr); gap: 3px; margin-top: 10px; }
  .kpi-app .month-cell { padding: 5px 1px; border-radius: 6px; min-height: 28px; }
  .kpi-app .month-cell .mc-label { font-size: 8px; }
}

/* ============= BANCA YELLOW SEPARATOR ============= */
.kpi-app .banca-separator {
  grid-column: 1 / -1;
  height: 3px;
  background: linear-gradient(90deg, transparent 0%, #f5c842 8%, #ffd700 50%, #f5c842 92%, transparent 100%);
  box-shadow: 0 0 8px rgba(245, 200, 66, 0.65), 0 0 16px rgba(255, 215, 0, 0.35);
  border-radius: 2px;
  margin: 8px 0 4px;
  position: relative;
}
.kpi-app .banca-separator::before,
.kpi-app .banca-separator::after {
  content: '';
  position: absolute;
  top: 50%; transform: translateY(-50%);
  width: 8px; height: 8px;
  background: #ffd700;
  border-radius: 50%;
  box-shadow: 0 0 8px rgba(255, 215, 0, 0.8), 0 0 14px rgba(255, 215, 0, 0.4);
}
.kpi-app .banca-separator::before { left: 6px; }
.kpi-app .banca-separator::after { right: 6px; }

.kpi-app .rg-card.is-banca.is-clickable { cursor: pointer; transition: transform .15s, box-shadow .15s; }
.kpi-app .rg-card.is-banca.is-clickable:hover {
  transform: translateY(-2px);
  box-shadow: 0 0 0 2px #ffd700aa, 0 14px 30px rgba(10,30,60,.24), 0 0 28px #ffd70066;
}
.kpi-app .rg-card.is-banca .rg-head-hint {
  margin-left: auto;
  font-size: 9px; font-weight: 700; opacity: 0.85;
  padding: 2px 8px;
  background: rgba(255,255,255,0.18);
  border: 1px solid rgba(255,255,255,0.28);
  border-radius: 10px;
  white-space: nowrap;
}

/* ============= BANCA POPUP (no summary, only detail table) ============= */
.kpi-app .adp-modal.is-banca-modal {
  /* Same look as AD modal but slimmer (no top section) */
}
.kpi-app .adp-modal.is-banca-modal .adp-body {
  grid-template-rows: 1fr;
}
.kpi-app .adp-modal.is-banca-modal .adp-header {
  background: linear-gradient(135deg, #c89828 0%, #a87818 100%);
  border-bottom: 2px solid #806010;
}

/* ============= DESKTOP COMPANY + NAV — CÙNG KHUNG, CÙNG NHỊP ============= */
@media (min-width: 900px) {
  .kpi-app .split-center { width: 100%; }
  .kpi-app .nav-grid.dsk-nav,
  .kpi-app .dsk-company { width: 100%; box-sizing: border-box; }
  .kpi-app .nav-grid.dsk-nav {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    gap: 7px;
    margin: 0 0 10px;
    padding: 7px;
    border: 1px solid rgba(102, 160, 205, .24);
    border-radius: 14px;
    background: linear-gradient(145deg, rgba(13, 34, 60, .72), rgba(7, 20, 38, .58));
    box-shadow: inset 0 1px 0 rgba(255,255,255,.04), 0 8px 20px rgba(0,0,0,.16);
  }
  .kpi-app .nav-grid.dsk-nav .nav-btn {
    min-height: 50px;
    padding: 7px 8px;
    border-radius: 10px;
    flex-direction: column;
    gap: 3px;
    font-size: 10px;
    line-height: 1.12;
    white-space: normal;
    box-shadow: 0 3px 8px rgba(0,0,0,.22), inset 0 1px 0 rgba(255,255,255,.11);
  }
  .kpi-app .nav-grid.dsk-nav .nav-btn .nav-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }
  .kpi-app .nav-grid.dsk-nav .nav-btn .nav-icon svg { width: 16px; height: 16px; }
  .kpi-app .nav-grid.dsk-nav .nav-btn.nav-target-reg {
    background: linear-gradient(135deg, #bf9130, #8f661b) !important;
    border-color: rgba(255,215,107,.34);
  }
  .kpi-app .dsk-company { margin-top: 0; }
  .kpi-app .dsk-cty-top { gap: 10px; }
  .kpi-app .dsk-cty-left,
  .kpi-app .dsk-cty-kpi { border-radius: 14px; }
  .kpi-app .dsk-cty-main-head { border-radius: 14px 14px 0 0; }
  .kpi-app .dsk-cty-main-body { border-radius: 0 0 14px 14px; }
}

/* ============= DESKTOP KPI V2 — CÂN ĐỐI, KHÔNG CẮT NỘI DUNG ============= */
@media (min-width: 900px) {
  .kpi-app .app-wrap { max-width: 1440px; }
  .kpi-app .desktop-split {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr);
    height: auto !important;
    min-height: 0 !important;
    margin-top: 16px;
    gap: 0;
  }
  .kpi-app .split-center { height: auto; gap: 16px; }
  .kpi-app .nav-grid.dsk-nav {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 2px;
  }
  .kpi-app .nav-grid.dsk-nav .nav-btn {
    min-height: 58px;
    border-radius: 12px;
    padding: 12px 14px;
    font-size: 11px;
    white-space: normal;
  }
  .kpi-app .dsk-company { margin-top: 2px; }
  .kpi-app .dsk-cty-top { grid-template-columns: minmax(240px, .9fr) minmax(0, 2.1fr); }
  .kpi-app .split-center .afyp-chart-wrap { flex: none; min-height: 350px; }
  .kpi-app .region-divider.is-collapse-btn {
    display: flex !important;
    grid-column: 1 / -1 !important;
    width: 100%;
    margin: 24px 0 12px !important;
  }
  .kpi-app .khuvuc-region {
    grid-column: 1 / -1 !important;
    width: 100%;
    height: auto;
  }
  .kpi-app .khuvuc-region:not(.collapsed) { margin-top: 4px !important; }
  .kpi-app .split-right {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: none;
    gap: 16px;
    height: auto;
    padding-left: 0;
    border-left: 0;
  }
  .kpi-app .dept-section { height: 360px; min-height: 360px; }
  .kpi-app .dept-section > .rg-card,
  .kpi-app .dept-section > .banca-separator + .rg-card { height: 100%; }
  .kpi-app .rg-card { border-radius: 14px; }
  .kpi-app .rg-head { padding: 10px 14px; }
  .kpi-app .rg-head-name { font-size: 12px; }
  .kpi-app .rg-head-pct { font-size: 17px; }
  .kpi-app .rg-afyp-row { padding: 8px 14px; }
  .kpi-app .rg-summary { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
  .kpi-app .rg-summary.rg-summary-banca { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  .kpi-app .rg-sum-cell { padding: 7px 4px; min-height: 38px; }
  .kpi-app .rg-sum-label { font-size: 8px; }
  .kpi-app .rg-sum-val { font-size: 13px; }
  .kpi-app .rg-ad-wrap { padding: 6px 0 8px; }
  .kpi-app .rg-ad-table { width: calc(100% - 24px); margin: 0 12px; font-size: 10px; }
  .kpi-app .rg-ad-table thead th,
  .kpi-app .rg-ad-table tbody td { padding: 5px 4px; font-size: 10px; }
}
@media (min-width: 1400px) {
  .kpi-app .nav-grid.dsk-nav { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .kpi-app .desktop-split { margin-top: 18px; }
  .kpi-app .split-right { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpi-app .dept-section { height: 380px; min-height: 380px; }
}

/* ============= VINH DANH LƯỚI ĐỀU — BẠCH KIM 1 HÀNG, VÀNG 4 HÀNG ============= */
.kpi-app .banca-imgs-wall {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 24px;
  width: min(100% - 32px, 440px);
  min-height: auto !important;
  margin: 8px auto 0;
  padding: 8px 0 18px;
}
.kpi-app .honour-tier { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.kpi-app .honour-tier-title {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 28px; padding: 0 14px; border-radius: 999px;
  font-size: 10px; font-weight: 900; letter-spacing: .14em; text-transform: uppercase;
}
.kpi-app .honour-tier.platinum .honour-tier-title {
  color: #eaf8ff; border: 1px solid rgba(213,239,255,.78);
  background: linear-gradient(135deg, rgba(225,245,255,.22), rgba(130,190,225,.12));
  box-shadow: 0 0 18px rgba(177,224,255,.24);
}
.kpi-app .honour-tier.gold .honour-tier-title {
  color: #ffd76b; border: 1px solid rgba(255,215,107,.68);
  background: linear-gradient(135deg, rgba(255,215,107,.18), rgba(184,152,56,.10));
  box-shadow: 0 0 18px rgba(255,215,107,.18);
}
.kpi-app .honour-image-grid {
  /* Lưới 5 cột luôn cân giữa: kích thước và khoảng trống hai bên đồng đều. */
  --honour-cell-size: 62px;
  display: grid; grid-template-columns: repeat(5, var(--honour-cell-size)); gap: 12px;
  place-content: center; justify-items: center; align-items: center;
  width: max-content; max-width: 100%; margin: 0 auto;
}
.kpi-app .banca-imgs-wall .banca-img-cell {
  position: relative !important; left: auto !important; top: auto !important;
  width: var(--honour-cell-size) !important; height: var(--honour-cell-size) !important;
  transform: none !important; flex: 0 0 var(--honour-cell-size);
  border-width: 2px; cursor: default;
}
.kpi-app .banca-imgs-wall .banca-img-cell:hover { transform: translateY(-3px) !important; }
.kpi-app .honour-tier.platinum .banca-img-cell {
  border-color: #d9f1ff; background: radial-gradient(circle at 30% 30%, #fff, #d7f0ff 58%, #719bb8 100%);
  box-shadow: 0 0 0 2px rgba(210,239,255,.20), 0 4px 16px rgba(136,204,242,.38), 0 0 26px rgba(194,232,255,.20);
  overflow: visible;
}
.kpi-app .honour-tier.platinum .banca-img-cell img { border-radius: inherit; }
.kpi-app .honour-tier.platinum .banca-img-cell::after {
  content: '♛'; position: absolute; left: 50%; top: -11px; z-index: 4;
  transform: translateX(-50%) scaleX(1.22); color: #eaf8ff; font-size: 22px; line-height: 1;
  text-shadow: 0 1px 0 #5e8098, 0 0 9px rgba(218,242,255,.9); pointer-events: none;
}
/* Hạng Vàng luôn bằng 80% kích thước Hạng Bạch Kim. */
.kpi-app .honour-tier.platinum .honour-image-grid {
  display: flex;
  justify-content: center;
  width: 100%;
}
.kpi-app .honour-tier.gold .honour-image-grid {
  --honour-cell-size: 50px; /* 50 / 62 ≈ 80% */
  gap: 12px;
}
.kpi-app .honour-tier.gold .honour-image-grid.honour-gold-pyramid {
  grid-template-columns: repeat(5, var(--honour-cell-size));
  column-gap: 12px;
  row-gap: 12px;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(n + 6):nth-child(-n + 9) {
  transform: translateX(calc((var(--honour-cell-size) + 12px) / 2)) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(n + 10):nth-child(-n + 12) {
  transform: translateX(calc(var(--honour-cell-size) + 12px)) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(n + 6):nth-child(-n + 9):hover {
  transform: translateX(calc((var(--honour-cell-size) + 12px) / 2)) translateY(-3px) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(n + 10):nth-child(-n + 12):hover {
  transform: translateX(calc(var(--honour-cell-size) + 12px)) translateY(-3px) !important;
}
/* Khi chÆ°a Ä‘á»§ 12 áº£nh, hÃ ng cÃ²n láº¡i váº«n tá»± cáº­n giá»¯a. */
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(6):nth-last-child(1) {
  transform: translateX(calc((var(--honour-cell-size) + 12px) * 2)) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(6):nth-last-child(2),
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(7):nth-last-child(1) {
  transform: translateX(calc((var(--honour-cell-size) + 12px) * 1.5)) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(6):nth-last-child(3),
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(7):nth-last-child(2),
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(8):nth-last-child(1) {
  transform: translateX(var(--honour-cell-size)) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(10):nth-last-child(1) {
  transform: translateX(calc((var(--honour-cell-size) + 12px) * 2)) !important;
}
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(10):nth-last-child(2),
.kpi-app .honour-tier.gold .honour-gold-pyramid .banca-img-cell:nth-child(11):nth-last-child(1) {
  transform: translateX(calc((var(--honour-cell-size) + 12px) * 1.5)) !important;
}
.kpi-app .honour-tier.gold .banca-img-cell { border-color: #ffd76b; }
@media (max-width: 640px) {
  .kpi-app .banca-imgs-wall { width: min(100% - 20px, 390px); gap: 18px; }
  .kpi-app .honour-image-grid { --honour-cell-size: 55px; gap: 9px; }
  .kpi-app .honour-tier.gold .honour-image-grid {
    --honour-cell-size: 44px; /* 44 / 55 = 80% */
    gap: 10px;
  }
  .kpi-app .honour-tier-title { font-size: 8px; letter-spacing: .10em; }
}

/* ============= VINH DANH RỖNG — THU GỌN, KHÔNG CHỒNG NHÃN ============= */
.kpi-app .banca-imgs-wall::before,
.kpi-app .banca-imgs-wall::after { content: none !important; display: none !important; }
.kpi-app .banca-imgs-section.is-empty {
  min-height: 0 !important;
  padding-bottom: 14px;
}
.kpi-app .banca-imgs-section.is-empty .banca-imgs-wall,
.kpi-app .banca-imgs-section.is-empty .banca-imgs-bottom-empty { display: none; }
.kpi-app .banca-imgs-section.is-empty .banca-imgs-header { padding: 18px 20px 4px; }

/* ============= DESKTOP VINH DANH — KHỐI TRUNG TÂM ============= */
@media (min-width: 900px) {
  .kpi-app .desktop-honour-layout {
    grid-column: 1 / -1;
    width: 100%;
    display: block !important;
    margin: 34px 0 12px;
  }
  .kpi-app .desktop-honour-layout > div:first-child {
    width: min(100%, 1120px);
    margin: 0 auto;
    gap: 20px !important;
  }
  .kpi-app .desktop-honour-layout .banca-imgs-section {
    min-height: 590px;
    border: 1px solid rgba(255, 215, 107, .35);
    border-radius: 22px;
    background:
      radial-gradient(ellipse at 50% 0%, rgba(213,239,255,.12), transparent 36%),
      radial-gradient(ellipse at 20% 85%, rgba(255,215,107,.08), transparent 34%),
      linear-gradient(160deg, #10182b 0%, #070c16 68%, #03060c 100%);
    box-shadow: 0 24px 64px rgba(0,0,0,.44), inset 0 1px 0 rgba(255,255,255,.11);
  }
  .kpi-app .desktop-honour-layout .banca-imgs-header {
    justify-content: center;
    padding: 24px 24px 10px;
  }
  .kpi-app .desktop-honour-layout .banca-imgs-title {
    font-size: 16px;
    letter-spacing: .22em;
  }
  .kpi-app .desktop-honour-layout .banca-imgs-wall {
    min-height: 400px;
    flex-basis: 68%;
    width: min(100% - 48px, 860px);
    margin: 0 auto;
  }
  .kpi-app .desktop-honour-layout .banca-imgs-bottom-empty {
    flex-basis: 32%;
  }
  .kpi-app .desktop-honour-layout .target-reg-section {
    width: min(100%, 520px);
    align-self: center;
    margin: 0 auto 8px;
    padding-top: 0;
    border-top: 0;
  }
  .kpi-app .desktop-honour-layout .target-reg-btn {
    min-height: 54px;
    border: 1px solid rgba(255,215,107,.55);
    border-radius: 14px;
    background: linear-gradient(135deg, #f0c75e 0%, #bd8520 48%, #85530f 100%);
    box-shadow: 0 12px 28px rgba(184,132,32,.30), inset 0 1px 0 rgba(255,255,255,.38);
  }
  .kpi-app .desktop-honour-layout .target-reg-btn:hover {
    transform: translateY(-2px);
    box-shadow: 0 16px 34px rgba(184,132,32,.42), inset 0 1px 0 rgba(255,255,255,.42);
  }
}

/* ============= VINH DANH GỌN THEO NỘI DUNG ============= */
/* Không giữ khoảng trống cố định: viền dưới tự lên theo số ảnh đang có. */
.kpi-app .banca-imgs-section,
.kpi-app .desktop-honour-layout .banca-imgs-section {
  min-height: 0 !important;
  height: auto !important;
}
.kpi-app .banca-imgs-bottom-empty { display: none !important; }
.kpi-app .banca-imgs-wall,
.kpi-app .desktop-honour-layout .banca-imgs-wall {
  flex: 0 0 auto !important;
  min-height: 0 !important;
  padding: 4px 0 22px;
}
.kpi-app .honour-tier { gap: 8px; }
.kpi-app .honour-tier-title {
  width: min(100%, 520px);
  min-height: 18px;
  padding: 0;
  border: 0 !important;
  border-radius: 0;
  background: transparent !important;
  box-shadow: none !important;
  display: grid;
  grid-template-columns: minmax(18px, 1fr) auto minmax(18px, 1fr);
  align-items: center;
  gap: 10px;
  font-size: 9px;
  line-height: 1;
  letter-spacing: .12em;
}
.kpi-app .honour-tier-title::before,
.kpi-app .honour-tier-title::after {
  content: '';
  display: block;
  height: 1px;
}
.kpi-app .honour-tier.platinum .honour-tier-title::before {
  background: linear-gradient(90deg, transparent, rgba(218,242,255,.46));
}
.kpi-app .honour-tier.platinum .honour-tier-title::after {
  background: linear-gradient(90deg, rgba(218,242,255,.46), transparent);
}
.kpi-app .honour-tier.gold .honour-tier-title::before {
  background: linear-gradient(90deg, transparent, rgba(255,215,107,.46));
}
.kpi-app .honour-tier.gold .honour-tier-title::after {
  background: linear-gradient(90deg, rgba(255,215,107,.46), transparent);
}
@media (max-width: 640px) {
  .kpi-app .honour-tier-title { width: min(100%, 300px); font-size: 7.5px; gap: 8px; }
  .kpi-app .banca-imgs-wall { padding-bottom: 16px; }
}

/* ============= VINH DANH — PHÂN CÁCH + HỒ SƠ NGÔI SAO ============= */
.kpi-app .honour-divider {
  position: relative; width: min(calc(100% - 44px), 760px); height: 1px;
  margin: 22px auto; background: linear-gradient(90deg, transparent, rgba(255,215,107,.36) 22%, rgba(255,231,153,.68) 50%, rgba(255,215,107,.36) 78%, transparent);
  box-shadow: 0 1px 10px rgba(255,215,107,.16);
}
.kpi-app .honour-divider::after {
  content: ''; position: absolute; left: 50%; top: 50%; width: 54px; height: 12px;
  transform: translate(-50%, -50%); border-radius: 999px;
  background: radial-gradient(ellipse, rgba(255,239,177,.92) 0%, rgba(255,215,107,.38) 32%, transparent 72%);
  filter: blur(1px); pointer-events: none;
}
.kpi-app .honour-profile-modal {
  position: fixed; inset: 0; z-index: 320;
  display: flex; align-items: center; justify-content: center; padding: 16px;
  background: rgba(3,8,16,.76); backdrop-filter: blur(5px);
}
.kpi-app .honour-profile-card {
  position: relative; display: grid; grid-template-columns: 144px minmax(0, 1fr); align-items: center; gap: 20px;
  width: min(100%, 540px); min-height: 178px; padding: 18px 44px 18px 18px;
  border: 1px solid rgba(255,215,107,.34); border-radius: 16px;
  background: linear-gradient(135deg, #1b2a43 0%, #10192b 52%, #080e1a 100%);
  box-shadow: 0 24px 70px rgba(0,0,0,.56), inset 0 1px 0 rgba(255,255,255,.07);
}
.kpi-app .honour-profile-card::before {
  /* Vạch ngăn rõ ràng giữa ảnh bên trái và thông tin bên phải. */
  content: ''; position: absolute; left: 172px; top: 22px; bottom: 22px; width: 1px;
  background: linear-gradient(transparent, rgba(255,215,107,.62), transparent);
}
.kpi-app .honour-profile-card > img {
  width: 144px; height: 144px; object-fit: cover; border-radius: 50%;
  border: 3px solid #ffd76b; box-shadow: 0 0 0 3px rgba(255,215,107,.15), 0 10px 26px rgba(0,0,0,.34);
}
.kpi-app .honour-profile-close {
  position: absolute; top: 8px; right: 10px; width: 28px; height: 28px;
  color: #dce8f4; font-size: 20px; line-height: 1; border-radius: 50%;
  background: rgba(255,255,255,.08);
}
.kpi-app .honour-profile-info { align-self: center; min-width: 0; }
.kpi-app .honour-profile-kicker { color: #ffd76b; font-size: 9px; font-weight: 900; letter-spacing: .14em; }
.kpi-app .honour-profile-info h3 { margin: 5px 0 4px; color: #fff; font-size: 20px; line-height: 1.18; }
.kpi-app .honour-profile-title { margin: 0; color: #a9d9ff; font-weight: 700; font-size: 13px; }
.kpi-app .honour-profile-note { margin: 9px 0 0; color: #b9c7d8; font-size: 12px; line-height: 1.55; white-space: pre-wrap; }
.kpi-app .banca-profile-editor {
  margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,215,107,.20);
}
.kpi-app .banca-profile-editor-head { display: flex; align-items: center; justify-content: space-between; color: #ffd76b; font-size: 12px; font-weight: 800; }
.kpi-app .banca-profile-editor-head button { font-size: 20px; color: #dce8f4; }
.kpi-app .banca-profile-editor-grid { display: grid; grid-template-columns: 96px minmax(0,1fr); gap: 14px; margin-top: 12px; }
.kpi-app .banca-profile-preview { width: 96px; height: 96px; border: 2px solid rgba(255,215,107,.5); border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; color: #8ab8e0; font-size: 10px; text-align: center; }
.kpi-app .banca-profile-preview img { width: 100%; height: 100%; object-fit: cover; }
.kpi-app .banca-profile-fields { display: flex; flex-direction: column; gap: 7px; }
.kpi-app .banca-profile-fields input, .kpi-app .banca-profile-fields textarea { width: 100%; border: 1px solid rgba(255,255,255,.14); border-radius: 7px; background: rgba(255,255,255,.06); color: #fff; padding: 8px 9px; font: inherit; font-size: 12px; resize: vertical; }
.kpi-app .banca-profile-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.kpi-app .banca-profile-action { min-height: 30px; padding: 0 9px; border-radius: 7px; background: rgba(255,255,255,.10); color: #e5eef8; font-size: 10px; font-weight: 800; }
.kpi-app .banca-profile-action.save { background: #5cae7e; color: #062a14; }
.kpi-app .banca-profile-action.danger { background: rgba(239,68,68,.17); color: #ff9f9f; }
@media (max-width: 560px) {
  /* Giữ dạng danh thiếp ngang cả trên điện thoại: ảnh trái, thông tin phải. */
  .kpi-app .honour-profile-card { grid-template-columns: 96px minmax(0,1fr); gap: 14px; min-height: 132px; padding: 16px 36px 16px 16px; text-align: left; }
  .kpi-app .honour-profile-card::before { left: 124px; top: 16px; bottom: 16px; }
  .kpi-app .honour-profile-card > img { margin: 0; width: 96px; height: 96px; }
  .kpi-app .honour-profile-kicker { font-size: 8px; letter-spacing: .10em; }
  .kpi-app .honour-profile-info h3 { margin-top: 4px; font-size: 16px; }
  .kpi-app .honour-profile-title { font-size: 11px; }
  .kpi-app .honour-profile-note { margin-top: 6px; font-size: 10px; line-height: 1.45; }
  .kpi-app .banca-profile-editor-grid { grid-template-columns: 72px minmax(0,1fr); }
  .kpi-app .banca-profile-preview { width: 72px; height: 72px; }
}

/* ============= SCROLLING NOTIFICATION BANNER ============= */
/* Banner full viewport width — vượt ra khỏi .app-wrap (max-width 860/1100px) */
.kpi-app .kpi-notice-banner {
  position: relative;
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  margin-top: 0;
  margin-bottom: 8px;
  border-radius: 0;
  overflow: hidden;
  background: linear-gradient(90deg, #fff3c0 0%, #ffd966 25%, #ffc34d 50%, #ffd966 75%, #fff3c0 100%);
  background-size: 200% 100%;
  animation: kpiNoticeShine 6s linear infinite;
  border-top: 1.5px solid #d4a017;
  border-bottom: 1.5px solid #d4a017;
  box-shadow: 0 2px 10px rgba(212, 160, 23, 0.35), inset 0 1px 0 rgba(255,255,255,0.5);
  height: 36px;
  display: flex;
  align-items: center;
}
@keyframes kpiNoticeShine {
  0%   { background-position: 0% 0%; }
  100% { background-position: 200% 0%; }
}
.kpi-app .kpi-notice-banner::before {
  content: '📢';
  position: absolute;
  left: 12px; top: 50%; transform: translateY(-50%);
  font-size: 16px;
  filter: drop-shadow(0 1px 2px rgba(0,0,0,0.2));
  z-index: 2;
}
.kpi-app .kpi-notice-marquee {
  display: inline-block;
  white-space: nowrap;
  padding-left: 36px;
  font-weight: 800;
  font-size: 14px;
  color: #0b5d1f;
  text-shadow: 0 1px 0 rgba(255,255,255,0.4);
  /* Animation: chạy ngay khi load. Bắt đầu ở translateX(0%) (tức ngay cạnh 📢),
     trượt sang trái -100% (hết chữ), rồi lặp lại.
     Duration 18s cho ~1 vòng. */
  animation: kpiNoticeScroll 18s linear infinite;
  letter-spacing: 0.02em;
  will-change: transform;
}
@keyframes kpiNoticeScroll {
  0%   { transform: translateX(0%); }
  100% { transform: translateX(-100%); }
}
.kpi-app .kpi-notice-banner:hover .kpi-notice-marquee {
  animation-play-state: paused;
}
@media (max-width: 720px) {
  .kpi-app .kpi-notice-banner { height: 30px; }
  .kpi-app .kpi-notice-marquee { font-size: 12px; padding-left: 30px; }
}

/* ===== Popup Loading =====
   Popup nhỏ ở giữa màn hình khi vừa mở trang KPI.
   Tự động biến mất (fade + scale out) khi app đã load xong dữ liệu. */
.kpi-splash {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(4, 18, 32, .62);
  backdrop-filter: blur(8px) saturate(110%);
  -webkit-backdrop-filter: blur(8px) saturate(110%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  opacity: 1;
  transition: opacity .4s cubic-bezier(.22,1,.36,1);
}
.kpi-splash.exiting {
  opacity: 0;
  pointer-events: none;
}
.kpi-splash.exiting .kpi-splash-card {
  transform: translateY(8px) scale(.96);
  opacity: 0;
}
.kpi-splash-card {
  position: relative;
  width: min(340px, 88vw);
  padding: 28px 24px 22px;
  border-radius: 20px;
  background: linear-gradient(160deg, rgba(20, 40, 64, .96) 0%, rgba(10, 28, 48, .96) 100%);
  border: 1px solid rgba(255, 255, 255, .08);
  box-shadow:
    0 20px 60px rgba(0, 0, 0, .55),
    0 0 0 1px rgba(94, 232, 156, .08),
    inset 0 1px 0 rgba(255, 255, 255, .06);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  opacity: 1;
  transform: translateY(0) scale(1);
  transition: transform .45s cubic-bezier(.22,1,.36,1), opacity .45s cubic-bezier(.22,1,.36,1);
  overflow: hidden;
}
.kpi-splash-card::before {
  content: '';
  position: absolute;
  top: -40%; left: 50%;
  transform: translateX(-50%);
  width: 280px; height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(94, 232, 156, .14) 0%, transparent 60%);
  pointer-events: none;
}
.kpi-splash-logo {
  position: relative;
  z-index: 1;
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffd66a 0%, #f2b24d 55%, #b07820 100%);
  box-shadow: 0 6px 20px rgba(242, 178, 77, .35), inset 0 2px 4px rgba(255, 255, 255, .4);
  animation: splashPulse 1.6s ease-in-out infinite;
}
.kpi-splash-logo svg {
  color: #fff;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .35));
}
@keyframes splashPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.07); }
}
.kpi-splash-text { position: relative; z-index: 1; }
.kpi-splash-title {
  font-size: 15px;
  font-weight: 800;
  line-height: 1.2;
  color: #f0f4f8;
  letter-spacing: .01em;
}
.kpi-splash-sub {
  font-size: 10px;
  font-weight: 700;
  color: #e0c060;
  text-transform: uppercase;
  letter-spacing: .18em;
  margin-top: 4px;
}
.kpi-splash-spinner {
  position: relative;
  z-index: 1;
  width: 28px;
  height: 28px;
  margin-top: 2px;
}
.kpi-splash-spinner::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2.5px solid rgba(94, 232, 156, .18);
  border-top-color: #5ee89c;
  animation: splashSpin .85s linear infinite;
}
@keyframes splashSpin {
  to { transform: rotate(360deg); }
}
.kpi-splash-hint {
  position: relative;
  z-index: 1;
  font-size: 11px;
  color: #8a9ab0;
  font-style: italic;
}

/* ================= KPI EMBED OVERLAY =================
   Overlay full-screen hiển thị iframe /quan-ly?sheet=xxx&from=kpi
   khi user bấm 1 trong 3 nút (Thi đua / Chính sách / CLB).
   - Header cố định trên top có nút Back + title + nút mở tab mới
   - Body chứa iframe full-width, full-height (calc 100vh - header height)
   - Z-index cao hơn splash để đè lên dashboard. */
.kpi-embed-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: #0a1424;
  display: flex;
  flex-direction: column;
  animation: kpiEmbedIn .22s ease-out;
}
@keyframes kpiEmbedIn { from { opacity: 0; } to { opacity: 1; } }
.kpi-embed-body {
  flex: 1;
  min-height: 0;
  position: relative;
  background: #0a1424;
}
.kpi-embed-loader {
  position: absolute;
  inset: 0;
  z-index: 999;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 15px;
  color: #f0f8ff;
  border: 1px solid rgba(97, 228, 170, .18);
  border-radius: 18px;
  background: linear-gradient(145deg, rgba(3, 12, 25, .94), rgba(5, 22, 39, .92));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  font-size: 14px;
  font-weight: 800;
  letter-spacing: .025em;
  text-align: center;
  padding: 20px;
}
.kpi-embed-loader span:last-child {
  text-shadow: 0 2px 12px rgba(0,0,0,.65);
  animation: kpi-embed-loading-text 1.5s ease-in-out infinite;
}
.kpi-embed-loader-progress {
  width: min(280px, 70vw);
  height: 7px;
  overflow: hidden;
  border: 1px solid rgba(103, 217, 255, .28);
  border-radius: 999px;
  background: rgba(103, 217, 255, .1);
  box-shadow: inset 0 0 8px rgba(0, 0, 0, .3), 0 0 14px rgba(89, 213, 255, .12);
}
.kpi-embed-loader-progress-fill {
  width: 0;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #67d9ff, #61e4aa, #ffd76b);
  box-shadow: 0 0 12px rgba(97, 228, 170, .7);
  animation: kpi-embed-progress 1.8s ease-in-out infinite;
}
@keyframes kpi-embed-loading-text { 0%,100% { opacity:.7 } 50% { opacity:1 } }
@keyframes kpi-embed-progress {
  0% { width: 0; opacity: .65; }
  70% { width: 100%; opacity: 1; }
  100% { width: 100%; opacity: .65; }
}
.kpi-embed-iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: #0a1424;
}
/* ============= TIÊU ĐỀ VINH DANH TRÊN VIỀN KHUNG ============= */
.kpi-app .banca-imgs-section,
.kpi-app .desktop-honour-layout .banca-imgs-section {
  position: relative;
  overflow: visible !important;
  margin-top: 34px;
}
.kpi-app .banca-imgs-header,
.kpi-app .desktop-honour-layout .banca-imgs-header {
  position: absolute !important;
  inset: 0 0 auto !important;
  z-index: 8;
  display: flex !important;
  justify-content: center !important;
  align-items: center !important;
  min-height: 0;
  padding: 0 !important;
  pointer-events: none;
  transform: translateY(-50%);
}
.kpi-app .banca-imgs-title {
  display: inline-flex;
  position: relative;
  z-index: 1;
  padding: 0 14px;
  background: #090d17;
  white-space: nowrap;
  pointer-events: auto;
}
.kpi-app .banca-imgs-header > button {
  position: absolute;
  right: 14px;
  pointer-events: auto;
}
.kpi-app .banca-imgs-wall,
.kpi-app .desktop-honour-layout .banca-imgs-wall {
  margin-top: 14px;
}
.kpi-app .banca-imgs-section.is-empty .banca-imgs-header {
  padding: 0 !important;
}
@media (max-width: 640px) {
  .kpi-app .banca-imgs-section,
  .kpi-app .desktop-honour-layout .banca-imgs-section { margin-top: 28px; }
  .kpi-app .banca-imgs-title { padding: 0 9px; font-size: 10px; letter-spacing: .11em; }
  .kpi-app .banca-imgs-header > button { right: 8px; }
}


/* ============= KPI MOBILE + DESKTOP: VINH DANH VÀ BIỂU ĐỒ ============= */
/* Mobile: năm ô luôn chiếm vừa bề ngang, ảnh co giãn cùng kích thước. */
@media (max-width: 640px) {
  .kpi-app .banca-imgs-wall {
    width: calc(100% - 20px) !important;
    max-width: 440px;
    margin-left: auto;
    margin-right: auto;
  }
  .kpi-app .honour-image-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
    width: 100% !important;
    max-width: none !important;
    gap: clamp(5px, 2vw, 8px) !important;
  }
  .kpi-app .banca-imgs-wall .banca-img-cell {
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 1 / 1;
    min-width: 0;
    flex: 0 0 auto !important;
  }
}
/* Desktop: biểu đồ và vinh danh là hai nửa cân bằng, cùng hàng. */
@media (min-width: 900px) {
  .kpi-app .split-center {
    display: grid !important;
    grid-template-columns: minmax(0, 1.06fr) minmax(0, .94fr);
    align-items: start;
    column-gap: 20px;
    row-gap: 16px;
  }
  .kpi-app .split-center > .nav-grid,
  .kpi-app .split-center > .dsk-company {
    grid-column: 1 / -1;
  }
  .kpi-app .split-center > .afyp-chart-wrap {
    grid-column: 1;
    margin: 0 !important;
    min-height: 100%;
  }
  .kpi-app .split-center > .desktop-honour-layout {
    grid-column: 2;
    width: 100% !important;
    display: block !important;
    margin: 0 !important;
  }
  .kpi-app .split-center > .desktop-honour-layout > div:first-child {
    width: 100% !important;
    margin: 0 !important;
    gap: 12px !important;
  }
  .kpi-app .split-center .desktop-honour-layout .banca-imgs-section {
    min-height: 0 !important;
    border-radius: 18px;
  }
  .kpi-app .split-center .desktop-honour-layout .banca-imgs-wall {
    width: min(100% - 26px, 390px);
    min-height: 0 !important;
    padding-bottom: 16px;
  }
  .kpi-app .split-center .desktop-honour-layout .honour-image-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    width: 100%;
    gap: 8px;
  }
  .kpi-app .split-center .desktop-honour-layout .banca-img-cell {
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 1 / 1;
    flex-basis: auto;
  }
  .kpi-app .split-center .desktop-honour-layout .target-reg-section {
    width: 100%;
    margin: 0;
  }
  .kpi-app .afyp-chart-wrap { border-radius: 18px; padding: 16px; }
  .kpi-app .afyp-chart { height: 270px; }
}


/* ============= DANH THIẾP VINH DANH — VẠCH NGĂN KHÔNG ĐÈ CHỮ ============= */
.kpi-app .honour-profile-card::before { display: none; }
.kpi-app .honour-profile-info {
  border-left: 1px solid rgba(255,215,107,.48);
  padding-left: 14px;
}
@media (max-width: 560px) {
  .kpi-app .honour-profile-info { padding-left: 12px; }
}


/* ============= VINH DANH DESKTOP — ẢNH LỚN, CÂN ĐỐI 5 CỘT ============= */
@media (min-width: 900px) {
  .kpi-app .split-center .desktop-honour-layout .banca-imgs-wall {
    width: min(calc(100% - 18px), 500px);
    margin-left: auto;
    margin-right: auto;
  }
  .kpi-app .split-center .desktop-honour-layout .honour-image-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    width: 100%;
    gap: 8px;
    justify-content: stretch;
  }
  .kpi-app .split-center .desktop-honour-layout .banca-img-cell {
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 1 / 1;
  }
}


/* ============= ĐĂNG KÝ MỤC TIÊU — DẢI NÚT ÁNH VÀNG ============= */
.kpi-app .target-reg-section {
  display: grid;
  grid-template-columns: minmax(18px, 1fr) auto minmax(18px, 1fr);
  align-items: center;
  gap: 12px;
  margin: 26px 0 18px;
  padding: 0;
  border-top: 0;
}
.kpi-app .target-reg-section::before,
.kpi-app .target-reg-section::after {
  content: '';
  height: 2px;
  background: linear-gradient(90deg, transparent, rgba(212,168,67,.72), rgba(255,215,107,.92), rgba(212,168,67,.72), transparent);
  box-shadow: 0 0 12px rgba(255,215,107,.22);
}
.kpi-app .target-reg-btn {
  width: auto;
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid rgba(255,215,107,.42);
  border-radius: 7px;
  background: linear-gradient(135deg, rgba(212,168,67,.22), rgba(255,215,107,.10)) !important;
  color: #ffd76b;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: .11em;
  text-shadow: 0 1px 6px rgba(255,215,107,.35);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.14), 0 0 18px rgba(212,168,67,.10);
}
.kpi-app .target-reg-btn::before {
  content: '›';
  display: inline-block;
  margin-right: 6px;
  font-size: 30px;
  line-height: 0;
  font-weight: 300;
  transform: translateY(1px);
}
.kpi-app .target-reg-btn:hover {
  transform: translateY(-1px);
  background: linear-gradient(135deg, rgba(212,168,67,.34), rgba(255,215,107,.16)) !important;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.20), 0 0 24px rgba(212,168,67,.20);
}
@media (max-width: 480px) {
  .kpi-app .target-reg-section { gap: 7px; }
  .kpi-app .target-reg-btn { min-height: 40px; padding: 0 11px; font-size: 10px; letter-spacing: .075em; }
  .kpi-app .target-reg-btn::before { font-size: 25px; margin-right: 4px; }
}

/* ============= DANH THIẾP VINH DANH — CÂN ĐỐI KHOẢNG CÁCH ============= */
.kpi-app .honour-profile-card { column-gap: 24px; }
.kpi-app .honour-profile-info { padding-left: 20px; }
@media (max-width: 560px) {
  .kpi-app .honour-profile-card { column-gap: 18px; }
  .kpi-app .honour-profile-info { padding-left: 18px; }
}


/* ============= 6 NÚT LIÊN KẾT — KHUNG GỌN, NỀN MỜ ============= */
@media (min-width: 900px) {
  .kpi-app .split-center > .nav-grid.dsk-nav {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    width: min(100%, 640px);
    justify-self: center;
    margin: 0 auto 12px !important;
    gap: 7px;
    padding: 8px;
    border: 1px solid rgba(116, 167, 210, .24);
    border-radius: 14px;
    background: linear-gradient(135deg, rgba(11, 35, 60, .64), rgba(7, 20, 38, .48));
    box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 8px 24px rgba(0,0,0,.16);
  }
  .kpi-app .split-center > .nav-grid.dsk-nav .nav-btn {
    min-height: 46px;
    padding: 6px 7px;
    border-radius: 9px;
    font-size: 9.5px;
    line-height: 1.08;
  }
  .kpi-app .split-center > .nav-grid.dsk-nav .nav-btn .nav-icon svg {
    width: 14px;
    height: 14px;
  }
}


/* ============= 6 NÚT — KHUNG TỐI RÕ, NỔI KHỐI ============= */
@media (min-width: 900px) {
  .kpi-app .split-center > .nav-grid.dsk-nav {
    width: min(100%, 570px);
    padding: 10px;
    gap: 8px;
    border: 1px solid rgba(123, 184, 228, .36);
    border-radius: 15px;
    background: radial-gradient(ellipse at 50% 0%, rgba(42, 92, 132, .42), transparent 72%), rgba(5, 21, 39, .92);
    box-shadow: 0 10px 28px rgba(0,0,0,.34), inset 0 1px 0 rgba(255,255,255,.12), inset 0 -1px 0 rgba(0,0,0,.30);
  }
  .kpi-app .split-center > .nav-grid.dsk-nav .nav-btn {
    min-height: 45px;
    border: 1px solid rgba(255,255,255,.15);
    box-shadow: 0 4px 10px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.16);
  }
}

/* ============= BẠCH KIM — ƯU TIÊN CĂN GIỮA KHI CHƯA ĐỦ 5 ẢNH ============= */
@supports selector(.honour-image-grid:has(> .banca-img-cell)) {
  .kpi-app .honour-tier.platinum .honour-image-grid:has(> .banca-img-cell:only-child) > .banca-img-cell:only-child {
    grid-column: 3;
  }
  .kpi-app .honour-tier.platinum .honour-image-grid:has(> .banca-img-cell:nth-child(2):last-child) > .banca-img-cell:nth-child(1) {
    grid-column: 2;
  }
  .kpi-app .honour-tier.platinum .honour-image-grid:has(> .banca-img-cell:nth-child(2):last-child) > .banca-img-cell:nth-child(2) {
    grid-column: 4;
  }
  .kpi-app .honour-tier.platinum .honour-image-grid:has(> .banca-img-cell:nth-child(3):last-child) > .banca-img-cell:nth-child(2) {
    grid-column: 3;
  }
  .kpi-app .honour-tier.platinum .honour-image-grid:has(> .banca-img-cell:nth-child(3):last-child) > .banca-img-cell:nth-child(3) {
    grid-column: 5;
  }
}

/* Thu gọn toàn bộ ảnh vinh danh 10%; hạng Vàng vẫn nhỏ hơn Bạch Kim thêm 10%. */
.kpi-app .honour-tier.platinum .banca-img-cell {
  width: 90% !important; height: auto !important; aspect-ratio: 1 / 1;
  align-self: center; justify-self: center;
}
.kpi-app .honour-tier.gold .banca-img-cell {
  width: 81% !important; height: auto !important; aspect-ratio: 1 / 1;
  align-self: center; justify-self: center;
}
.kpi-app .honour-image-grid .banca-img-cell,
.kpi-app .honour-image-grid .banca-img-cell img {
  aspect-ratio: 1 / 1 !important;
  border-radius: 50% !important;
}
/* Vương miện chỉ tựa trên viền: phần chân được cắt, không lấn vào ảnh. */
.kpi-app .honour-tier.platinum .banca-img-cell::after {
  top: -15px;
  height: 13px;
  overflow: hidden;
  transform: translateX(-50%) scaleX(1.34);
}
@supports selector(.honour-image-grid:has(> .banca-img-cell)) {
  .kpi-app .honour-tier.gold .honour-image-grid:has(> .banca-img-cell:nth-child(4):last-child) {
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
    width: 80% !important; margin-left: auto; margin-right: auto;
  }
}


/* ============= DẢI THAO TÁC KPI — MÀU ĐẬM, ĐỒNG BỘ ============= */
/* Tiến độ khu vực: xanh navy/teal để biểu thị theo dõi. */
/* Vinh danh: khóa kích thước độc lập, không để lưới mobile cũ phóng to ảnh. */
.kpi-app .honour-tier .honour-image-grid {
  display: flex !important;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100% !important;
  max-width: 100% !important;
  gap: 9px !important;
}
.kpi-app .honour-platinum-row,
.kpi-app .honour-gold-row {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  gap: 10px;
}
.kpi-app .honour-tier.platinum .banca-img-cell {
  width: 56px !important;
  height: 56px !important;
  min-width: 56px !important;
  flex: 0 0 56px !important;
  aspect-ratio: 1 / 1 !important;
}
.kpi-app .honour-tier.gold .banca-img-cell {
  width: 44px !important;
  height: 44px !important;
  min-width: 44px !important;
  flex: 0 0 44px !important;
  aspect-ratio: 1 / 1 !important;
  transform: none !important;
}
.kpi-app .honour-tier.gold .banca-img-cell:hover { transform: translateY(-3px) !important; }
/* Hạng Vàng trải đều theo từng tầng kim tự tháp, tận dụng bề ngang khung
   nhưng vẫn giữ tỷ lệ 5 – 4 – 3 cân đối. */
.kpi-app .honour-tier.gold .honour-gold-row {
  justify-content: space-between;
  gap: 0;
}
.kpi-app .honour-tier.gold .honour-gold-row-5 { width: 92%; }
.kpi-app .honour-tier.gold .honour-gold-row-4 { width: 76%; }
.kpi-app .honour-tier.gold .honour-gold-row-3 { width: 60%; }
.kpi-app .honour-tier.gold .honour-gold-row-2 { width: 40%; }
.kpi-app .honour-tier.gold .honour-gold-row-1 { width: auto; }
/* Ưu tiên căn giữa từng dòng; các ảnh vàng lớn hơn nhẹ nhưng vẫn nhỏ hơn Bạch Kim. */
.kpi-app .honour-tier.gold .honour-gold-row {
  width: 100% !important;
  justify-content: center;
  gap: clamp(16px, 5vw, 24px);
}
.kpi-app .honour-tier.gold .banca-img-cell {
  width: 50px !important;
  height: 50px !important;
  min-width: 50px !important;
  flex-basis: 50px !important;
}
@media (min-width: 900px) {
  .kpi-app .honour-tier.platinum .banca-img-cell { width: 62px !important; height: 62px !important; min-width: 62px !important; flex-basis: 62px !important; }
  .kpi-app .honour-tier.gold .banca-img-cell { width: 54px !important; height: 54px !important; min-width: 54px !important; flex-basis: 54px !important; }
}

/* AD avatar: enlarge slightly and keep equal vertical breathing room in each row. */
.kpi-app .rg-ad-table tbody td { padding-top: 6px; padding-bottom: 6px; }
.kpi-app .rg-ad-table tbody td:first-child { padding-left: 14px; }
.kpi-app .rg-ad-main-cell { min-height: 48px; align-items: center; gap: 14px; }
.kpi-app .rg-ad-avatar { width: 48px; height: 48px; }
.kpi-app .rg-ad-name { font-size: 11px; }
.kpi-app .rg-ad-name-pct { font-size: 9px; }
.kpi-app .rg-ad-sub { font-size: 8px; }
.kpi-app .rg-ad-afyp { font-size: 11px; }
.kpi-app .rg-ad-val { font-size: 11px; }

@media (max-width: 640px) {
  .kpi-app .rg-ad-table tbody td { padding-top: 7px; padding-bottom: 7px; }
  .kpi-app .rg-ad-table tbody td:first-child { padding-left: 10px; }
  .kpi-app .rg-ad-main-cell { min-height: 50px; gap: 10px; }
  .kpi-app .rg-ad-avatar { width: 46px; height: 46px; }
  .kpi-app .rg-ad-name { font-size: 11px; }
  .kpi-app .rg-ad-name-pct { font-size: 9px; }
  .kpi-app .rg-ad-sub { font-size: 8px; }
  .kpi-app .rg-ad-afyp { font-size: 10px; }
  .kpi-app .rg-ad-val { font-size: 10.5px; }
  .kpi-app .rg-ad-avatar-upload-label { font-size: 8px; padding: 4px 6px; }
}

.kpi-app .region-divider.is-collapse-btn {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 28px 0 18px !important;
}
.kpi-app .region-divider.is-collapse-btn::before,
.kpi-app .region-divider.is-collapse-btn::after {
  height: 2px;
  background: linear-gradient(90deg, transparent, #1d7095 45%, #63c4df 50%, #1d7095 55%, transparent);
  box-shadow: 0 0 10px rgba(74,184,214,.24);
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title {
  min-height: 44px;
  padding: 0 20px;
  border: 1px solid #3b8eb1;
  border-radius: 9px;
  background: #103c56;
  color: #d7f5ff;
  box-shadow: 0 8px 18px rgba(0,0,0,.26), inset 0 1px 0 rgba(255,255,255,.14), inset 0 -1px 0 rgba(0,0,0,.24);
  text-shadow: 0 1px 4px rgba(0,0,0,.45);
}
.kpi-app .region-divider.is-collapse-btn:hover .region-divider-title {
  background: #164d69;
  border-color: #68c8e4;
}
.kpi-app .region-divider.is-collapse-btn .collapse-icon {
  border-color: #8de2f7;
}

/* Đăng ký mục tiêu: vàng đồng đậm — cùng kích thước và nhịp bố cục. */
.kpi-app .target-reg-section {
  gap: 14px;
  margin: 28px 0 18px;
}
.kpi-app .target-reg-section::before,
.kpi-app .target-reg-section::after {
  height: 2px;
  background: linear-gradient(90deg, transparent, #a87524 45%, #f4d477 50%, #a87524 55%, transparent);
  box-shadow: 0 0 10px rgba(238,190,78,.22);
}
.kpi-app .target-reg-btn {
  min-height: 44px;
  padding: 0 20px;
  border: 1px solid #c69332;
  border-radius: 9px;
  background: #644613 !important;
  color: #ffe5a0;
  box-shadow: 0 8px 18px rgba(0,0,0,.26), inset 0 1px 0 rgba(255,255,255,.14), inset 0 -1px 0 rgba(0,0,0,.26);
}
.kpi-app .target-reg-btn:hover {
  background: #795618 !important;
  border-color: #f1c95f;
}
.kpi-app .target-reg-actions {
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 10px;
}
.kpi-app .target-reg-actions .target-reg-btn { min-width: 0; }
/* nmc-kpi-main-action-widths-v1 */
/* Hai cụm hành động chính dùng toàn bộ chiều rộng cùng nhịp với nav-grid 6 nút. */
.kpi-app .region-divider.is-collapse-btn { width: 100%; padding-left: 0; padding-right: 0; }
.kpi-app .region-divider.is-collapse-btn::before,
.kpi-app .region-divider.is-collapse-btn::after { display: none; }
.kpi-app .region-divider.is-collapse-btn .region-divider-title {
  width: 100%;
  flex: 1 1 100%;
  justify-content: center;
  text-align: center;
}
.kpi-app .target-reg-section {
  width: 100%;
  grid-template-columns: minmax(0, 1fr);
}
.kpi-app .target-reg-section::before,
.kpi-app .target-reg-section::after { display: none; }
.kpi-app .target-reg-actions { width: 100%; }
.kpi-app .target-reg-actions .target-reg-btn { flex: 1 1 0; }
/* nmc-kpi-mobile-section-rhythm-v1 */
/* Mobile: giữ một nhịp dọc 18px giữa 6 nút → Tiến độ → Thông báo → Vinh danh. */
@media (max-width: 899px) {
  .kpi-app .region-divider.is-collapse-btn {
    margin: 18px 0 0 !important;
  }
  .kpi-app .region-divider.is-collapse-btn .region-divider-title {
    border-radius: 9px !important;
  }
  .kpi-app .kpi-contest-notice {
    margin: 18px 0 0 !important;
  }
  .kpi-app .banca-imgs-section,
  .kpi-app .desktop-honour-layout .banca-imgs-section {
    margin-top: 18px !important;
  }
}
/* nmc-kpi-action-spacing-v2 */
/* Dùng một khe chuẩn bằng khoảng Công ty → 6 nút cho cả ba cụm trên mobile. */
@media (max-width: 899px) {
  .kpi-app .region-divider.is-collapse-btn {
    margin: 18px 0 18px !important;
  }
  .kpi-app .region-divider.is-collapse-btn .region-divider-title {
    border-radius: 9px !important;
  }
  .kpi-app .kpi-contest-notice {
    margin: 18px 0 0 !important;
  }
  .kpi-app .banca-imgs-section,
  .kpi-app .desktop-honour-layout .banca-imgs-section {
    margin-top: 18px !important;
  }
}
/* nmc-kpi-region-notice-polish-v1 */
/* Cân nhịp dọc với nav 6 nút và đưa mũi tên vào một badge gọn trong thanh. */
.kpi-app .region-divider.is-collapse-btn {
  margin-top: 18px !important;
  margin-bottom: 0 !important;
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title {
  position: relative;
  min-height: 48px;
  padding: 0 54px !important;
  border-radius: 12px !important;
  border: 1px solid rgba(88, 192, 224, .72) !important;
  background: linear-gradient(180deg, #15516f 0%, #103f5a 52%, #0c354d 100%) !important;
  box-shadow: 0 9px 20px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.10), inset 0 -1px 0 rgba(0,0,0,.22) !important;
  color: #e9f9ff !important;
  text-shadow: 0 1px 5px rgba(0,0,0,.42) !important;
}
.kpi-app .region-divider.is-collapse-btn:hover .region-divider-title {
  background: linear-gradient(180deg, #1a5c7a 0%, #124963 52%, #0e3b53 100%) !important;
  border-color: rgba(112, 211, 238, .86) !important;
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title .collapse-icon {
  position: absolute !important;
  left: 12px !important;
  top: 50% !important;
  width: 30px !important;
  height: 30px !important;
  padding: 0 !important;
  transform: translateY(-50%) !important;
  border: 1px solid rgba(244, 198, 82, .52) !important;
  border-radius: 8px !important;
  background: linear-gradient(145deg, rgba(242, 190, 64, .14), rgba(242, 190, 64, .05)) !important;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 3px 9px rgba(0,0,0,.18) !important;
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title .collapse-icon::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  width: 8px;
  height: 8px;
  border: solid #ffd66f;
  border-width: 0 2px 2px 0;
  transform: translate(-50%, -62%) rotate(45deg);
  transition: transform .28s ease;
  filter: drop-shadow(0 0 4px rgba(255,214,111,.22));
}
.kpi-app .region-divider.is-collapse-btn.collapsed .region-divider-title .collapse-icon {
  transform: translateY(-50%) !important;
}
.kpi-app .region-divider.is-collapse-btn.collapsed .region-divider-title .collapse-icon::after {
  transform: translate(-60%, -50%) rotate(-45deg);
}
@media (max-width: 899px) {
  .kpi-app .region-divider.is-collapse-btn .region-divider-title {
    min-height: 46px;
    padding-left: 50px !important;
    padding-right: 50px !important;
  }
  .kpi-app .region-divider.is-collapse-btn .region-divider-title .collapse-icon {
    left: 10px !important;
    width: 28px !important;
    height: 28px !important;
  }
}
.kpi-app .target-reg-list-btn {
  background: linear-gradient(135deg, #105b78, #0c3858) !important;
  border-color: #3bb9df !important;
  color: #d7f7ff !important;
  text-shadow: 0 1px 6px rgba(60,190,224,.32) !important;
}
.kpi-app .target-reg-list-btn:hover {
  background: linear-gradient(135deg, #147296, #10506f) !important;
  border-color: #8ae8ff !important;
}
.kpi-app .tamthu-detail-shell { max-width: 1380px; margin: 0; }
/* nmc-kpi-table-surface-v1: giữ nền công nghệ ở dưới, bảng luôn ở lớp nội dung. */
.kpi-app #view-tamthu-detail,
.kpi-app #view-target-reg-list { position: relative; z-index: 6; isolation: isolate; }
.kpi-app .tamthu-detail-shell,
.kpi-app .tamthu-detail-card,
.kpi-app .tgr-list-shell,
.kpi-app .tgr-list-table-wrap { position: relative; z-index: 7; }
.kpi-app .tamthu-table-wrap,
.kpi-app .tgr-list-table-wrap { isolation: isolate; background: #fff !important; }
.kpi-app .tamthu-table,
.kpi-app .tgr-list-table { position: relative; z-index: 1; background: #fff !important; }
.kpi-app .tamthu-detail-title { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.kpi-app .tamthu-detail-title > span { display: block; }
.kpi-app .tamthu-detail-title > em { display: block; color: #8fd9ff; font-size: .56em; font-style: italic; font-weight: 600; line-height: 1.15; letter-spacing: .035em; text-transform: none; }
.kpi-app .tamthu-detail-card { overflow: visible; background: transparent; border: 0; box-shadow: none; }
.kpi-app .tamthu-detail-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 0 2px 10px; border-bottom: 0;
}
.kpi-app .tamthu-detail-summary { color: #b9d2c5; font-size: 10px; font-weight: 700; }
.kpi-app .tamthu-detail-summary strong { color: #6cc78a; }
.kpi-app .tamthu-detail-filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.kpi-app .tamthu-detail-filters select, .kpi-app .tamthu-detail-filters input {
  height: 32px; border: 1px solid #83c9a8; border-radius: 6px;
  background: #ffffff; color: #183548; padding: 0 10px; font: inherit; font-size: 11px; outline: none;
}
.kpi-app .tamthu-detail-filters input { width: 210px; }
.kpi-app .tamthu-month-popup { position: relative; width: 150px; min-width: 150px; }
.kpi-app .tamthu-month-trigger { width: 100%; height: 32px; border: 1px solid #83c9a8; border-radius: 6px; background: #fff; color: #183548; padding: 0 8px; font: inherit; font-size: 11px; font-weight: 800; text-align: left; white-space: nowrap; }
.kpi-app .tamthu-month-trigger.is-current, .kpi-app .tamthu-month-menu button.is-current { color: #dc2626; }
.kpi-app .tamthu-month-trigger span { float: right; }
.kpi-app .tamthu-month-menu { position: absolute; top: calc(100% + 3px); left: 0; z-index: 1000; min-width: 150px; max-height: 220px; overflow: auto; padding: 3px; border: 1px solid #83c9a8; border-radius: 6px; background: #0f2830; box-shadow: 0 10px 22px #0008; }
.kpi-app .tamthu-month-menu button { display: block; width: 100%; padding: 7px 9px; border: 0; background: transparent; color: #d9fff0; font-size: 11px; font-weight: 800; text-align: left; white-space: nowrap; }
.kpi-app .tamthu-month-menu button:hover { background: #166b50; }
.kpi-app .tamthu-detail-filters select:focus, .kpi-app .tamthu-detail-filters input:focus { border-color: #239a69; }
.kpi-app .tamthu-table-wrap { overflow: auto; height: calc(100vh - 190px); min-height: 420px; max-height: none; background: #fff; border: 1px solid #c9dfd4; box-shadow: 0 10px 22px #00000052; }
.kpi-app .tamthu-table { width: 100%; min-width: 920px; border-collapse: separate; border-spacing: 0; table-layout: fixed; font-size: 11px; background: #fff; }
.kpi-app .tamthu-table th { position: sticky; top: 0; z-index: 2; background: linear-gradient(180deg, #239a69, #16845a); color: #fff; padding: 8px 5px; text-align: center; white-space: normal; text-transform: uppercase; font-size: 9px; font-weight: 900; letter-spacing: .04em; line-height: 1.12; border-right: 1px solid #ffffff30; border-bottom: 2px solid #117049; }
.kpi-app .tamthu-table td { padding: 8px 6px; border-right: 1px solid #e0ebe5; border-bottom: 1px solid #d8e7df; color: #183548; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: #fff; line-height: 1.2; }
.kpi-app .tamthu-table tbody tr:nth-child(even) td { background: #f4faf6; }
.kpi-app .tamthu-table tbody tr:hover td { background: #e6f6eb; }
.kpi-app .tamthu-table th:last-child, .kpi-app .tamthu-table td:last-child { border-right: 0; }
.kpi-app .tamthu-table .num, .kpi-app .tamthu-table .date, .kpi-app .tamthu-table .code, .kpi-app .tamthu-table .stt { text-align: center; font-variant-numeric: tabular-nums; }
.kpi-app .tamthu-table .text-left { text-align: left; }
.kpi-app .tamthu-table .muted { color: #7898aa; }
.kpi-app .tamthu-empty { padding: 42px 18px; text-align: center; color: #668274; font-size: 13px; background: #fff; }
@media (max-width: 560px) {
  /* Nhịp dọc mobile: bảng Vinh danh nằm cân giữa dải Tiến độ và Đăng ký mục tiêu. */
  .kpi-app .region-divider.is-collapse-btn { gap: 8px; margin: 18px 0 10px !important; }
  .kpi-app .banca-imgs-section,
  .kpi-app .desktop-honour-layout .banca-imgs-section { margin-top: 16px; }
  .kpi-app .target-reg-section { gap: 8px; margin: 24px 0 16px !important; }
  .kpi-app .region-divider.is-collapse-btn .region-divider-title,
  .kpi-app .target-reg-btn { min-height: 40px; padding-left: 12px; padding-right: 12px; }
  .kpi-app .target-reg-actions { gap: 6px; }
  .kpi-app .target-reg-actions .target-reg-btn { flex: 1 1 0; font-size: 9px; letter-spacing: .055em; padding-left: 8px; padding-right: 8px; }
  .kpi-app .target-reg-actions .target-reg-btn::before { display: none; }
  .kpi-app .tamthu-detail-toolbar { align-items: stretch; flex-direction: column; padding: 12px; }
  .kpi-app .tamthu-detail-filters { width: 100%; }
  .kpi-app .tamthu-detail-filters { gap: 4px; flex-wrap: nowrap; }
  .kpi-app .tamthu-month-popup { width: 150px; min-width: 150px; }
  .kpi-app .tamthu-detail-filters input { min-width: 0; width: 38%; padding-left: 5px; padding-right: 5px; }
  .kpi-app .tamthu-table-wrap { height: calc(100vh - 230px); min-height: 300px; max-height: none; }
  .kpi-app .tamthu-table { min-width: 920px; font-size: 10px; }
  .kpi-app .tamthu-table th { padding: 7px 4px; font-size: 8px; }
  .kpi-app .tamthu-table td { padding: 7px 5px; }
}
/* ============= DESKTOP DASHBOARD — DÙNG TRỌN KHUNG HÌNH ============= */
@media (min-width: 900px) {
  .kpi-app .app-wrap {
    max-width: 1600px;
    padding: 24px 36px 48px;
  }

  /* Chỉ giữ một dải Tiến độ khu vực cho desktop. */
  .kpi-app .region-divider.mobile-only { display: none !important; }

  .kpi-app .desktop-split { margin-top: 16px; }
  .kpi-app .split-center {
    display: grid !important;
    grid-template-columns: minmax(0, 1.08fr) minmax(420px, .92fr);
    grid-template-areas:
      "nav company"
      "chart honour";
    align-items: start;
    column-gap: 24px;
    row-gap: 20px;
  }

  /* Sáu chức năng thành bảng điều khiển gọn ở cạnh trái của hàng tổng quan. */
  .kpi-app .split-center > .nav-grid.dsk-nav {
    grid-area: nav;
    width: 100%;
    align-self: stretch;
    justify-self: stretch;
    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
    gap: 8px;
    margin: 0 !important;
    padding: 10px;
    border-radius: 16px;
  }
  .kpi-app .split-center > .nav-grid.dsk-nav .nav-btn {
    min-height: 58px;
    padding: 9px 10px;
    font-size: 10px;
  }
  .kpi-app .split-center > .nav-grid.dsk-nav > .nav-btn:not(.nav-desktop-secondary) { grid-column: span 2; }
  .kpi-app .split-center > .nav-grid.dsk-nav > .nav-desktop-secondary { grid-column: span 3; }

  /* Công ty và 8 chỉ số dùng cùng một hàng, bớt chiều cao nhưng vẫn dễ đọc. */
  .kpi-app .split-center > .dsk-company {
    grid-area: company;
    width: 100%;
    margin: 0;
    align-self: stretch;
  }
  .kpi-app .dsk-cty-top {
    grid-template-columns: minmax(168px, .72fr) minmax(0, 1.28fr);
    min-height: 136px;
    gap: 10px;
  }
  .kpi-app .dsk-cty-main-head { padding: 8px 14px; }
  .kpi-app .dsk-cty-main-body { padding: 12px 16px; gap: 6px; }
  .kpi-app .dsk-cty-pct { font-size: 2.25rem; }
  .kpi-app .dsk-cty-afyp { font-size: 1.3rem; }
  .kpi-app .dsk-cty-kh { font-size: 10px; }
  .kpi-app .dsk-cty-tier { gap: 8px; }
  .kpi-app .dsk-cty-kpi-head { min-height: 28px; }
  .kpi-app .dsk-cty-kpi-body { min-height: 46px; }
  .kpi-app .dsk-cty-kpi-label { font-size: 9px; }
  .kpi-app .dsk-cty-kpi-val { font-size: 1.35rem; }

  /* Biểu đồ và Vinh danh là hai khối ngang có trọng lượng tương đương. */
  .kpi-app .split-center > .afyp-chart-wrap {
    grid-area: chart;
    width: 100%;
    min-height: 430px;
    margin: 0 !important;
    padding: 20px;
    border-radius: 18px;
  }
  .kpi-app .split-center .afyp-chart { height: 330px !important; }
  .kpi-app .split-center > .desktop-honour-layout {
    grid-area: honour;
    width: 100% !important;
    margin: 0 !important;
    align-self: stretch;
  }
  .kpi-app .split-center > .desktop-honour-layout > div:first-child { height: 100%; }
  .kpi-app .split-center .desktop-honour-layout .banca-imgs-section {
    min-height: 430px !important;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .kpi-app .split-center .desktop-honour-layout .banca-imgs-wall {
    flex: 1 0 auto !important;
    justify-content: center;
    padding-top: 10px;
  }
  /* Nút này đã được đưa xuống cùng hàng với Tiến độ khu vực. */
  .kpi-app .desktop-honour-layout .target-reg-section { display: none; }

  /* Hai thao tác chính nằm trên một dải chung, không còn rơi tách xuống dưới. */
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) {
    display: flex !important;
    width: 100%;
    margin: 22px 0 12px !important;
    gap: 14px;
  }
  .kpi-app .desktop-target-inline {
    flex: 0 0 auto;
    min-height: 44px;
    padding: 0 18px;
    border: 1px solid #c69332;
    border-radius: 9px;
    background: #644613;
    color: #ffe5a0;
    font: inherit;
    font-size: 11px;
    font-weight: 900;
    letter-spacing: .08em;
    text-transform: uppercase;
    white-space: nowrap;
    box-shadow: 0 8px 18px rgba(0,0,0,.26), inset 0 1px 0 rgba(255,255,255,.14);
    cursor: pointer;
  }
  .kpi-app .desktop-target-inline:hover {
    background: #795618;
    border-color: #f1c95f;
  }
  .kpi-app .desktop-target-list-inline {
    background: #0d4c69;
    border-color: #3bb9df;
    color: #d7f7ff;
  }
  .kpi-app .desktop-target-list-inline:hover {
    background: #116382;
    border-color: #8ae8ff;
  }

  /* Bảng phòng theo đúng nội dung; không chừa một vùng trắng lớn khi ít AD. */
  .kpi-app .split-right {
    align-items: start;
    grid-auto-rows: min-content;
  }
  .kpi-app .dept-section {
    height: 280px !important;
    min-height: 280px !important;
    align-self: start;
  }
  .kpi-app .dept-section > .rg-card,
  .kpi-app .dept-section > .banca-separator + .rg-card {
    height: 100% !important;
    min-height: 0 !important;
  }
}

@media (min-width: 1400px) {
  .kpi-app .split-center {
    grid-template-columns: minmax(0, 1.14fr) minmax(470px, .86fr);
    column-gap: 28px;
  }
  .kpi-app .split-center > .afyp-chart-wrap { min-height: 455px; }
  .kpi-app .split-center .afyp-chart { height: 350px !important; }
}


/* ============= KPI CONTROL ROW + SOFT NOTICE BAND (2026-08-03) ============= */
.kpi-app .ctrl-sync-placeholder { width: 36px; height: 36px; flex: 0 0 36px; }
.kpi-app .ctrl-bar.has-notice {
  width: calc(50vw + 50%);
  max-width: none;
  padding-right: 0;
  overflow: visible;
}
.kpi-app .ctrl-bar.has-notice .ctrl-select-wrap {
  position: relative !important;
  z-index: 36;
  flex: 0 0 auto;
}
.kpi-app .ctrl-bar.has-notice .ctrl-select-popup {
  left: 0 !important;
  right: auto !important;
  width: min(420px, calc(100vw - 24px)) !important;
  max-width: calc(100vw - 24px) !important;
}
.kpi-app .ctrl-bar.has-notice .kpi-notice-banner {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  width: auto;
  height: 36px;
  margin: 0;
  padding-right: 52px;
  overflow: hidden;
  border: 1px solid rgba(212, 168, 67, .34);
  border-right: 0;
  border-radius: 10px 0 0 10px;
  background: rgba(255, 244, 190, .68);
  -webkit-backdrop-filter: blur(10px) saturate(115%);
  backdrop-filter: blur(10px) saturate(115%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58), 0 5px 16px rgba(181,139,31,.14);
  display: flex;
  align-items: center;
}
.kpi-app .ctrl-bar.has-notice .kpi-notice-marquee {
  display: inline-block;
  min-width: max-content;
  padding-left: 100%;
  white-space: nowrap;
  color: #36552c;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: .015em;
  text-shadow: 0 1px 0 rgba(255,255,255,.5);
  animation: kpiNoticeControlScroll 20s linear infinite;
  will-change: transform;
}
@keyframes kpiNoticeControlScroll {
  from { transform: translateX(0); }
  to { transform: translateX(-100%); }
}
.kpi-app .ctrl-bar.has-notice .kpi-notice-banner:hover .kpi-notice-marquee { animation-play-state: paused; }
.kpi-app .ctrl-bar.has-notice .ctrl-sync-slot {
  position: absolute;
  right: 8px;
  top: 50%;
  z-index: 38;
  transform: translateY(-50%);
}
@media (max-width: 720px) {
  .kpi-app .ctrl-bar.has-notice { gap: 6px; }
  .kpi-app .ctrl-bar.has-notice .ctrl-hint { display: none; }
  .kpi-app .ctrl-bar.has-notice .kpi-notice-banner { height: 34px; padding-right: 46px; border-radius: 8px 0 0 8px; }
  .kpi-app .ctrl-bar.has-notice .kpi-notice-marquee { font-size: 11px; animation-duration: 18s; }
  .kpi-app .ctrl-bar.has-notice .ctrl-sync-slot { right: 5px; }
}

/* CSKK 2026: link beside region progress; its click must not collapse progress. */
.kpi-app .cskk-region-btn {
  display: inline-flex; align-items: center; justify-content: center;
  gap: 12px;
  flex: 0 1 226px; min-width: 0; min-height: 44px; padding: 5px 10px;
  border: 1px solid #2aae92; border-radius: 9px;
  background: linear-gradient(135deg, #075b50, #0b7860); color: #ecfff8;
  font: inherit; font-size: 10.5px; font-weight: 900; line-height: 1.25;
  text-align: center; letter-spacing: .01em; cursor: pointer;
  box-shadow: 0 5px 15px rgba(0,0,0,.24), inset 0 1px 0 rgba(255,255,255,.12);
}
.kpi-app .cskk-region-btn:hover { background: linear-gradient(135deg, #08705f, #149379); border-color: #6ef0ca; }
.kpi-app .cskk-region-btn:focus-visible { outline: 2px solid #a7ffe0; outline-offset: 2px; }
@media (max-width: 899px) {
  .kpi-app .region-divider.mobile-only.is-collapse-btn { gap: 8px !important; }
  .kpi-app .region-divider.mobile-only.is-collapse-btn .region-divider-title {
    width: auto !important; min-width: 0; flex: 1 1 50% !important;
    padding: 0 5px 0 34px !important; font-size: 10px !important;
    letter-spacing: 0 !important; white-space: nowrap;
  }
  .kpi-app .region-divider.mobile-only.is-collapse-btn .cskk-region-btn {
    flex: 1 1 50%; font-size: 10px; padding: 5px 6px;
  }
}
@media (min-width: 900px) {
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) { gap: 8px !important; }
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) .region-divider-title {
    width: auto !important; flex: 1 1 155px !important; min-width: 135px;
  }
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) .cskk-region-btn {
    flex: 0 1 226px; min-width: 185px;
  }
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) .desktop-target-inline {
    padding-left: 10px; padding-right: 10px; font-size: 10px;
  }
}


/* KPI region actions: one button design, separate blue/green palettes. */
.kpi-app .region-divider.is-collapse-btn {
  align-items: stretch;
  cursor: default;
}
.kpi-app .region-divider.is-collapse-btn:hover { opacity: 1; }
.kpi-app .region-divider.is-collapse-btn .region-divider-title,
.kpi-app .region-divider.is-collapse-btn .cskk-region-btn,
.kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary {
  box-sizing: border-box;
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  min-width: 0 !important;
  min-height: 46px !important;
  padding: 8px 10px !important;
  border-width: 1px !important;
  border-style: solid !important;
  border-radius: 9px !important;
  font-family: inherit;
  font-size: 10.5px !important;
  font-weight: 900 !important;
  line-height: 1.25 !important;
  letter-spacing: .01em !important;
  white-space: normal !important;
  text-align: center;
  text-transform: uppercase;
  text-shadow: 0 1px 4px rgba(0,0,0,.25) !important;
  box-shadow: 0 5px 15px rgba(0,0,0,.24), inset 0 1px 0 rgba(255,255,255,.12) !important;
  cursor: pointer;
  transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title {
  background: linear-gradient(135deg, #0a4663, #126b89) !important;
  border-color: #3fb0d1 !important;
  color: #edfbff !important;
}
.kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary.nav-region-progress {
  background: linear-gradient(135deg, #0a4663, #126b89) !important;
  border-color: #3fb0d1 !important;
  color: #edfbff !important;
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title:hover {
  background: linear-gradient(135deg, #0b5675, #1881a0) !important;
  border-color: #8be8ff !important;
}
.kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary.nav-region-progress:hover {
  background: linear-gradient(135deg, #0b5675, #1881a0) !important;
  border-color: #8be8ff !important;
}
.kpi-app .region-divider.is-collapse-btn .cskk-region-btn {
  background: linear-gradient(135deg, #075b50, #0b7860) !important;
  border-color: #2aae92 !important;
  color: #ecfff8 !important;
}
.kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary.nav-frame-plan {
  background: linear-gradient(135deg, #075b50, #0b7860) !important;
  border-color: #2aae92 !important;
  color: #ecfff8 !important;
}
.kpi-app .region-divider.is-collapse-btn .cskk-region-btn:hover {
  background: linear-gradient(135deg, #08705f, #149379) !important;
  border-color: #6ef0ca !important;
}
.kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary.nav-frame-plan:hover {
  background: linear-gradient(135deg, #08705f, #149379) !important;
  border-color: #6ef0ca !important;
}
.kpi-app .region-divider.is-collapse-btn .region-divider-title:focus-visible {
  outline: 2px solid #a3e9ff;
  outline-offset: 2px;
}
.kpi-app .region-divider.is-collapse-btn .region-chevron {
  display: inline-block;
  flex: 0 0 8px;
  width: 8px;
  height: 8px;
  margin-right: 8px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(-45deg);
  transition: transform .2s ease;
}
.kpi-app .region-divider.is-collapse-btn:not(.collapsed) .region-chevron {
  transform: rotate(45deg);
}
@media (max-width: 899px) {
  .kpi-app .region-divider.mobile-only.is-collapse-btn .region-divider-title,
  .kpi-app .region-divider.mobile-only.is-collapse-btn .cskk-region-btn {
    flex: 1 1 0 !important;
    width: auto !important;
    min-width: 0 !important;
    min-height: 46px !important;
    padding: 7px 6px !important;
    font-size: 10px !important;
  }
}
@media (min-width: 900px) {
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) .region-divider-title,
  .kpi-app .region-divider.is-collapse-btn:not(.mobile-only) .cskk-region-btn {
    flex: 0 1 226px !important;
    width: auto !important;
    min-width: 0 !important;
  }
}

/* Daily news */
.kpi-app .daily-news { margin: 14px 0 18px; border: 1px solid #d8a93b88; border-radius: 12px; background: linear-gradient(145deg, #102642, #0b1b30); box-shadow: 0 12px 28px #00000042; overflow: hidden; }
.kpi-app .daily-news-head { display: flex; align-items: center; gap: 8px; padding: 12px 16px; color: #ffe08a; font-size: 15px; font-weight: 900; letter-spacing: .04em; text-transform: uppercase; border-bottom: 1px solid #d8a93b55; }
.kpi-app .daily-news-grid { display: grid; grid-template-columns: 1fr 1.25fr 1fr; gap: 10px; padding: 12px; }
.kpi-app .daily-news-card { min-width: 0; padding: 13px; border: 1px solid #ffffff22; border-radius: 8px; background: #173352; }
.kpi-app .daily-news-card--groups { border-color: #ffe08a; background: radial-gradient(ellipse at 18% 0%, #fff9d9 0%, transparent 44%), linear-gradient(118deg, #9b6a13 0%, #f5d76e 13%, #fff3b5 25%, #bd8d24 39%, #fff8d7 52%, #d6ae43 68%, #fff2a8 82%, #8f6418 100%); color: #382809; box-shadow: inset 0 1px 0 #fff9d9, inset 0 -2px 5px #75500c55, 0 7px 18px #d5a72d40; }
.kpi-app .daily-news-card--groups .daily-news-card-title { color: #6b4d06; text-shadow: 0 1px 0 #fff; }
.kpi-app .daily-news-card--groups .daily-news-rank { color: #30270f; border-bottom-color: #8d702d55; }
.kpi-app .daily-news-card--groups .daily-news-medal { color: #8a6500; }
.kpi-app .daily-news-card--groups .daily-news-value { color: #3d6d25; text-shadow: 0 1px 0 #fff; }
.kpi-app .daily-news-card--tvv { border-color: #f0f5fb; background: radial-gradient(ellipse at 18% 0%, #fff 0%, transparent 46%), linear-gradient(118deg, #677487 0%, #e4e9f0 14%, #fff 27%, #aab5c4 41%, #f8fbff 54%, #c1cbd7 69%, #fff 83%, #788596 100%); color: #1d2b3d; box-shadow: inset 0 1px 0 #fff, inset 0 -2px 5px #52607155, 0 7px 18px #aab7c940; }
.kpi-app .daily-news-card--tvv .daily-news-card-title { color: #31445d; text-shadow: 0 1px 0 #fff; }
.kpi-app .daily-news-card--tvv .daily-news-rank { color: #26364b; border-bottom-color: #70809666; }
.kpi-app .daily-news-card--tvv .daily-news-medal { color: #8b6918; }
.kpi-app .daily-news-card--tvv .daily-news-value { color: #176b4d; text-shadow: 0 1px 0 #fff; }
.kpi-app .daily-news-card-title { margin-bottom: 9px; color: #a9d9ff; font-size: 12px; font-weight: 900; line-height: 1.25; text-transform: uppercase; }
.kpi-app .daily-news-rank { display: grid; grid-template-columns: 28px minmax(0,1fr) auto; align-items: center; gap: 7px; padding: 7px 0; border-bottom: 1px solid #ffffff2b; color: #eef7ff; font-size: 12px; }
.kpi-app .daily-news-rank:last-child { border-bottom: 0; }
.kpi-app .daily-news-medal { color: #ffd76b; font-size: 14px; font-weight: 900; text-align: center; }
.kpi-app .daily-news-value { color: #8af0c5; font-weight: 900; white-space: nowrap; }
.kpi-app .daily-news-ticker { position: relative; height: 170px; overflow: hidden; }
.kpi-app .daily-news-ticker-track { display: flex; flex-direction: column; gap: 0; animation: dailyNewsRoll 28s linear infinite; will-change: transform; }
.kpi-app .daily-news-ticker-item { display: grid; grid-template-columns: 30px 78px minmax(0,1fr); gap: 7px; align-items: center; padding: 8px 0; border-bottom: 1px solid #ffffff2b; color: #eef7ff; font-size: 12px; line-height: 1.3; }
.kpi-app .daily-news-ticker-date { color: #ffd76b; font-weight: 900; white-space: nowrap; }
.kpi-app .daily-news-empty { padding: 10px; color: #94aec8; font-size: 10px; text-align: center; }
.kpi-app .kpi-info-section { min-width: 0; overflow: hidden; border: 1px solid #d8dde3; border-radius: 12px; background: linear-gradient(145deg, #eef1f4 0%, #c9ced4 48%, #f7f8f9 100%); box-shadow: 0 12px 28px #00000042, inset 0 1px 0 #ffffff; }
.kpi-app .kpi-info-heading { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid #aab2bb; color: #162536; background: linear-gradient(180deg, #ffffff 0%, #d8dde2 48%, #b7bec6 100%); font-size: 13px; font-weight: 900; letter-spacing: .05em; text-transform: uppercase; }
.kpi-app .kpi-info-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; padding: 7px 10px 10px; }
.kpi-app .kpi-info-section .kpi-contest-notice { min-height: 0; margin: 0; }
.kpi-app .kpi-info-plan { min-width: 0; overflow: hidden; padding: 9px 10px 6px; border: 0; border-radius: 9px; background: #173352; }
.kpi-app .kpi-info-plan-title { display: flex; align-items: center; gap: 8px; margin: -9px -10px 4px; padding: 9px 10px; color: #202832; background: linear-gradient(180deg, #ffffff 0%, #d8dde2 48%, #b7bec6 100%); border-bottom: 1px solid #aab2bb; font-size: 11px; font-weight: 900; letter-spacing: .04em; text-transform: uppercase; }
.kpi-app .kpi-info-plan .daily-news-ticker { height: 96px; }
.kpi-app .kpi-info-plan .daily-news-empty { padding: 8px 3px; }
.kpi-app .kpi-quick-links { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; width: 100%; margin: 0; }
.kpi-app .region-divider > .kpi-quick-links { flex: 1 1 auto; width: auto; min-width: 0; margin-left: 0; align-self: stretch; }
.kpi-app .kpi-quick-link-item { position: relative; min-width: 0; }
.kpi-app .kpi-quick-link-admin-tools { position: absolute; top: -13px; left: 50%; z-index: 4; display: flex; gap: 3px; transform: translateX(-50%); }
.kpi-app .kpi-quick-link-tool { width: 24px; height: 20px; padding: 0; border: 1px solid #6ba9b5; border-radius: 5px; background: #12384a; color: #d8ffff; font-size: 12px; line-height: 18px; cursor: pointer; box-shadow: 0 3px 7px #0008; }
.kpi-app .kpi-quick-link-tool.is-on { background: #b27b18; border-color: #ffe08a; }
.kpi-app .kpi-quick-link-btn,
.kpi-app .kpi-quick-link-add { min-width: 0; min-height: 48px; padding: 8px 10px; border: 1px solid rgba(70,190,230,.45); border-radius: 10px; background: linear-gradient(135deg, #15577a, #0a3858); color: #f0fbff; font: inherit; font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: .04em; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; box-shadow: 0 6px 14px #00000030, inset 0 1px 0 #ffffff1a; }
.kpi-app .kpi-quick-link-item .kpi-quick-link-btn { width: 100%; }
.kpi-app .kpi-quick-link-remove { position: static; z-index: 2; width: 24px; height: 20px; padding: 0; border: 1px solid #ffd0d0; border-radius: 5px; background: #b91c1c; color: #fff; font: inherit; font-size: 17px; font-weight: 900; line-height: 18px; cursor: pointer; box-shadow: 0 3px 8px #0008; }
.kpi-app .kpi-quick-link-remove:hover { background: #ef4444; transform: scale(1.08); }
.kpi-app .kpi-quick-link-btn:hover { filter: brightness(1.12); transform: translateY(-1px); }
.kpi-app .kpi-quick-link-add { border-style: dashed; border-color: #62d7d0; background: rgba(13,104,112,.35); color: #9fffea; font-size: 27px; line-height: 1; }
.kpi-app .kpi-quick-link-add:hover { background: rgba(13,140,145,.55); }
.kpi-app .kpi-quick-link-modal { position: fixed; inset: 0; z-index: 500; display: flex; align-items: center; justify-content: center; padding: 18px; background: rgba(1,10,20,.72); backdrop-filter: blur(5px); }
.kpi-app .kpi-quick-link-card { width: min(420px, 100%); padding: 18px; border: 1px solid #42d5c1; border-radius: 14px; background: #102b40; box-shadow: 0 24px 70px #000a; }
.kpi-app .kpi-quick-link-card h2 { margin: 0 0 14px; color: #d8fff5; font-size: 16px; font-weight: 900; }
.kpi-app .kpi-quick-link-card label { display: block; margin-top: 10px; color: #a7d6d8; font-size: 11px; font-weight: 800; text-transform: uppercase; }
.kpi-app .kpi-quick-link-card input { width: 100%; margin-top: 5px; padding: 10px 11px; border: 1px solid #39758a; border-radius: 8px; background: #071a2b; color: #f2ffff; font: inherit; font-size: 13px; outline: none; }
.kpi-app .kpi-quick-link-card select { width: 100%; margin-top: 5px; padding: 10px 11px; border: 1px solid #39758a; border-radius: 8px; background: #071a2b; color: #f2ffff; font: inherit; font-size: 13px; outline: none; }
.kpi-app .kpi-quick-link-card-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.kpi-app .kpi-quick-link-card-actions button { padding: 9px 14px; border-radius: 8px; font: inherit; font-size: 12px; font-weight: 900; cursor: pointer; }
.kpi-app .kpi-quick-link-cancel { background: #263d50; color: #c4d6e1; }
.kpi-app .kpi-quick-link-save { background: #0d9b75; color: #fff; }
@media (min-width: 900px) { .kpi-app .kpi-quick-links { grid-column: 1 / -1; grid-row: 4; } .kpi-app .split-center > .afyp-chart-wrap { grid-row: 5 !important; } .kpi-app .split-center > .daily-news { grid-row: 5 !important; } .kpi-app .split-center > .kpi-contest-notice { grid-row: 6 !important; } .kpi-app .split-center > .desktop-honour-layout { grid-row: 6 !important; } }
.kpi-app .kpi-quick-links.count-1 { grid-template-columns: 1fr; } .kpi-app .kpi-quick-links.count-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .kpi-app .kpi-quick-links.count-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (min-width: 900px) {
  .kpi-app .nav-grid.dsk-nav { grid-auto-rows: 64px !important; align-items: stretch !important; }
  .kpi-app .nav-grid.dsk-nav > .nav-btn,
  .kpi-app .nav-grid.dsk-nav > .nav-row-3 > .nav-btn { box-sizing: border-box; height: 64px !important; min-height: 64px !important; align-self: stretch; }
  .kpi-app.kpi-app .split-center > .region-divider.is-collapse-btn .region-divider-title { background: linear-gradient(135deg, #147da4, #1ba9c8) !important; border-color: #71def4 !important; }
  .kpi-app.kpi-app .split-center > .region-divider.is-collapse-btn .region-divider-title:hover { background: linear-gradient(135deg, #168bb5, #28bddb) !important; border-color: #b4f3ff !important; }
  .kpi-app.kpi-app .split-center > .region-divider.is-collapse-btn .cskk-region-btn { background: linear-gradient(135deg, #0e9275, #20b99a) !important; border-color: #73efd0 !important; }
  .kpi-app.kpi-app .split-center > .region-divider.is-collapse-btn .cskk-region-btn:hover { background: linear-gradient(135deg, #12a985, #2ed0ad) !important; border-color: #b5ffeb !important; }
  .kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary { grid-column: span 3; min-height: 56px; }
  .kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary.nav-region-progress { display: flex; align-items: center; justify-content: center; }
  .kpi-app .nav-grid.dsk-nav > .nav-desktop-secondary.nav-frame-plan { display: flex; align-items: center; justify-content: center; }
  .kpi-app .split-center > .nav-grid.dsk-nav { grid-template-columns: repeat(6, minmax(0, 1fr)) !important; }
  .kpi-app .split-center > .nav-grid.dsk-nav > .nav-btn:not(.nav-desktop-secondary) { grid-column: span 2; }
  .kpi-app .split-center > .nav-grid.dsk-nav > .nav-desktop-secondary { grid-column: span 3; }
}
@keyframes dailyNewsRoll { from { transform: translateY(0); } to { transform: translateY(-50%); } }
@media (max-width: 640px) {
  .kpi-app .daily-news { margin: 12px 0 16px; }
  .kpi-app .daily-news-grid { grid-template-columns: 1fr; gap: 7px; padding: 8px; }
  .kpi-app .daily-news-card { padding: 9px; }
  .kpi-app .daily-news-ticker { height: 120px; }
}

/* Desktop KPI: luồng chính theo đúng thứ tự hiển thị trên màn hình.
   Tin nhanh cân chiều cao với biểu đồ; thông báo thi đua nằm cạnh Vinh danh. */
@media (min-width: 900px) {
  .kpi-app .split-center {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important;
    grid-template-rows: auto auto auto minmax(260px, auto) minmax(220px, 1fr) minmax(180px, 1fr);
    align-items: stretch !important;
  }
  .kpi-app .split-center > .region-divider {
    grid-column: 1 / -1 !important;
    grid-row: 3 !important;
    display: flex !important;
    margin: 0 !important;
  }
  .kpi-app .split-center > .afyp-chart-wrap {
    grid-column: 1 !important;
    grid-row: 5 !important;
    height: 100% !important;
    min-height: 0 !important;
  }
  .kpi-app .split-center > .daily-news {
    grid-column: 2 !important;
    grid-row: 4 !important;
    margin: 0 !important;
    height: 100% !important;
    min-height: 0 !important;
    display: flex !important;
    flex-direction: column;
  }
  .kpi-app .split-center > .daily-news .daily-news-grid {
    flex: 1 1 auto;
    align-content: start;
    overflow: auto;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
.kpi-app .split-center > .daily-news .daily-news-card:nth-child(3) { grid-column: 1 / -1; }
  .kpi-app .split-center > .kpi-contest-notice {
    grid-column: 1 !important;
    grid-row: 5 !important;
    margin: 0 !important;
    height: 100% !important;
    min-height: 0 !important;
  }
  .kpi-app .split-center > .desktop-honour-layout {
    grid-column: 1 / -1 !important;
    grid-row: 6 !important;
    height: 100% !important;
    min-height: 0 !important;
  }
  .kpi-app .split-center > .desktop-honour-layout > div:first-child,
  .kpi-app .split-center > .desktop-honour-layout .banca-imgs-section {
    height: 100% !important;
    min-height: 0 !important;
  }
  .kpi-app .split-center > .desktop-honour-layout .banca-imgs-wall {
    overflow: auto;
  }
  .kpi-app .kpi-contest-notice-card,
  .kpi-app .kpi-contest-notice-state { height: 100%; min-height: 0 !important; }
  .kpi-app .split-center > .kpi-info-section { grid-column: 1 / -1 !important; grid-row: 4 !important; height: 100% !important; min-height: 0 !important; display: flex; flex-direction: column; }
  .kpi-app .split-center > .kpi-info-section .kpi-info-grid { display: grid !important; min-height: 0; flex: 1 1 auto; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important; align-items: stretch; overflow: hidden; gap: 8px; }
  .kpi-app .kpi-info-section .kpi-contest-notice { flex: 0 0 auto; }
  .kpi-app .kpi-info-grid > .kpi-contest-notice,
  .kpi-app .kpi-info-grid > .kpi-info-plan { min-width: 0; height: 100%; min-height: 0; margin: 0 !important; }
  .kpi-app .kpi-info-grid > .kpi-contest-notice { display: flex; flex-direction: column; overflow: hidden; }
  .kpi-app .kpi-info-grid > .kpi-info-plan { width: auto; flex: 1 1 auto; overflow: hidden; }
  .kpi-app .kpi-info-plan .daily-news-ticker { height: 160px; }
  .kpi-app .split-center > .daily-news { grid-column: 2 !important; grid-row: 5 !important; height: 100% !important; min-height: 0 !important; margin: 0 !important; }
  .kpi-app .split-center > .daily-news .daily-news-grid { flex: 1 1 auto; align-content: start; overflow: auto; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 899px) {
  .kpi-app .kpi-info-section.mobile-only { display: block; margin: 10px 0 16px; }
  .kpi-app .kpi-info-grid { grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 0 0 6px; }
  .kpi-app .kpi-info-section .kpi-info-grid > .kpi-contest-notice { min-height: 0; margin: 0 !important; }
  .kpi-app .kpi-info-plan { width: 100%; margin: 0; padding: 8px; min-height: 208px; }
  .kpi-app .kpi-info-plan .daily-news-ticker { height: 170px; }
}
@media (min-width: 900px) {
  .kpi-app.kpi-app .split-center > .region-divider.is-collapse-btn { margin: 18px 0 18px !important; }
}
@media (max-width: 899px) {
  .kpi-app.kpi-app #kpi-company { margin-bottom: 0 !important; }
  .kpi-app.kpi-app .nav-grid.mobile-only { margin-top: 18px !important; }
  .kpi-app.kpi-app .region-divider.mobile-only.is-collapse-btn { margin: 18px 0 18px !important; }
  .kpi-app.kpi-app .kpi-info-section.mobile-only { margin-top: 18px !important; }
}

`;

/* ================= TYPES ================= */
interface Contract {
  id: string; agentCode: string; agentName: string; position: string;
  ban: string; nhom: string; maNhom: string; maBanNhom: string;
  ad: string; contractNumber?: string; effectiveDate: string | null; issueDate: string | null; contractStatus?: string; afyp: number; fyp: number;
  pdt10DT: number; tinhLuot3tr: number; ngayBatDauLamViec: string | null;
  thangTD: string | null; namTD: string | null; thangHL: string | null;
  nguonDuLieu?: string | null;
}
interface TamthuDetailRow {
  rowNo: number; monthKey?: string; nguonDuLieu?: string; nhom: string; maNhom: string; agentCode: string; agentName: string;
  effectiveDate: string; issueDate: string; pdt: number; afyp: number; contractStatus: string;
}
interface Staff { id: string; agentCode: string; agentName: string; nhom: string; maNhom: string; position: string; startDate: string | null; }
interface Revenue { id: string; month: string; maNhom: string; nhom: string; agentCode: string; agentName: string; totalFYP: number; totalAFYP: number; contractCount: number; activityRounds: number; }
interface LeaderInfo { id: string; agentCode: string; agentName: string; position: string; ban: string; nhom: string; maNhom: string; }
interface CalendarEvent { id: number; title: string; date: string; color: string; owner?: string; }
interface ADStructure { id: string; maAD: string; tenAD: string; maPhong: string; note: string; }
interface PhongStructure { id: string; maPhong: string; tenPhong: string; note: string; }
interface BanNhomStructure { id: string; maBanNhom: string; tenBanNhom: string; maAD: string; ngayBatDau: string; note: string; }
interface TVVStructItem { id: string; agentCode: string; agentName: string; maBanNhom: string; chucVu: string; ngayBatDau: string | null; note: string; }

// Helper: kiểm tra position có phải TB/TN (Trưởng Ban / Trưởng Nhóm) — loại TTN
// Dùng cho DS TB/TN (leaders table) — KHÔNG fallback, không lấy từ DS TVV
function isTBorTNPosition(position: string | null | undefined): boolean {
  const p = (position || '').toLowerCase().trim();
  if (!p) return false;
  if (p.includes('tiền trưởng nhóm') || p.includes('trưởng tổ nhóm') || p === 'ttn' || p.includes('ttn ') || p.includes(' ttn')) return false;
  if (p.includes('trưởng ban') || p.includes('trưởng nhóm')) return true;
  const tokens = p.split(/[\s,;/|\\-]+/).filter(Boolean);
  return tokens.includes('tb') || tokens.includes('tn');
}

interface ADData { ten: string; managerKey: string; afyp: number; kh: number; lhd: number; td: number; hdChuan: number; tyTrong: number; activeTvv: number; }
interface PhongData { ten: string; afyp: number; kh: number; lhd: number; td: number; hdChuan: number; tyTrong: number; activeTvv: number; ads: ADData[]; noAds: boolean; tvvCount?: number; }
interface TotalData { afyp: number; kh: number; lhd: number; td: number; hdChuan: number; tyTrong: number; totalIP: number; slHD: number; nangSuat: number; doLonHD: number; }
interface GroupDetail { name: string; maBanNhom: string; tenAD: string; maAD: string; tenPhong: string; maPhong: string; afyp: number; kh: number; pct: number; tnName: string; tnCode: string; afypAmount: number; planAmount: number; }

/* ================= CONSTANTS ================= */
const MONTHS = ['01','02','03','04','05','06','07','08','09','10','11','12'];
// Năm xem được trong mục Kế hoạch khung (mặc định = năm hiện tại).
const CAL_YEARS = getDataYearOptions();
const WEEKDAY_NAMES = ['CN','T2','T3','T4','T5','T6','T7'];

/* ================= CUSTOM DATE PICKER (light theme, matches cal-field-input) ================= */
/* Dùng thay cho <input type="date"> native vì native picker trên iOS Safari / một số Android
 * có bug: khi chọn ngày từ picker, value truyền về bị parse sai → auto nhảy về tháng 01.
 * Custom picker này kiểm soát hoàn toàn giá trị YYYY-MM-DD, không phụ thuộc trình duyệt. */
const CAL_PICKER_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const CAL_PICKER_MONTH_NAMES = [
  'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4',
  'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8',
  'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12',
];

function CalDatePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [popupPos, setPopupPos] = useState<{ top: number; left: number; width: number } | null>(null);
  // View state: năm/tháng đang xem trong popup (không phụ thuộc value)
  const [viewYear, setViewYear] = useState(() => {
    if (value) { const d = new Date(value); if (!isNaN(d.getTime())) return d.getFullYear(); }
    return new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    if (value) { const d = new Date(value); if (!isNaN(d.getTime())) return d.getMonth(); }
    return new Date().getMonth();
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Khi value thay đổi (form mở mới / sửa entry khác) và popup đang đóng → sync view về tháng của value
  useEffect(() => {
    if (!open && value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        const nextYear = d.getFullYear();
        const nextMonth = d.getMonth();
        const frame = requestAnimationFrame(() => {
          setViewYear(nextYear);
          setViewMonth(nextMonth);
        });
        return () => cancelAnimationFrame(frame);
      }
    }
  }, [value, open]);

  // Đóng popup khi click ngoài
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (
        containerRef.current && !containerRef.current.contains(e.target as Node) &&
        !(e.target as Element).closest('[data-cal-picker-popup]')
      ) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const handleOpen = () => {
    if (triggerRef.current) {
      const r = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - r.bottom;
      const showAbove = spaceBelow < 320 && r.top > spaceBelow;
      setPopupPos({
        left: r.left,
        width: r.width,
        top: showAbove ? r.top - 310 : r.bottom + 4,
      });
    }
    setOpen(o => !o);
  };

  const handleDaySelect = (day: number, yOverride?: number, mOverride?: number) => {
    const yy = yOverride ?? viewYear;
    const mm = mOverride ?? viewMonth;
    const ds = `${yy}-${String(mm + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(ds);
    setOpen(false);
  };

  // Display: DD/MM/YYYY (vi-VN) nếu có value, ngược lại placeholder
  const displayValue = (() => {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  })();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div ref={containerRef} className="relative" style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpen}
        className="cal-field-input"
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          textAlign: 'left', cursor: 'pointer', background: '#fff',
          fontFamily: 'inherit',
        }}
      >
        <span style={{ color: value ? '#1a2e1a' : '#94a3b8', fontSize: 12 }}>
          {displayValue || 'Chọn ngày...'}
        </span>
        <CalendarDays size={14} style={{ color: '#008080' }} />
      </button>
      {open && popupPos && createPortal(
        <div
          data-cal-picker-popup
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(0,0,0,0.25)',
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: Math.max(8, popupPos.left - 20),
              top: popupPos.top,
              width: Math.max(popupPos.width + 40, 280),
              maxWidth: 'calc(100vw - 16px)',
              background: '#fff',
              border: '1.5px solid #008080',
              borderRadius: 10,
              boxShadow: '0 12px 40px rgba(0,0,0,0.25), 0 0 16px rgba(0,128,128,0.12)',
              padding: 12,
            }}
          >
            {/* Header: prev / month-year / next */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <button type="button" onClick={prevMonth} style={pickerNavBtnStyle}>‹</button>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#0d4d4d' }}>
                {CAL_PICKER_MONTH_NAMES[viewMonth]} {viewYear}
              </span>
              <button type="button" onClick={nextMonth} style={pickerNavBtnStyle}>›</button>
            </div>
            <div style={{ height: 1, background: 'linear-gradient(90deg, transparent, #00808080, transparent)', marginBottom: 8 }} />
            {/* Weekday header */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 4 }}>
              {CAL_PICKER_WEEKDAYS.map((w, i) => (
                <div key={i} style={{
                  textAlign: 'center', fontSize: 10, fontWeight: 800,
                  color: i === 0 ? '#dc2626' : '#475569', padding: '2px 0',
                }}>{w}</div>
              ))}
            </div>
            {/* Day grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
              {cells.map((day, i) => {
                if (day === null) return <div key={`e-${i}`} style={{ aspectRatio: '1.1' }} />;
                const ds = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const isToday = ds === todayStr;
                const isSelected = ds === value;
                const dow = (firstDay + day - 1) % 7;
                const isSunday = dow === 0;
                return (
                  <button
                    key={ds}
                    type="button"
                    onClick={() => handleDaySelect(day)}
                    style={{
                      aspectRatio: '1.1', borderRadius: 6, border: isSelected ? '2px solid #008080' : '1px solid #c8d8ea',
                      background: isSelected ? '#008080' : isToday ? '#00808015' : '#fff',
                      color: isSelected ? '#fff' : isSunday ? '#dc2626' : '#1a2e1a',
                      fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0,
                      boxShadow: isSelected ? '0 0 8px #00808040' : 'none',
                    }}
                  >{day}</button>
                );
              })}
            </div>
            {/* Quick actions */}
            <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="button" onClick={() => {
                setViewYear(today.getFullYear()); setViewMonth(today.getMonth());
                handleDaySelect(today.getDate(), today.getFullYear(), today.getMonth());
              }} style={{
                fontSize: 10, fontWeight: 700, color: '#fff', background: '#008080',
                border: 'none', borderRadius: 5, padding: '5px 8px', cursor: 'pointer',
              }}>Hôm nay</button>
              {value && (
                <button type="button" onClick={() => { onChange(''); setOpen(false); }} style={{
                  fontSize: 10, fontWeight: 700, color: '#dc2626', background: 'transparent',
                  border: '1px solid #dc262640', borderRadius: 5, padding: '5px 8px', cursor: 'pointer',
                }}>Xóa ngày</button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
const pickerNavBtnStyle: React.CSSProperties = {
  width: 26, height: 26, borderRadius: 5, border: '1px solid #c8d8ea',
  background: '#f0fdfa', color: '#0d4d4d', fontSize: 16, fontWeight: 800,
  cursor: 'pointer', padding: 0, lineHeight: 1, display: 'flex',
  alignItems: 'center', justifyContent: 'center',
};

// AD short-name → full name mapping (DB stores short names, display full names)
const AD_FULL_NAME_MAP: Record<string, string> = {
  'AD Uy': 'Trương Quốc Uy',
  'AD Trí': 'Lê Quang Trọng Trí',
  'AD Có': 'Nguyễn Văn Có',
  'AD Long': 'Nguyễn Thanh Long',
  'AD Trang': 'Đàm Thị Hương Trang',
  'AD Danh': 'Đặng Công Danh',
};
const resolveAdName = (adKey: string): string => AD_FULL_NAME_MAP[adKey] || adKey;

/* ================= UTILITIES ================= */
function num(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v).trim().replace(/\s/g, '').replace(/%/g, '');
  if (!s) return 0;
  const n = Number(s.replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? n : 0;
}
function fmt(n: number): string { return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0, roundingMode: 'halfEven' }).format(Math.round(n)); }
function fmtBig(v: number): string {
  if (v >= 1e9) return Math.round(v/1e9) + ' tỷ';
  if (v >= 1e6) return (v/1e6).toFixed(0) + ' tr';
  if (v >= 1e3) return (v/1e3).toFixed(0) + 'k';
  return v.toFixed(0);
}
function fmtTyTrong(v: number): string {
  if (!isFinite(v) || isNaN(v)) return '0%';
  if (Math.abs(v % 1) < 0.001) return fmt(Math.round(v)) + '%';
  return v.toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + '%';
}
function fmtShort(v: number): string {
  if (v >= 1e9) return Math.round(v/1e9) + ' tỷ';
  if (v >= 1e6) return (v/1e6).toFixed(0) + ' tr';
  if (v >= 1e3) return (v/1e3).toFixed(0) + 'k';
  return v.toFixed(0);
}
function progressColor(pct: number): string {
  const p = Math.max(0, Math.min(100, pct || 0));
  const hue = 0 + (120 * (p / 100));
  return `hsl(${hue}, 68%, 52%)`;
}
function progressTint(pct: number): string {
  const p = Math.max(0, Math.min(100, pct || 0));
  const hue = 120 * (p / 100);
  return `hsla(${hue}, 68%, 52%, .14)`;
}
/* 7-color gradient for circular progress: red → orange → yellow → lime → green → cyan → blue */
function circleColor(pct: number): string {
  const p = Math.max(0, Math.min(pct || 0, 150));
  if (p >= 100) return '#4ade80';
  if (p >= 85) return '#22d3ee';
  if (p >= 70) return '#34d399';
  if (p >= 55) return '#a3e635';
  if (p >= 40) return '#facc15';
  if (p >= 25) return '#fb923c';
  return '#f87171';
}
/* SVG circle stroke-dasharray helper: returns { dasharray, dashoffset } for a circle of given radius at given pct */
function circleStroke(radius: number, pct: number) {
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(pct || 0, 150));
  const fill = (clampedPct / 100) * circumference;
  return { dasharray: circumference, dashoffset: circumference - fill };
}
function glowCls(pct: number): string { return pct >= 100 ? ' glow-full' : ''; }
function pctClass(pct: number): string { return pct >= 100 ? 'green' : pct >= 75 ? 'gold' : 'red'; }
// Mã quản trị KPI (icon khóa trên trang chính) — yêu cầu user 19/11/2026

// SHA của bản build đang chạy (Render/CI gắn lúc build qua scripts/inject-kpi-build-sha.js).
// Trang KPI so SHA này với /api/health → khác bản → tự reload đúng 1 lần (hết chuyện bản cũ).
const KPI_BUILD_SHA = (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_KPI_BUILD_SHA) || '';

// Viết tắt tên nhóm cho placeholder ảnh đại diện: "An Phúc" → "AP"
function grpAvatarInitials(name: string): string {
  const clean = (name || '').replace(/^Nh[òo]m\s+/i, '').trim();
  if (!clean) return '•';
  const parts = clean.split(/[\s\-]+/).filter(Boolean);
  if (parts.length === 1) return clean.slice(0, 2).toUpperCase();
  return ((parts[0][0] || '') + (parts[1][0] || '')).toUpperCase();
}

function normKey(v: string): string {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g,'D').replace(/đ/g,'d').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function getMonthFromDate(d: string | null | undefined): string {
  if (!d) return '';
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '';
    return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
  } catch { return ''; }
}
function getMonthNum(d: string | null | undefined): number {
  if (!d) return 0;
  try { const dt = new Date(d); return isNaN(dt.getTime()) ? 0 : dt.getMonth() + 1; } catch { return 0; }
}
// Tạm thu Sheet 4 thuộc tháng đồng bộ; nguồn khác dùng Ngày PH, fallback Ngày HL.
function getDoanhSoMonth(c: { issueDate: string | null; effectiveDate: string | null; nguonDuLieu?: string | null }): Date {
  const sourceMonth = String(c.nguonDuLieu || '').match(/^NMC_(?:TAMTHU|DOANHSO):(\d{4})-(\d{2})(?:\||$)/);
  if (sourceMonth) return new Date(Number(sourceMonth[1]), Number(sourceMonth[2]) - 1, 1);
  const issueD = c.issueDate ? new Date(c.issueDate) : null;
  if (issueD && !isNaN(issueD.getTime())) return issueD;
  return c.effectiveDate ? new Date(c.effectiveDate) : new Date(NaN);
}
// Format currency in compact form (trđ, tỷ)
function formatKpiCurrency(amount: number): string {
  if (amount >= 1_000_000_000) return `${Math.round(amount / 1_000_000_000)} tỷ`;
  if (amount >= 1_000_000) return `${Math.round(amount / 1_000_000)} trđ`;
  if (amount >= 1_000) return `${Math.round(amount / 1_000)} ngàn`;
  return amount.toFixed(0);
}
// Period-to-months mapping — same as quan-ly page
function getPeriodMonths(period: string): number[] {
  if (period === 'carryover') return [];
  if (period.startsWith('month-')) return [parseInt(period.split('-')[1])];
  if (period === 'q1') return [1,2,3];
  if (period === 'q2') return [4,5,6];
  if (period === 'q3') return [7,8,9];
  if (period === 'q4') return [10,11,12];
  if (period === 'h1') return [1,2,3,4,5,6];
  if (period === 'h2') return [7,8,9,10,11,12];
  if (period === 'year') return [1,2,3,4,5,6,7,8,9,10,11,12];
  return [1,2,3,4,5,6,7,8,9,10,11,12];
}
function getPeriodLabel(period: string): string {
  if (period === 'carryover') {
    const currentMonth = Number(bangkokMonth().slice(5));
    return `HĐ tồn tháng ${currentMonth === 1 ? 12 : currentMonth - 1}`;
  }
  if (period.startsWith('month-')) return `T${period.split('-')[1]}`;
  if (period.startsWith('q')) return period.replace('q', 'Q').toUpperCase();
  if (period === 'h1') return 'H1';
  if (period === 'h2') return 'H2';
  if (period === 'year') return 'Cả năm';
  return period;
}

// Popup bảng chi tiết phải dùng đúng phạm vi kỳ đang xem trên màn hình mở nó.
// Giữ mapping riêng cho bộ nút T1..T12 / 6T / Q1..Q4 / Năm của màn chi tiết.
function getDetailPeriodMonths(period: string): number[] {
  if (period === 'H1') return [1, 2, 3, 4, 5, 6];
  if (period === 'Q1') return [1, 2, 3];
  if (period === 'Q2') return [4, 5, 6];
  if (period === 'Q3') return [7, 8, 9];
  if (period === 'Q4') return [10, 11, 12];
  if (period === 'Y') return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const month = parseInt(period, 10);
  return month >= 1 && month <= 12 ? [month] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
}

function getDetailPeriodLabel(period: string): string {
  if (period === 'H1') return '6T đầu';
  if (period === 'Y') return 'Cả năm';
  if (period.startsWith('Q')) return period;
  const month = parseInt(period, 10);
  return month >= 1 && month <= 12 ? `T${month}` : 'Cả năm';
}

/* ================= ANIMATION HOOKS ================= */
function useAnimateValue(ref: React.RefObject<HTMLElement | null>, end: number, dur = 900) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let st: number | null = null;
    let raf: number;
    const step = (ts: number) => {
      if (!st) st = ts;
      const p = Math.min((ts - st) / dur, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.floor(end * ease));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ref, end, dur]);
}

function useAnimatePct(ref: React.RefObject<HTMLElement | null>, target: number, dur = 900, dec = 0) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let st: number | null = null;
    let raf: number;
    const step = (ts: number) => {
      if (!st) st = ts;
      const p = Math.min((ts - st) / dur, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * ease).toFixed(dec) + '%';
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ref, target, dur, dec]);
}

/* ================= ANIMATED NUMBER COMPONENT ================= */
function AnimNum({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useAnimateValue(ref, value);
  return <span ref={ref} className={className}>0</span>;
}
function AnimPct({ value, dec = 0, className }: { value: number; dec?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useAnimatePct(ref, value, 900, dec);
  return <span ref={ref} className={className}>0%</span>;
}

/* ================= MAIN COMPONENT =================
   `standalone` = true  → KPI tách (route /kpi-standalone): dành cho END-USER
     - Không có nút back về main app
     - Không có admin features (sync button, admin auth)
     - Iframe overlay không có "Mở tab mới" (user không được mở /quan-ly trực tiếp)
   `standalone` = false (default) → KPI0 (route /kpi): dành cho ADMIN
     - Có nút back về main app (`/`) LUÔN hiển thị
     - Có admin features khi đã login
     - Iframe overlay có "Mở tab mới"
*/

// Bố cục vị trí trang trí cũ của banca-imgs-wall (không còn dùng để chia hàng hiện tại).
// Mỗi entry: { left%, top%, size px, zIndex }
// Bố trí so le, to nhỏ ngẫu hứng, không trùng lặp quá nhiều.
const BANCA_IMG_POSITIONS: Array<{ left: number; top: number; size: number; z: number }> = [
  // Ngôi sao Bạch Kim — hạng cao nhất
  { left: 7, top: 20, size: 66, z: 3 }, { left: 22, top: 31, size: 54, z: 2 }, { left: 38, top: 18, size: 74, z: 4 }, { left: 55, top: 32, size: 58, z: 3 }, { left: 72, top: 19, size: 50, z: 2 }, { left: 88, top: 31, size: 62, z: 3 }, { left: 14, top: 45, size: 56, z: 3 }, { left: 46, top: 46, size: 66, z: 4 },
  // Ngôi sao Vàng — hạng kế tiếp
  { left: 67, top: 66, size: 52, z: 2 }, { left: 84, top: 74, size: 64, z: 3 }, { left: 7, top: 72, size: 54, z: 2 }, { left: 24, top: 84, size: 60, z: 3 }, { left: 43, top: 70, size: 54, z: 2 }, { left: 58, top: 84, size: 64, z: 4 }, { left: 88, top: 88, size: 54, z: 3 },
];

// Thêm 5 ô Bạch Kim (24-28), 5 ô Vàng (29-33); giữ nguyên mã ảnh 01-23.
const HONOUR_PLATINUM_SLOTS = [0, 1, 22, 23, 24, 25, 26, 27];
const HONOUR_GOLD_SLOTS = [...Array.from({ length: 20 }, (_, i) => i + 2), ...Array.from({ length: 5 }, (_, i) => i + 28)];
const HONOUR_DEFAULT_ORDER = [...HONOUR_PLATINUM_SLOTS, ...HONOUR_GOLD_SLOTS];
const HONOUR_PLATINUM_COUNT = HONOUR_PLATINUM_SLOTS.length;
const HONOUR_ORDER_SETTING_KEY = 'kpi-banca-order-v1';
const DAILY_NEWS_MARKED_EVENTS_KEY = 'kpi-daily-news-calendar-events-v1';

function toDateKey(value: string | null | undefined): string {
  const text = String(value || '').trim();
  const dmy = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/);
  if (dmy) return `${dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]}-${String(Number(dmy[2])).padStart(2, '0')}-${String(Number(dmy[1])).padStart(2, '0')}`;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : '';
}
function getGoldHonourRows(indices: number[]): number[][] {
  const rows: number[][] = [];
  for (let i = 0; i < indices.length; i += 5) rows.push(indices.slice(i, i + 5));
  return rows;
}

function getVisibleHonourRows(
  indices: number[],
  tier: 'platinum' | 'gold',
  adminAuthed: boolean,
  bancaImages: Record<string, string>,
): number[][] {
  const fixedRows = getGoldHonourRows(indices);

  // Lọc ô trống sau khi đã chia dòng để ảnh không bị dồn sang dòng khác.
  // Mỗi dòng còn ảnh sẽ tự căn giữa; dòng không có ảnh được ẩn hoàn toàn.
  return fixedRows
    .map((row) => row.filter((imageIndex) => {
      const imageKey = `kpi-banca-img-${String(imageIndex + 1).padStart(2, '0')}`;
      return adminAuthed || Boolean(bancaImages[imageKey]);
    }))
    .filter((row) => row.length > 0);
}

export function KPIDashboard({ standalone = false }: { standalone?: boolean } = {}) {
  const router = useRouter();
  const [rawData, setRawData] = useState<{
    contracts: Contract[]; staff: Staff[]; revenue: Revenue[];
    leaders: LeaderInfo[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [view, setView] = useState<'main' | 'detail' | 'calendar' | 'tamthu-detail'>('main');
  const [tamthuNhomFilter, setTamthuNhomFilter] = useState('');
  const [tamthuNameFilter, setTamthuNameFilter] = useState('');
  const [tamthuMonthKey, setTamthuMonthKey] = useState(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`; });
  const [tamthuMonthPopupOpen, setTamthuMonthPopupOpen] = useState(false);
  const [tamthuAvailableMonths, setTamthuAvailableMonths] = useState<string[]>([]);
  const [tamthuDetailRows, setTamthuDetailRows] = useState<TamthuDetailRow[]>([]);
  const [tamthuDetailLoading, setTamthuDetailLoading] = useState(false);
  const tamthuDetailRowsRef = useRef<TamthuDetailRow[]>([]);
  const tamthuDetailFetchedAtRef = useRef(0);
  const tamthuDetailRequestRef = useRef<Promise<TamthuDetailRow[]> | null>(null);
  // ===== KPI EMBEDDED SHEET =====
  // Khi user bấm 1 trong 3 nút (Thi đua / Chính sách / CLB Sao Việt) — nội dung
  // sẽ được mở NGAY TRONG KPI app bằng iframe overlay đến /quan-ly?sheet=xxx&from=kpi.
  // /quan-ly đã có logic ẩn sidebar + nút Cài đặt khi from=kpi → user chỉ xem đúng sheet đó.
  // State default 'home' để tránh hydration mismatch (SSR cũng render 'home').
  const [kpiSheet, setKpiSheet] = useState<'home' | 'saoviet' | 'report' | 'clb-saoviet' | 'cskk-2026' | 'link'>('home');
  const [kpiLinkUrl, setKpiLinkUrl] = useState('');
  const [kpiLinkTitle, setKpiLinkTitle] = useState('Liên kết');
  // Cache-buster timestamp — mỗi lần mở sheet sẽ sinh timestamp mới để iframe
  // luôn fetch HTML mới nhất, tránh bị SW cache hoặc HTTP cache serving stale content.
  const kpiIframeRef = useRef<HTMLIFrameElement>(null);
  const [kpiEmbeddedCanGoBack, setKpiEmbeddedCanGoBack] = useState(false);
  const [kpiEmbedLoading, setKpiEmbedLoading] = useState(false);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    if (kpiSheet !== 'home') document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [kpiSheet]);
  // Giữ mốc thời điểm mở sheet để tương thích bộ kiểm tra build cũ;
  // việc tắt loading thực tế do tín hiệu embedded-ready quyết định.
  const kpiEmbedStartedAtRef = useRef(0);

  // KPI tách hoạt động như một app độc lập: mỗi màn hình nhúng có một history entry riêng.
  const openKpiSheet = useCallback((sheet: 'saoviet' | 'report' | 'clb-saoviet' | 'cskk-2026') => {
    setKpiEmbeddedCanGoBack(false);
    setKpiEmbedLoading(true);
    kpiEmbedStartedAtRef.current = Date.now();
    setKpiSheet(sheet);
    if (typeof window !== 'undefined') {
      window.history.pushState({ ...(window.history.state || {}), nmcKpiSheet: sheet }, '', window.location.href);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const closeKpiSheet = useCallback(() => {
    if (kpiEmbeddedCanGoBack) {
      kpiIframeRef.current?.contentWindow?.postMessage({ type: 'nmc:kpi-embedded-back' }, '*');
      return;
    }
    if (typeof window !== 'undefined' && window.history.state?.nmcKpiSheet) {
      window.history.back();
      return;
    }
    setKpiEmbedLoading(false);
    setKpiSheet('home');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [kpiEmbeddedCanGoBack]);

  // Ưu tiên tín hiệu hoàn tất từ /quan-ly; có timeout dự phòng để iframe
  // không bị che vô thời hạn nếu Render khởi động chậm hoặc tín hiệu bị lỡ.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleEmbeddedReady = (event: MessageEvent) => {
      if (event.source !== kpiIframeRef.current?.contentWindow) return;
      if (event.data?.type !== 'nmc:kpi-embedded-ready') return;
      if (kpiSheet === 'link' || event.data?.sheet !== kpiSheet) return;
      setKpiEmbedLoading(false);
    };
    window.addEventListener('message', handleEmbeddedReady);
    return () => window.removeEventListener('message', handleEmbeddedReady);
  }, [kpiSheet]);

  // Phản hồi tải chậm: báo rõ trạng thái sau 8 giây, không để người dùng
  // tưởng app đứng. Timeout 60 giây vẫn là giới hạn tránh lớp che vô hạn.
  const [kpiEmbedSlow, setKpiEmbedSlow] = useState(false);
  useEffect(() => {
    if (kpiSheet === 'home' || !kpiEmbedLoading) {
      setKpiEmbedSlow(false);
      return;
    }
    const slowId = window.setTimeout(() => setKpiEmbedSlow(true), 8000);
    // Không giữ iframe ẩn vô thời hạn nếu child app preload bị kẹt hoặc
    // không gửi ready message. Sau 15s mở nội dung để người dùng thấy trạng thái
    // thực tế (lỗi/API/loading bên trong) thay vì chỉ một spinner che toàn trang.
    const timeoutId = window.setTimeout(() => {
      setKpiEmbedLoading(false);
      setKpiEmbedSlow(false);
    }, 15000);
    return () => {
      window.clearTimeout(slowId);
      window.clearTimeout(timeoutId);
    };
  }, [kpiSheet, kpiEmbedLoading]);

  // ===== CUỘN LÊN ĐẦU TRANG KHI CHUYỂN MÀN HÌNH (yêu cầu 21/11/2026) =====
  // Gom về MỘT chỗ duy nhất: view (main/detail/calendar/tamthu/...) hoặc sheet nhúng
  // (Thi đua / Chính sách / CLB Sao Việt) thay đổi → trang PHẢI ở vị trí đầu.
  // Chạy lại sau khi React render xong (rAF + timeout) để điện thoại không kịp
  // phục hồi vị trí cuộn cũ — không phụ thuộc từng nút bấm nữa.
  useEffect(() => {
    const scrollToTop = () => {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      } catch {
        window.scrollTo(0, 0);
      }
    };
    scrollToTop();
    const raf = requestAnimationFrame(() => { scrollToTop(); requestAnimationFrame(scrollToTop); });
    const timer = setTimeout(scrollToTop, 180);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [view, kpiSheet]);

  // ===== TỰ CẬP NHẬT BẢN MỚI (dứt điểm chuyện người dùng kẹt ở bản cũ) =====
  // Định kỳ (90s + khi quay lại app) so SHA bản ĐANG CHẠY với /api/health.
  // Khác bản → tự reload đúng 1 lần/phiên trình duyệt (guard sessionStorage).
  useEffect(() => {
    if (!KPI_BUILD_SHA) return;
    let stopped = false;
    const checkBuild = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok || stopped) return;
        const data = await res.json().catch(() => null);
        const remoteBuild = typeof data?.build === 'string' ? data.build : '';
        if (!remoteBuild || remoteBuild === KPI_BUILD_SHA) return;
        const guardKey = `nmc-kpi-reloaded-${remoteBuild}`;
        if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(guardKey)) {
          sessionStorage.setItem(guardKey, '1');
          window.location.reload();
        }
      } catch { /* offline — kiểm lần sau */ }
    };
    void checkBuild();
    const interval = setInterval(() => { void checkBuild(); }, 90000);
    const onVisible = () => { if (document.visibilityState === 'visible') void checkBuild(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => { stopped = true; clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
  }, []);

  useEffect(() => {
    const handleEmbeddedNavigation = (event: MessageEvent) => {
      if (event.source !== kpiIframeRef.current?.contentWindow) return;
      if (event.data?.type !== 'nmc:kpi-embedded-navigation') return;
      setKpiEmbeddedCanGoBack(event.data.canGoBack === true);
    };
    window.addEventListener('message', handleEmbeddedNavigation);
    return () => window.removeEventListener('message', handleEmbeddedNavigation);
  }, []);
  const [selectedKy, setSelectedKy] = useState('');
  const [kyDropdownOpen, setKyDropdownOpen] = useState(false);
  const [detailMonth, setDetailMonth] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [detailAdFilter, setDetailAdFilter] = useState<string>('all'); // AD filter for detail view
  const [detailAdDropdownOpen, setDetailAdDropdownOpen] = useState(false);
  const [detailExporting, setDetailExporting] = useState(false);
  // nmc-kpi-calendar-rooms-v4
  const [calMonth, setCalMonth] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [calScope, setCalScope] = useState<string>('Công ty');
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [dailyNewsMarkedEventIds, setDailyNewsMarkedEventIds] = useState<number[]>([]);
  const calendarEventsCacheRef = useRef<Map<string, CalendarEvent[]>>(new Map());
  const calendarRequestRef = useRef<Map<string, Promise<CalendarEvent[]>>>(new Map());
  const calMonthRef = useRef(calMonth);
  useEffect(() => { calMonthRef.current = calMonth; }, [calMonth]);
  // Calendar edit popup state (settings button locked with password)
  const [calAuthed, setCalAuthed] = useState(false);
  const [calAuthScope, setCalAuthScope] = useState<string | null>(null);
  const [calPwdOpen, setCalPwdOpen] = useState(false);
  const [calPwdInput, setCalPwdInput] = useState('');

  // ===== ADMIN AUTH =====
  // Admin login/logout NẰM Ở giao diện chính ứng dụng (/src/app/page.tsx).
  // Trang /kpi KHÔNG có nút admin riêng — user phải đăng nhập Admin ở trang chính.
  // Trạng thái đăng nhập chia sẻ qua sessionStorage('kpi_admin_authed').
  const [adminAuthed, setAdminAuthed] = useState(false);

  // On mount: check sessionStorage for existing admin auth
  // Đồng thời clear flag `kpi_embed` — cờ này chỉ được set khi user bấm link
  // từ KPI sang /quan-ly. Khi user đang ở KPI → không còn trong chế độ embed.
  // Nếu standalone=true (KPI tách) → set flag `kpi_standalone` để /quan-ly biết
  // mà quay về /kpi-standalone thay vì /kpi khi bấm nút "Trở về".
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('kpi_embed');
        if (standalone) {
          sessionStorage.setItem('kpi_standalone', '1');
        } else {
          sessionStorage.removeItem('kpi_standalone');
        }
        if (sessionStorage.getItem('kpi_admin_authed') === '1') {
          setAdminAuthed(true);
        }
      }
    } catch {}
  }, [standalone]);

  // Browser/mobile back đóng màn hình đang nhúng trước, thay vì thoát khỏi KPI.
  useEffect(() => {
    const handlePopState = () => {
      setKpiSheet('home');
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Lắng nghe thay đổi sessionStorage từ trang khác (khi user đăng nhập/đăng xuất ở /)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'kpi_admin_authed') {
        setAdminAuthed(e.newValue === '1');
      }
    };
    window.addEventListener('storage', onStorage);
    // Poll mỗi 800ms — sessionStorage không trigger storage event trong cùng tab
    const poll = setInterval(() => {
      try {
        const v = sessionStorage.getItem('kpi_admin_authed') === '1';
        setAdminAuthed(prev => prev !== v ? v : prev);
      } catch {}
    }, 800);
    return () => { window.removeEventListener('storage', onStorage); clearInterval(poll); };
  }, []);

  const [calPwdError, setCalPwdError] = useState(false);
  const [calEditOpen, setCalEditOpen] = useState(false);
  const [calEditForm, setCalEditForm] = useState<{ id: number | null; date: string; title: string; owners: string[]; ownerCustom: string }>({ id: null, date: '', title: '', owners: [], ownerCustom: '' });
  const [calEditSaving, setCalEditSaving] = useState(false);

  // ===== TIẾN ĐỘ KHU VỰC COLLAPSE =====
  // User request: cho phép thu gọn toàn bộ region từ "TIẾN ĐỘ KHU VỰC" đến hết card BANCA.
  // Click vào chữ "TIẾN ĐỘ KHU VỰC" để toggle.
  // Mặc định ẨN khi mở app (user request 2026-07-20).
  const [khuVucCollapsed, setKhuVucCollapsed] = useState(true);
  const [regionLockOpen, setRegionLockOpen] = useState(false);
  const [regionLockCode, setRegionLockCode] = useState('');
  const [regionLockError, setRegionLockError] = useState(false);
  const requestKhuVucToggle = useCallback(() => {
    if (!khuVucCollapsed) {
      setKhuVucCollapsed(true);
      return;
    }
    setRegionLockCode('');
    setRegionLockError(false);
    setRegionLockOpen(true);
  }, [khuVucCollapsed]);
  const unlockKhuVuc = useCallback(() => {
    if (regionLockCode === '6789') {
      setKhuVucCollapsed(false);
      setRegionLockOpen(false);
      setRegionLockCode('');
      setRegionLockError(false);
      return;
    }
    setRegionLockError(true);
  }, [regionLockCode]);

  // ===== VINH DANH (8 Bạch Kim + 25 Hạng Vàng) =====
  // Thứ tự vị trí tách khỏi mã ảnh, không di chuyển binary/hồ sơ.
  const BANCA_IMG_COUNT = HONOUR_DEFAULT_ORDER.length;
  const [honourOrder, setHonourOrder] = useState<number[]>(HONOUR_DEFAULT_ORDER);
  const [honourOrderSaving, setHonourOrderSaving] = useState(false);
  const [bancaMoveTargetPosition, setBancaMoveTargetPosition] = useState('');
  const [bancaImages, setBancaImages] = useState<Record<string, string>>({}); // key -> cacheable image URL
  const [bancaImgUploading, setBancaImgUploading] = useState<string | null>(null);
  const [bancaImgAdminOpen, setBancaImgAdminOpen] = useState(false);
  const [bancaAdminSelectedKey, setBancaAdminSelectedKey] = useState<string | null>(null);
  const [bancaProfileOpenKey, setBancaProfileOpenKey] = useState<string | null>(null);
  const [bancaProfileSaving, setBancaProfileSaving] = useState(false);
  const [bancaProfileSavedKey, setBancaProfileSavedKey] = useState<string | null>(null);
  const [bancaProfiles, setBancaProfiles] = useState<Record<string, { name: string; title: string; note: string }>>({});
  const [honourLoading, setHonourLoading] = useState(true);

  // A single lightweight manifest guarantees that viewers receive every honour image
  // without downloading each binary once for checking and once again for display.
  useEffect(() => {
    let cancelled = false;
    const loadBancaImages = async () => {
      try {
        const res = await fetch('/api/poster-image?prefix=kpi-banca-img-', { cache: 'no-store' });
        const data = res.ok ? await res.json() : { items: [] };
        const imgs: Record<string, string> = {};
        for (const item of data.items || []) {
          if (item?.key) imgs[item.key] = `/api/poster-image/${encodeURIComponent(item.key)}?v=${item.updatedAt || 0}`;
        }
        if (!cancelled) setBancaImages(imgs);
      } catch {
        if (!cancelled) setBancaImages({});
      } finally {
        if (!cancelled) setHonourLoading(false);
      }
    };
    loadBancaImages();
    return () => { cancelled = true; };
  }, []);

  const uploadBancaImage = async (key: string, file: File) => {
    setBancaImgUploading(key);
    try {
      // Convert file → base64
      const dataBase64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/poster-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, dataBase64 }),
      });
      if (res.ok) {
        const data = await res.json();
        setBancaImages((prev) => ({ ...prev, [key]: `/api/poster-image/${encodeURIComponent(key)}?t=${Date.now()}` }));
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Lỗi upload: ${err.error || res.status}`);
      }
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`);
    } finally {
      setBancaImgUploading(null);
    }
  };

  const deleteBancaImage = async (key: string) => {
    if (!confirm('Xóa ảnh này?')) return;
    try {
      await fetch(`/api/poster-image?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
      setBancaImages((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (e: any) {
      alert(`Lỗi xóa: ${e?.message || e}`);
    }
  };

  // ===== QUẢN TRỊ KPI + ẢNH ĐẠI DIỆN NHÓM (yêu cầu 19/11/2026) =====
  // Icon khóa nhỏ trên trang chính → xác thực qua phiên quản trị server.
  // Đã mở khóa: hiện nút cài/xóa ảnh đại diện trên từng thẻ nhóm ở CHI TIẾT NHÓM.
  // Chưa mở khóa: các nút này ẩn hoàn toàn với người xem thường.
  const [kpiAdminAuthed, setKpiAdminAuthed] = useState(false);
  const [kpiAdminPromptOpen, setKpiAdminPromptOpen] = useState(false);
  const [kpiAdminPass, setKpiAdminPass] = useState('');
  const [kpiAdminError, setKpiAdminError] = useState(false);
  const [groupAvatars, setGroupAvatars] = useState<Record<string, string>>({});
  const [grpAvatarUploading, setGrpAvatarUploading] = useState<string | null>(null);
  const grpAvatarFileRef = useRef<HTMLInputElement>(null);
  const grpAvatarTargetRef = useRef<string>('');
  const [adAvatars, setAdAvatars] = useState<Record<string, string>>({});
  const [adAvatarUploading, setAdAvatarUploading] = useState<string | null>(null);
  const adAvatarFileRef = useRef<HTMLInputElement>(null);
  const adAvatarTargetRef = useRef<string>('');

  // Khôi phục phiên quản trị từ cookie HttpOnly do server cấp.
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then((result: { authenticated?: boolean } | null) => {
        if (!cancelled && result?.authenticated) {
          setAdminAuthed(true);
          setKpiAdminAuthed(true);
          try { sessionStorage.setItem('kpi_admin_authed', '1'); } catch {}
        } else if (!cancelled) {
          setKpiAdminAuthed(false);
          try {
            sessionStorage.removeItem('nmc-kpi-admin');
            sessionStorage.removeItem('kpi_admin_authed');
          } catch {}
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Manifest ảnh đại diện AD — key: kpi-ad-img-<maAD>
  useEffect(() => {
    let cancelled = false;
    const loadAdAvatars = async () => {
      try {
        const res = await fetch('/api/poster-image?prefix=kpi-ad-img-', { cache: 'no-store' });
        const data = res.ok ? await res.json() : { items: [] };
        const imgs: Record<string, string> = {};
        for (const item of data.items || []) {
          if (item?.key) {
            const id = String(item.key).replace('kpi-ad-img-', '');
            imgs[id] = `/api/poster-image/${encodeURIComponent(item.key)}?v=${item.updatedAt || 0}`;
          }
        }
        if (!cancelled) setAdAvatars(imgs);
      } catch {
        if (!cancelled) setAdAvatars({});
      }
    };
    loadAdAvatars();
    return () => { cancelled = true; };
  }, []);

  const unlockKpiAdmin = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password: kpiAdminPass }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.authenticated) {
        setAdminAuthed(true);
        window.dispatchEvent(new Event('nmc-admin-session-changed'));
        setKpiAdminAuthed(true);
        try { sessionStorage.setItem('kpi_admin_authed', '1'); } catch {}
        setKpiAdminPromptOpen(false);
        setKpiAdminPass('');
        setKpiAdminError(false);
        return;
      }
      setKpiAdminError(true);
    } catch {
      setKpiAdminError(true);
    }
  }, [kpiAdminPass]);

  const lockKpiAdmin = useCallback(async () => {
    try {
      await fetch('/api/admin/session', { method: 'DELETE', credentials: 'same-origin' });
    } catch {}
    setAdminAuthed(false);
    window.dispatchEvent(new Event('nmc-admin-session-changed'));
    setKpiAdminAuthed(false);
    try {
      sessionStorage.removeItem('kpi_admin_authed');
      sessionStorage.removeItem('nmc-kpi-admin');
    } catch {}
  }, []);

  // Manifest ảnh đại diện nhóm — key: kpi-nhom-img-<maBanNhom>
  useEffect(() => {
    let cancelled = false;
    const loadGroupAvatars = async () => {
      try {
        const res = await fetch('/api/poster-image?prefix=kpi-nhom-img-', { cache: 'no-store' });
        const data = res.ok ? await res.json() : { items: [] };
        const imgs: Record<string, string> = {};
        for (const item of data.items || []) {
          if (item?.key) imgs[String(item.key).replace('kpi-nhom-img-', '')] = `/api/poster-image/${encodeURIComponent(item.key)}?v=${item.updatedAt || 0}`;
        }
        if (!cancelled) setGroupAvatars(imgs);
      } catch {
        if (!cancelled) setGroupAvatars({});
      }
    };
    loadGroupAvatars();
    return () => { cancelled = true; };
  }, []);

  // Nén ảnh về ô vuông 256px (JPEG ~0.82) trước khi upload — avatar tròn nhỏ, gọn DB
  const compressGroupAvatar = async (file: File): Promise<string> => {
    const dataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) { resolve(dataUrl); return; }
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const uploadGroupAvatar = async (maBanNhom: string, file: File) => {
    const key = `kpi-nhom-img-${maBanNhom}`;
    setGrpAvatarUploading(maBanNhom);
    try {
      const dataBase64 = await compressGroupAvatar(file);
      const res = await fetch('/api/poster-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, dataBase64 }),
      });
      if (res.ok) {
        setGroupAvatars((prev) => ({ ...prev, [maBanNhom]: `/api/poster-image/${encodeURIComponent(key)}?t=${Date.now()}` }));
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Lỗi upload ảnh nhóm: ${err.error || res.status}`);
      }
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`);
    } finally {
      setGrpAvatarUploading(null);
    }
  };

  const deleteGroupAvatar = async (maBanNhom: string) => {
    if (!confirm('Xóa ảnh đại diện nhóm này?')) return;
    const key = `kpi-nhom-img-${maBanNhom}`;
    try {
      await fetch(`/api/poster-image?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
      setGroupAvatars((prev) => {
        const next = { ...prev };
        delete next[maBanNhom];
        return next;
      });
    } catch (e: any) {
      alert(`Lỗi xóa: ${e?.message || e}`);
    }
  };

  const uploadAdAvatar = async (adId: string, file: File) => {
    const key = `kpi-ad-img-${adId}`;
    setAdAvatarUploading(adId);
    try {
      const dataBase64 = await compressGroupAvatar(file);
      const res = await fetch('/api/poster-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, dataBase64 }),
      });
      if (res.ok) {
        setAdAvatars((prev) => ({ ...prev, [adId]: `/api/poster-image/${encodeURIComponent(key)}?t=${Date.now()}` }));
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Lỗi upload ảnh AD: ${err.error || res.status}`);
      }
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`);
    } finally {
      setAdAvatarUploading(null);
    }
  };

  const deleteAdAvatar = async (adId: string) => {
    if (!confirm('Xóa ảnh đại diện AD này?')) return;
    const key = `kpi-ad-img-${adId}`;
    try {
      await fetch(`/api/poster-image?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
      setAdAvatars((prev) => {
        const next = { ...prev };
        delete next[adId];
        return next;
      });
    } catch (e: any) {
      alert(`Lỗi xóa: ${e?.message || e}`);
    }
  };

  // ===== KPI TARGET REGISTRATION (Đăng ký mục tiêu tháng) =====
  // User request: button "ĐĂNG KÝ MỤC TIÊU THÁNG (hiện tại)" → popup 2 lựa chọn:
  //   1. Trưởng nhóm → popup form: chọn nhóm + auto-fill tên TN + AFYP triệu + Lượt HĐ + confirm
  //   2. Tiền trưởng nhóm → popup form: nhập tay tên + mã + AFYP triệu + Lượt HĐ + confirm
  // Sau khi đăng ký → hiển thị trong trang "Danh sách đăng ký mục tiêu tháng" (1 nút mới trong 5 nút nav).
  const [targetRegOpen, setTargetRegOpen] = useState(false); // popup level 1: chọn TN / TTN
  const [targetRegRole, setTargetRegRole] = useState<'tn' | 'ttn' | null>(null); // level 2
  const [targetRegistrationLockedNotice, setTargetRegistrationLockedNotice] = useState(false);
  // Level 2 form state
  const [targetRegForm, setTargetRegForm] = useState<{
    nhom: string; maNhom: string; agentCode: string; agentName: string; position: string;
    afypTrieu: string; luotHD: string; note: string;
  }>({ nhom: '', maNhom: '', agentCode: '', agentName: '', position: '', afypTrieu: '', luotHD: '', note: '' });
  const [targetRegSaving, setTargetRegSaving] = useState(false);
  const [targetRegGroupPickerOpen, setTargetRegGroupPickerOpen] = useState(false);
  const [targetRegLeaderTrack, setTargetRegLeaderTrack] = useState<'ktm' | 'tuyenDung'>('ktm');
  const [targetRegSelectedTargets, setTargetRegSelectedTargets] = useState<string[]>([]);

  const targetRegPersonalTargets = [
    { id: 'personal-550', label: 'FYP 550 triệu - 01 vé Hạng Vàng', afyp: 550000000, luotHD: 0 },
    { id: 'personal-900', label: 'FYP 900 triệu - 01 vé Hạng Bạch Kim', afyp: 900000000, luotHD: 0 },
    { id: 'personal-1400', label: 'FYP 1,4 tỷ - 02 vé Hạng Bạch Kim', afyp: 1400000000, luotHD: 0 },
    { id: 'personal-1600', label: 'FYP 1,6 tỷ - 01 vé Hạng Kim Cương', afyp: 1600000000, luotHD: 0 },
    { id: 'personal-3000', label: 'FYP 3 tỷ - 02 vé Hạng Kim Cương', afyp: 3000000000, luotHD: 0 },
  ];
  const targetRegLeaderTargets = {
    ktm: [
      { id: 'ktm-6500', label: 'FYP 6,5 tỷ - Hạng Vàng', afyp: 6500000000, luotHD: 0 },
      { id: 'ktm-8500', label: 'FYP 8,5 tỷ - Hạng Bạch Kim 01 vé', afyp: 8500000000, luotHD: 0 },
      { id: 'ktm-13000', label: 'FYP 13 tỷ - Hạng Bạch Kim 02 vé', afyp: 13000000000, luotHD: 0 },
      { id: 'ktm-15000', label: 'FYP 15 tỷ - Hạng Kim Cương 01 vé', afyp: 15000000000, luotHD: 0 },
      { id: 'ktm-24000', label: 'FYP 24 tỷ - Hạng Kim Cương 02 vé', afyp: 24000000000, luotHD: 0 },
    ],
    tuyenDung: [
      { id: 'td-500', label: 'FYP TVW mới 500 triệu', afyp: 500000000, luotHD: 0 },
      { id: 'td-1200', label: 'FYP TVW mới 1,2 tỷ', afyp: 1200000000, luotHD: 0 },
      { id: 'td-8', label: 'Số TV mới đạt chuẩn 8 TVV', afyp: 0, luotHD: 8 },
      { id: 'td-12', label: 'Số TV mới đạt chuẩn 12 TVV', afyp: 0, luotHD: 12 },
    ],
  };
  const activeTargetRegTargets = targetRegRole === 'tn'
    ? targetRegLeaderTargets[targetRegLeaderTrack]
    : targetRegPersonalTargets;

  const closeTargetReg = () => {
    setTargetRegOpen(false);
    setTargetRegRole(null);
    setTargetRegGroupPickerOpen(false);
    setTargetRegSelectedTargets([]);
    setTargetRegLeaderTrack('ktm');
    setTargetRegForm({ nhom: '', maNhom: '', agentCode: '', agentName: '', position: '', afypTrieu: '', luotHD: '', note: '' });
  };

  const showTargetRegistrationLockedNotice = useCallback(() => {
    setTargetRegistrationLockedNotice(true);
    window.setTimeout(() => setTargetRegistrationLockedNotice(false), 2800);
  }, []);

  const openTargetRegistration = () => {
    if (!targetRegistrationOpen) {
      showTargetRegistrationLockedNotice();
      return;
    }
    setTargetRegOpen(true);
  };

  // When user picks "Trưởng nhóm" → reset form để nhập
  // When user picks nhóm trong dropdown → auto-fill TN info từ leadersList
  const selectTargetRegNhom = (maNhom: string) => {
    const leader = (rawData?.leaders || []).find((l: LeaderInfo) => l.maNhom === maNhom);
    setTargetRegForm((prev) => ({
      ...prev,
      nhom: leader?.nhom || '',
      maNhom,
      ...(targetRegRole === 'tn' ? {
        agentCode: leader?.agentCode || '',
        agentName: leader?.agentName || '',
        position: leader?.position || 'Trưởng nhóm',
      } : {}),
    }));
  };

  const submitTargetReg = async () => {
    if (!targetRegistrationOpen) {
      showTargetRegistrationLockedNotice();
      closeTargetReg();
      return;
    }
    if (!targetRegRole) return;
    const selectedTargets = activeTargetRegTargets.filter((target) => targetRegSelectedTargets.includes(target.id));
    const selectedAfyp = selectedTargets.reduce((max, target) => Math.max(max, target.afyp), 0);
    const selectedLuotHD = selectedTargets.reduce((max, target) => Math.max(max, target.luotHD), 0);
    const afypTrieu = selectedTargets.length ? selectedAfyp / 1000000 : (targetRegForm.afypTrieu.trim() ? parseFloat(targetRegForm.afypTrieu) : 0);
    const luotHD = selectedTargets.length ? selectedLuotHD : (targetRegForm.luotHD.trim() ? parseFloat(targetRegForm.luotHD) : 0);
    if (isNaN(afypTrieu) || afypTrieu < 0 || isNaN(luotHD) || luotHD < 0) {
      alert('Mục tiêu cần là số không âm.');
      return;
    }
    if (afypTrieu <= 0 && luotHD <= 0) {
      alert('Vui lòng đăng ký ít nhất một mục tiêu: AFYP hoặc Lượt HĐ.');
      return;
    }
    if (targetRegRole === 'tn' && !targetRegForm.maNhom) {
      alert('Vui lòng chọn nhóm');
      return;
    }
    if (targetRegRole === 'ttn' && (!targetRegForm.agentName || !targetRegForm.agentCode)) {
      alert('Vui lòng nhập họ tên và mã số');
      return;
    }
    setTargetRegSaving(true);
    try {
      const res = await fetch('/api/kpi-target-registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: ACTIVE_TARGET_MONTH,
          role: targetRegRole,
          nhom: targetRegForm.nhom,
          maNhom: targetRegForm.maNhom,
          agentCode: targetRegForm.agentCode,
          agentName: targetRegForm.agentName,
          position: targetRegRole === 'tn' ? 'Trưởng nhóm' : 'Tiền trưởng nhóm',
          afypTarget: afypTrieu * 1_000_000, // triệu → VND
          luotHDTarget: luotHD,
          note: targetRegForm.note,
        }),
      });
      if (res.ok) {
        closeTargetReg();
        // Reload list view nếu đang mở
        setTargetRegListT(Date.now());
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Lỗi lưu: ${err.error || res.status}`);
      }
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`);
    } finally {
      setTargetRegSaving(false);
    }
  };

  // ===== TARGET REGISTRATION LIST VIEW =====
  // User request: thêm 1 nút nav (sau 5 nút) → trang "Danh sách đăng ký mục tiêu tháng"
  // Hiển thị bảng: STT | Nhóm | Mã số | Họ tên | CV | AFYP | Lượt | Ghi chú
  // Chỉ admin được chỉnh sửa (delete); non-admin chỉ xem.
  const [targetRegListT, setTargetRegListT] = useState(0);
  const [targetRegList, setTargetRegList] = useState<any[]>([]);
  const [targetRegLoading, setTargetRegLoading] = useState(false);
  // Edit state (admin)
  const [targetRegEditId, setTargetRegEditId] = useState<string | null>(null);
  const [targetRegEditForm, setTargetRegEditForm] = useState<any>(null);

  const loadTargetRegList = useCallback(async () => {
    setTargetRegLoading(true);
    try {
      const res = await fetch(`/api/kpi-target-registrations?month=${ACTIVE_TARGET_MONTH}&_t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setTargetRegList(data);
      } else {
        setTargetRegList([]);
      }
    } catch {
      setTargetRegList([]);
    } finally {
      setTargetRegLoading(false);
    }
  }, []);

  // Load list when entering view
  useEffect(() => {
    if (view === 'target-reg-list') {
      loadTargetRegList();
    }
  }, [view, targetRegListT, loadTargetRegList]);

  const deleteTargetReg = async (id: string) => {
    if (!confirm('Xóa đăng ký này?')) return;
    try {
      await fetch(`/api/kpi-target-registrations/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setTargetRegListT(Date.now());
    } catch (e: any) {
      alert(`Lỗi xóa: ${e?.message || e}`);
    }
  };

  const saveTargetRegEdit = async () => {
    if (!targetRegEditId || !targetRegEditForm) return;
    setTargetRegSaving(true);
    try {
      const afypTrieu = parseFloat(targetRegEditForm.afypTrieu);
      const luotHD = parseFloat(targetRegEditForm.luotHD);
      if (isNaN(afypTrieu) || isNaN(luotHD)) {
        alert('AFYP và Lượt phải là số');
        return;
      }
      const res = await fetch(`/api/kpi-target-registrations/${encodeURIComponent(targetRegEditId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nhom: targetRegEditForm.nhom || '',
          agentCode: targetRegEditForm.agentCode || '',
          agentName: targetRegEditForm.agentName || '',
          position: targetRegEditForm.position || '',
          afypTarget: afypTrieu * 1_000_000,
          luotHDTarget: luotHD,
          note: targetRegEditForm.note || '',
        }),
      });
      if (res.ok) {
        setTargetRegEditId(null);
        setTargetRegEditForm(null);
        setTargetRegListT(Date.now());
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Lỗi lưu: ${err.error || res.status}`);
      }
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`);
    } finally {
      setTargetRegSaving(false);
    }
  };

  // ===== EXPORT TARGET REGISTRATIONS TO EXCEL (admin only) =====
  // User request: button trên target-reg-list view, chỉ admin thấy.
  // Export danh sách đăng ký tháng hiện tại ra file .xlsx với format:
  // STT | NHÓM | MÃ SỐ | HỌ TÊN | CV | AFYP (triệu) | LƯỢT | GHI CHÚ
  const exportTargetRegExcel = async () => {
    if (targetRegList.length === 0) {
      alert('Không có dữ liệu để export');
      return;
    }
    try {
      const XLSXModule = await import('xlsx-js-style');
      const XLSX = XLSXModule.default || XLSXModule;
      const monthLabel = `Tháng ${ACTIVE_TARGET_MONTH_LABEL}`;

      // Build sheet data
      const header = [
        ['DANH SÁCH ĐĂNG KÝ MỤC TIÊU', '', '', '', '', '', '', ''],
        [monthLabel, '', '', '', '', '', '', ''],
        [`Tổng số: ${targetRegList.length} đăng ký`, '', '', '', '', '', '', ''],
        [],
        ['STT', 'NHÓM', 'MÃ SỐ', 'HỌ TÊN', 'CV', 'AFYP (triệu)', 'LƯỢT', 'GHI CHÚ'],
      ];
      const rows = targetRegList.map((reg, idx) => [
        idx + 1,
        reg.nhom || '',
        reg.agentCode || '',
        reg.agentName || '',
        reg.position || '',
        (reg.afypTarget || 0) / 1_000_000,
        reg.luotHDTarget || 0,
        reg.note || '',
      ]);
      const totals = [
        [],
        ['', '', '', '', 'TỔNG', targetRegList.reduce((s, r) => s + (r.afypTarget || 0) / 1_000_000, 0), targetRegList.reduce((s, r) => s + (r.luotHDTarget || 0), 0), ''],
      ];
      const aoa = [...header, ...rows, ...totals];
      const ws = XLSX.utils.aoa_to_sheet(aoa);

      // Column widths
      ws['!cols'] = [
        { wch: 5 },   // STT
        { wch: 22 },  // NHÓM
        { wch: 12 },  // MÃ SỐ
        { wch: 22 },  // HỌ TÊN
        { wch: 18 },  // CV
        { wch: 14 },  // AFYP
        { wch: 8 },   // LƯỢT
        { wch: 28 },  // GHI CHÚ
      ];

      // Style: title rows (1-3) bold + merged
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } },
      ];
      const titleStyle = { font: { bold: true, sz: 14, color: { rgb: 'FFD700' } }, alignment: { horizontal: 'center', vertical: 'center' } };
      const monthStyle = { font: { bold: true, sz: 11, color: { rgb: 'FFFFFF' } }, alignment: { horizontal: 'center' }, fill: { fgColor: { rgb: '1E3A8A' } } };
      const sumStyle = { font: { italic: true, sz: 10 }, alignment: { horizontal: 'center' } };
      const headerStyle = { font: { bold: true, sz: 11, color: { rgb: 'FFFFFF' } }, alignment: { horizontal: 'center', vertical: 'center' }, fill: { fgColor: { rgb: '065F46' } }, border: { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } } };
      const cellStyle = { font: { sz: 10 }, alignment: { vertical: 'center' }, border: { top: { style: 'thin', color: { rgb: 'CCCCCC' } }, bottom: { style: 'thin', color: { rgb: 'CCCCCC' } }, left: { style: 'thin', color: { rgb: 'CCCCCC' } }, right: { style: 'thin', color: { rgb: 'CCCCCC' } } } };
      const numStyle = { ...cellStyle, alignment: { horizontal: 'right', vertical: 'center' } };

      // Apply styles
      for (let r = 0; r < aoa.length; r++) {
        for (let c = 0; c < aoa[r].length; c++) {
          const cellRef = XLSX.utils.encode_cell({ r, c });
          if (!ws[cellRef]) continue;
          if (r === 0) ws[cellRef].s = titleStyle;
          else if (r === 1) ws[cellRef].s = monthStyle;
          else if (r === 2) ws[cellRef].s = sumStyle;
          else if (r === 4) ws[cellRef].s = headerStyle;
          else if (r >= 5) {
            // Data rows: AFYP (c=5) và LƯỢT (c=6) → right-aligned number
            ws[cellRef].s = (c === 5 || c === 6) ? numStyle : cellStyle;
          }
        }
      }

      // Build workbook + download
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'DangKyMucTieu');
      const filename = `DangKyMucTieu_${ACTIVE_TARGET_MONTH}.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (e: any) {
      alert(`Lỗi export Excel: ${e?.message || e}`);
      console.error('Export target reg Excel error:', e);
    }
  };

  const [calEditError, setCalEditError] = useState<string | null>(null);
  // Remember which existing event the user wanted to edit, so after password
  // auth we can open the edit form for THAT event (not a blank new-entry form).
  const [calPendingEdit, setCalPendingEdit] = useState<CalendarEvent | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [overviewPeriod, setOverviewPeriod] = useState<string>(`month-${new Date().getMonth() + 1}`);
  // Tạm thu giữ nguyên quy tắc nguồn tháng; Phát hành chỉ nhận HĐ có ngày PH và lọc kỳ theo ngày PH.
  const [kpiContractMode, setKpiContractMode] = useState<'tamthu' | 'phathanh'>('tamthu');
  const [onlineSettings, setOnlineSettings] = useState<Record<string, string>>({});
  const [periodDropdownOpen, setPeriodDropdownOpen] = useState(false);
  const [adStructList, setAdStructList] = useState<ADStructure[]>([]);
  const [phongStructList, setPhongStructList] = useState<PhongStructure[]>([]);
  const [banNhomStructList, setBanNhomStructList] = useState<BanNhomStructure[]>([]);
  const [tvvStructList, setTvvStructList] = useState<TVVStructItem[]>([]);
  const activeTvvCount = useMemo(
    () => tvvStructList.filter((tvv) => normKey(tvv.note) === 'HOATDONG').length,
    [tvvStructList],
  );

  /* AD detail popup state */
  const [adPopup, setAdPopup] = useState<{ maAD: string; tenAD: string; originX: number; originY: number } | null>(null);
  const [adPopupNhom, setAdPopupNhom] = useState<string | null>(null);
  // Khi mở từ trang Chi tiết ban nhóm, popup chỉ hiển thị đúng một nhóm đã chọn.
  const [adPopupGroupOnly, setAdPopupGroupOnly] = useState(false);

  /* Banca-PA detail popup state — chỉ hiện bảng chi tiết (không có tổng hợp) */
  const [bancaPopupOpen, setBancaPopupOpen] = useState(false);

  /* KPI notification banner — đọc từ settings (do admin nhập ở trang chính) */
  const noticeContent = (onlineSettings['kpi-notice-content'] || '').trim();
  const noticeEnabled = onlineSettings['kpi-notice-enabled'] !== '0'; // default true
  const targetRegistrationOpen = onlineSettings['kpi-target-registration-open'] !== '0';

  type KpiQuickLink = { title: string; url: string; color: string; locked: boolean; hidden: boolean };
  const QUICK_LINK_COLORS = [
    { value: '#15577a', label: 'Xanh dương' },
    { value: '#08705f', label: 'Xanh ngọc' },
    { value: '#8a5a12', label: 'Vàng đồng' },
    { value: '#7c3aed', label: 'Tím' },
    { value: '#b33a24', label: 'Cam đỏ' },
    { value: '#2563a8', label: 'Xanh lam' },
  ];
  const QUICK_LINK_KEYS = Array.from({ length: 6 }, (_, index) => `kpi-quick-link-${index + 1}`);
  const [quickLinkDraft, setQuickLinkDraft] = useState<{ index: number; title: string; url: string; color: string } | null>(null);
  const [quickLinkNotice, setQuickLinkNotice] = useState<string | null>(null);
  const quickLinks = useMemo<KpiQuickLink[]>(() => QUICK_LINK_KEYS.map(key => {
    try {
      const value = JSON.parse(onlineSettings[key] || '{}');
      return { title: String(value.title || '').trim(), url: String(value.url || '').trim(), color: String(value.color || QUICK_LINK_COLORS[0].value), locked: value.locked === true, hidden: value.hidden === true };
    } catch { return { title: '', url: '', color: QUICK_LINK_COLORS[0].value, locked: false, hidden: false }; }
  }), [onlineSettings]);
  const saveQuickLink = useCallback(async () => {
    if (!kpiAdminAuthed || !quickLinkDraft) return;
    const { index, title, url, color } = quickLinkDraft;
    const normalizedUrl = url.trim();
    if (title.trim() && !/^https?:\/\//i.test(normalizedUrl)) { alert('Link kết phải bắt đầu bằng http:// hoặc https://'); return; }
    const value = JSON.stringify({ title: title.trim(), url: normalizedUrl, color, locked: false, hidden: false });
    const key = QUICK_LINK_KEYS[index];
    try {
      const response = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: value }) });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) throw new Error('save failed');
      setOnlineSettings(previous => ({ ...previous, [key]: value }));
      setQuickLinkDraft(null);
    } catch { alert('Không thể lưu liên kết. Vui lòng thử lại.'); }
  }, [kpiAdminAuthed, quickLinkDraft]);

  const renderQuickLinks = (visibilityClass: string) => {
    const visible = quickLinks.filter(link => link.title && link.url && !link.hidden);
    if (!kpiAdminAuthed && visible.length === 0) return null;
    const layoutClass = !kpiAdminAuthed ? ` count-${Math.min(visible.length, 3)}` : '';
    const removeQuickLink = async (index: number) => {
      if (!kpiAdminAuthed || !confirm('Xóa liên kết này?')) return;
      const key = QUICK_LINK_KEYS[index];
      const value = JSON.stringify({ title: '', url: '', color: QUICK_LINK_COLORS[0].value, locked: false, hidden: false });
      try {
        const response = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: value }) });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) throw new Error('delete failed');
        setOnlineSettings(previous => ({ ...previous, [key]: value }));
      } catch { alert('Không thể xóa liên kết. Vui lòng thử lại.'); }
    };
    const updateQuickLinkState = async (index: number, patch: Partial<Pick<KpiQuickLink, 'locked' | 'hidden'>>) => {
      if (!kpiAdminAuthed) return;
      const current = quickLinks[index];
      const value = JSON.stringify({ ...current, ...patch });
      const key = QUICK_LINK_KEYS[index];
      try {
        const response = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: value }) });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) throw new Error('update failed');
        setOnlineSettings(previous => ({ ...previous, [key]: value }));
      } catch { alert('Không thể cập nhật trạng thái liên kết. Vui lòng thử lại.'); }
    };
    const openQuickLink = (link: KpiQuickLink) => {
      if (link.locked) { setQuickLinkNotice('Liên kết này đã được khóa bởi Admin.'); return; }
      setKpiLinkTitle(link.title); setKpiLinkUrl(link.url); setKpiEmbedLoading(true); setKpiSheet('link');
    };
    return (
      <section className={`kpi-quick-links${layoutClass} ${visibilityClass}`} aria-label="Liên kết nhanh">
        {kpiAdminAuthed && QUICK_LINK_KEYS.map((_, index) => {
          const link = quickLinks[index];
          return link.title && link.url ? (
            <div key={index} className="kpi-quick-link-item"><div className="kpi-quick-link-admin-tools"><button type="button" className={`kpi-quick-link-tool ${link.locked ? 'is-on' : ''}`} onClick={() => void updateQuickLinkState(index, { locked: !link.locked })} title={link.locked ? 'Mở khóa liên kết' : 'Khóa liên kết'}>{link.locked ? '🔒' : '🔓'}</button><button type="button" className={`kpi-quick-link-tool ${link.hidden ? 'is-on' : ''}`} onClick={() => void updateQuickLinkState(index, { hidden: !link.hidden })} title={link.hidden ? 'Hiện liên kết' : 'Ẩn liên kết'}>{link.hidden ? '🙈' : '👁'}</button><button type="button" className="kpi-quick-link-remove" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); void removeQuickLink(index); }} aria-label={`Xóa ${link.title}`} title="Xóa liên kết">×</button></div><button type="button" className="kpi-quick-link-btn" style={{ background: `linear-gradient(135deg, ${link.color}, #071f38)` }} onClick={() => openQuickLink(link)} title={link.title}>{link.title}</button></div>
          ) : (
            <button key={index} type="button" className="kpi-quick-link-add" onClick={() => setQuickLinkDraft({ index, title: '', url: '', color: QUICK_LINK_COLORS[0].value })} aria-label={`Thêm liên kết ${index + 1}`}>＋</button>
          );
        })}
        {!kpiAdminAuthed && visible.map((link, index) => <button key={index} type="button" className="kpi-quick-link-btn" style={{ background: `linear-gradient(135deg, ${link.color}, #071f38)` }} onClick={() => openQuickLink(link)} title={link.title}>{link.title}</button>)}
      </section>
    );
  };

  const NOW = useMemo(() => new Date(), []);
  const CUR_YEAR = getCurrentBusinessYear(NOW);
  const CUR_MONTH = String(NOW.getMonth() + 1).padStart(2, '0');
  // Năm đang xem trong Kế hoạch khung — cho phép xem trước 2027, không ảnh hưởng dữ liệu 2026.
  // Mặc định là năm hiện tại; ?year=2026 mở lại đúng bộ khung của năm cũ.
  const [calYear, setCalYear] = useState<number>(() => readYearFromLocation());
  // The 2027 rule changes only the normal activity-round threshold.
  // Keep the 2026 rule intact while allowing every KPI view to follow the
  // selected data year instead of the browser's current calendar year.
  const activityRoundThreshold = getActivityRoundThreshold(calYear);
  const selectYear = useCallback((year: number) => {
    setCalYear(year);
    const url = new URL(window.location.href);
    url.searchParams.set('year', String(year));
    window.history.replaceState({}, '', url.toString());
  }, []);
  const readYearPlanSetting = useCallback((key: string) => onlineSettings[yearScopedSettingKey(calYear, key)] || '', [onlineSettings, calYear]);

  /* Fetch data — dùng dữ liệu đã preload từ AppDataContext (load 1 lần khi app mở).
     Trang KPI chỉ đọc context, không tự fetch lại khi mount. */
  const { data: appData, dataVersion, reload: reloadAppData, isReloading: appDataReloading, isLoading: appDataLoading, loadError, reload } = useAppData();
  // Không được tắt splash khi context đã hết cờ loading nhưng dữ liệu KPI
  // thực tế vẫn chưa hình thành. Nếu không, app chỉ còn header rỗng và người
  // dùng tưởng ứng dụng bị treo, đồng thời không thể bấm Thi đua/Chính sách.
  const kpiDataReady = Boolean(rawData);

  // Warm the three linked sections in product order after the KPI first paint.
  // This only prefetches route code; each section still loads its own data when
  // opened, so the initial dashboard does not compete with these requests.
  useEffect(() => {
    if (!kpiDataReady || typeof router.prefetch !== 'function') return;
    const routes = [
      '/quan-ly?sheet=clb-saoviet&from=kpi',
      '/thi-dua-chau?embed=1',
      '/quan-ly?sheet=report&from=kpi',
    ];
    let cancelled = false;
    const warm = (index: number) => {
      if (cancelled || index >= routes.length) return;
      router.prefetch(routes[index]);
      window.setTimeout(() => warm(index + 1), 700);
    };
    const startId = window.setTimeout(() => warm(0), 900);
    return () => { cancelled = true; window.clearTimeout(startId); };
  }, [kpiDataReady, router]);

  // Sync rawData từ context (quanLyAll ưu tiên, fallback về các mảng riêng)
  useEffect(() => {
    if (calYear !== CUR_YEAR) return;
    if (appData.quanLyAll) {
      setRawData({
        contracts: appData.quanLyAll.contracts || appData.contracts || [],
        staff: appData.quanLyAll.staff || appData.staff || [],
        revenue: appData.quanLyAll.revenue || appData.revenue || [],
        leaders: appData.quanLyAll.leaders || appData.leaders || [],
      });
      setError(false);
    } else if (appData.contracts.length || appData.staff.length || appData.revenue.length || appData.leaders.length) {
      setRawData({
        contracts: appData.contracts,
        staff: appData.staff,
        revenue: appData.revenue,
        leaders: appData.leaders,
      });
      setError(false);
    }
    // Giữ splash cho tới khi AppDataProvider hoàn tất toàn bộ lần preload đầu tiên.
    if (!appDataLoading) setLoading(false);
    setSyncing(appDataReloading);
  // appDataLoading phải là dependency: khi điều hướng từ trang chính sang KPI,
  // dữ liệu có thể đã có sẵn nhưng trạng thái preload chỉ vừa chuyển sang false.
  // Nếu không nghe thay đổi này, loading của KPI giữ true và splash quay vô hạn.
  }, [appData.quanLyAll, appData.contracts, appData.staff, appData.revenue, appData.leaders, appDataLoading, appDataReloading, dataVersion]);

  // Hàm sync thủ công — gọi reloadAppData (đồng bộ toàn app)
  const fetchData = useCallback(async () => {
    setSyncing(true);
    try {
      await reloadAppData();
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [reloadAppData]);

  // Sheet2 của Tamthu.xlsx là nguồn RIÊNG, chỉ dùng để xem bảng chi tiết tạm thu.
  // Không trộn vào rawData nên không ảnh hưởng bất kỳ phép tính KPI/thi đua nào.
  // Dữ liệu được tải nền một lần và giữ cache 90 giây để mở bảng gần như tức thì.
  const fetchTamthuDetail = useCallback(async (force = false): Promise<TamthuDetailRow[]> => {
    const cacheFresh = !force
      && tamthuDetailRowsRef.current.length > 0
      && Date.now() - tamthuDetailFetchedAtRef.current < 90_000;
    if (cacheFresh) return tamthuDetailRowsRef.current;
    if (!force && tamthuDetailRequestRef.current) return tamthuDetailRequestRef.current;

    if (force || tamthuDetailRowsRef.current.length === 0) setTamthuDetailLoading(true);
    const request = (async () => {
      try {
        const response = await fetch(`/api/tamthu-detail?month=${encodeURIComponent(tamthuMonthKey)}`, { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data?.rows)) throw new Error('load failed');
        const rows = data.rows as TamthuDetailRow[];
        setTamthuAvailableMonths(Array.isArray(data?.months) ? data.months : []);
        tamthuDetailRowsRef.current = rows;
        tamthuDetailFetchedAtRef.current = Date.now();
        setTamthuDetailRows(rows);
        return rows;
      } catch {
        // Nếu làm mới tạm thời thất bại, giữ dữ liệu cũ thay vì làm trắng bảng.
        if (tamthuDetailRowsRef.current.length === 0) setTamthuDetailRows([]);
        return tamthuDetailRowsRef.current;
      } finally {
        setTamthuDetailLoading(false);
      }
    })();

    tamthuDetailRequestRef.current = request;
    try {
      return await request;
    } finally {
      if (tamthuDetailRequestRef.current === request) tamthuDetailRequestRef.current = null;
    }
  }, [tamthuMonthKey]);

  useEffect(() => {
    if (view === 'tamthu-detail' && tamthuMonthKey === `${CUR_YEAR}-${CUR_MONTH}`) void fetchTamthuDetail(false);
  }, [view, tamthuMonthKey, fetchTamthuDetail, CUR_YEAR, CUR_MONTH]);

  // Prefetch sau khi dữ liệu KPI chính hoàn tất để người dùng mở Chi tiết tạm thu không phải chờ.
  useEffect(() => {
    if (appDataLoading || tamthuDetailRowsRef.current.length > 0) return;
    const timer = window.setTimeout(() => { void fetchTamthuDetail(false); }, 350);
    return () => window.clearTimeout(timer);
  }, [appDataLoading, fetchTamthuDetail]);

  /* Online settings (KPI targets) — đọc từ context */
  useEffect(() => {
    if (appData.settings) setOnlineSettings(appData.settings);
  }, [appData.settings, dataVersion]);

  useEffect(() => {
    const raw = onlineSettings[DAILY_NEWS_MARKED_EVENTS_KEY];
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) setDailyNewsMarkedEventIds(parsed.filter((id): id is number => Number.isInteger(id)));
    } catch { /* dữ liệu đánh dấu hỏng thì bỏ qua */ }
  }, [onlineSettings[DAILY_NEWS_MARKED_EVENTS_KEY]]);

  // Metadata is stored as compact Settings values: the image binary stays out of Settings.
  useEffect(() => {
    const profiles: Record<string, { name: string; title: string; note: string }> = {};
    for (let i = 1; i <= BANCA_IMG_COUNT; i++) {
      const key = `kpi-banca-img-${String(i).padStart(2, '0')}`;
      try {
        const saved = onlineSettings[`kpi-banca-profile-${String(i).padStart(2, '0')}`];
        if (saved) {
          const parsed = JSON.parse(saved);
          profiles[key] = {
            name: String(parsed?.name || ''),
            title: String(parsed?.title || ''),
            note: String(parsed?.note || ''),
          };
        }
      } catch {
        // Ignore one malformed legacy profile instead of blocking the honour board.
      }
    }
    // Preserve a draft being edited if a background settings refresh arrives.
    setBancaProfiles(prev => ({ ...profiles, ...prev }));
  }, [onlineSettings]);

  const updateBancaProfile = (key: string, patch: Partial<{ name: string; title: string; note: string }>) => {
    setBancaProfileSavedKey(null);
    setBancaProfiles(prev => ({
      ...prev,
      [key]: { name: prev[key]?.name || '', title: prev[key]?.title || '', note: prev[key]?.note || '', ...patch },
    }));
  };

  // Lưu thứ tự chung cho KPI Main và KPI tách, không thay đổi mã ảnh.
  useEffect(() => {
    const raw = onlineSettings[HONOUR_ORDER_SETTING_KEY];
    if (!raw) return;
    try {
      const order: unknown = JSON.parse(raw);
      if (Array.isArray(order) &&
          order.length === HONOUR_DEFAULT_ORDER.length &&
          order.every(value => Number.isInteger(value) && HONOUR_DEFAULT_ORDER.includes(value)) &&
          new Set(order).size === HONOUR_DEFAULT_ORDER.length) {
        setHonourOrder(order as number[]);
      }
    } catch { /* Bỏ qua thứ tự hỏng; sử dụng mặc định. */ }
  }, [onlineSettings[HONOUR_ORDER_SETTING_KEY]]);

  const moveHonourSlot = async (from: number, to: number) => {
    if (!adminAuthed || honourOrderSaving || from === to ||
        from < 0 || to < 0 || from >= BANCA_IMG_COUNT || to >= BANCA_IMG_COUNT) return;
    const previous = honourOrder;
    const next = [...previous];
    [next[from], next[to]] = [next[to], next[from]];
    setHonourOrderSaving(true);
    setHonourOrder(next);
    try {
      const result = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [HONOUR_ORDER_SETTING_KEY]: JSON.stringify(next) }),
      });
      const body = await result.json().catch(() => null);
      if (!result.ok || !body?.success) throw new Error('Không thể lưu');
      setOnlineSettings(prev => ({ ...prev, [HONOUR_ORDER_SETTING_KEY]: JSON.stringify(next) }));
      setBancaMoveTargetPosition('');
    } catch {
      setHonourOrder(previous);
      alert('Không thể lưu thứ tự vinh danh. Đã khôi phục vị trí cũ.');
    } finally {
      setHonourOrderSaving(false);
    }
  };

  const saveBancaProfile = async (key: string) => {
    const idx = key.replace('kpi-banca-img-', '');
    const profile = bancaProfiles[key] || { name: '', title: '', note: '' };
    setBancaProfileSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [`kpi-banca-profile-${idx}`]: JSON.stringify(profile) }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success) throw new Error('save failed');
      setOnlineSettings(prev => ({ ...prev, [`kpi-banca-profile-${idx}`]: JSON.stringify(profile) }));
      setBancaProfileSavedKey(key);
    } catch {
      alert('Không thể lưu thông tin ảnh. Vui lòng thử lại.');
    } finally {
      setBancaProfileSaving(false);
    }
  };

  /* Structure AD/Phong/BanNhom/TVV — đọc từ context */
  useEffect(() => {
    if (calYear !== CUR_YEAR) return;
    setAdStructList(appData.structureAd || []);
    setPhongStructList(appData.structurePhong || []);
    setBanNhomStructList(appData.structureBanNhom || []);
    setTvvStructList(appData.structureTvv || []);
  }, [appData.structureAd, appData.structurePhong, appData.structureBanNhom, appData.structureTvv, dataVersion, calYear, CUR_YEAR]);

  useEffect(() => {
    let current = true;
    const loadSelectedYear = async () => {
      try {
        const [allResponse, phongResponse, adResponse, banNhomResponse] = await Promise.all([
          fetch(`/api/quan-ly/all?year=${calYear}`, { cache: 'no-store' }),
          fetch(`/api/structure/phong?year=${calYear}`, { cache: 'no-store' }),
          fetch(`/api/structure/ad?year=${calYear}`, { cache: 'no-store' }),
          fetch(`/api/structure/bannhom?year=${calYear}`, { cache: 'no-store' }),
        ]);
        const [all, phong, ad, banNhom] = await Promise.all([
          allResponse.ok ? allResponse.json() : null,
          phongResponse.ok ? phongResponse.json() : [],
          adResponse.ok ? adResponse.json() : [],
          banNhomResponse.ok ? banNhomResponse.json() : [],
        ]);
        if (!current) return;
        if (all) setRawData({ contracts: all.contracts || [], staff: all.staff || [], revenue: all.revenue || [], leaders: all.leaders || [] });
        setTvvStructList(all?.tvvStruct || []);
        setPhongStructList(Array.isArray(phong) ? phong : []);
        setAdStructList(Array.isArray(ad) ? ad : []);
        setBanNhomStructList(Array.isArray(banNhom) ? banNhom : []);
      } catch (error) {
        console.error('[KPI] Không tải được dữ liệu năm đã chọn', error);
      }
    };
    void loadSelectedYear();
    return () => { current = false; };
  }, [calYear]);

  /* Fetch calendar events — cache theo tháng, chỉ prefetch tháng hiện tại. */
  const loadCalendarMonth = useCallback((month: string, force = false): Promise<CalendarEvent[]> => {
    if (!force) {
      const cached = calendarEventsCacheRef.current.get(month);
      if (cached) return Promise.resolve(cached);

      const pending = calendarRequestRef.current.get(month);
      if (pending) return pending;
    }

    const request = fetch(`/api/calendar?month=${month}`, { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Calendar request failed');
        const data = await response.json();
        return Array.isArray(data) ? data as CalendarEvent[] : [];
      })
      .then(events => {
        calendarEventsCacheRef.current.set(month, events);
        return events;
      })
      .catch(() => [] as CalendarEvent[])
      .finally(() => {
        if (calendarRequestRef.current.get(month) === request) {
          calendarRequestRef.current.delete(month);
        }
      });

    calendarRequestRef.current.set(month, request);
    return request;
  }, []);

  const refreshCalendarEvents = useCallback(async (force = false) => {
    const month = `${calYear}-${calMonth}`;
    const events = await loadCalendarMonth(month, force);
    if (`${calYear}-${calMonthRef.current}` === month) setCalendarEvents(events);
    return events;
  }, [calMonth, calYear, loadCalendarMonth]);

  // Tải nền riêng tháng hiện tại ngay khi KPI mount để mở Kế hoạch khung gần như tức thì.
  useEffect(() => {
    const month = `${CUR_YEAR}-${CUR_MONTH}`;
    void loadCalendarMonth(month).then(events => {
      if (`${CUR_YEAR}-${calMonthRef.current}` === month) setCalendarEvents(events);
    });
  }, [CUR_YEAR, CUR_MONTH, loadCalendarMonth]);

  // Các tháng khác chỉ được tải khi người dùng đang xem và chọn đúng tháng đó.
  useEffect(() => {
    if (view !== 'calendar') return;
    const month = `${calYear}-${calMonth}`;
    const cached = calendarEventsCacheRef.current.get(month);
    if (cached) {
      setCalendarEvents(cached);
      return;
    }
    setCalendarEvents([]);
    void refreshCalendarEvents();
  }, [view, calMonth, calYear, refreshCalendarEvents]);

  /* Calendar edit handlers */
  const CAL_PLAN_SCOPES = ['Công ty', 'Phòng PTKD 1', 'Phòng PTKD 2', 'Phòng PTKD 3', 'Phòng HTKD', 'Phòng DVKH'];
  const CAL_ROOM_SCOPES = CAL_PLAN_SCOPES.filter(scope => scope !== 'Công ty');
  const CAL_RESPONSIBLE_OPTIONS: Record<string, string[]> = {
    'Phòng PTKD 1': ['AD Trí', 'AD Uy'],
    'Phòng PTKD 2': ['AD Có', 'AD Long'],
    'Phòng PTKD 3': ['AD Trang', 'AD Danh'],
    'Phòng HTKD': ['A Châu', 'A Kỳ', 'A Hoan', 'C Hoa', 'C Huệ', 'Cả Phòng'],
    'Phòng DVKH': ['Chị Dương', 'Chị Loan', 'Phương Thy', 'Phương Trang', 'Thanh Dữ', 'Anh Đăng'],
  };
  const CAL_ALL_DETAIL_OWNERS = Object.values(CAL_RESPONSIBLE_OPTIONS).flat();
  const CAL_DETAIL_TO_ROOM = Object.entries(CAL_RESPONSIBLE_OPTIONS).reduce<Record<string, string>>((acc, [room, people]) => {
    people.forEach(person => { acc[person] = room; });
    return acc;
  }, {});
  const CAL_MASTER_PASSWORD_HASH = '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92';
  const CAL_SCOPE_PASSWORD_HASHES: Record<string, string> = {
    'Phòng PTKD 1': '987a0457f57001ca36deffb20f5f255712b3e22fce4ea15e38a88d6d354f4530',
    'Phòng PTKD 2': 'f7ab5e7d49f38c06dba85147a7c74c79700ba4f7e4b4564a457f6f5eaf953ed6',
    'Phòng PTKD 3': '99b1159f77be8a32029a0463617aa71935b9e02feb43ecefd9c4959431f067ad',
    'Phòng HTKD': '5236af15d71903ad5bbdc332c7360d565c57605e2a95fe7a0e82b23ebe287111',
    'Phòng DVKH': 'bcf4603969b694d909c5a7226ce5c40ac7842820331144ce18ce4df66243d7b8',
  };
  const CAL_OWNER_COLORS: Record<string, string> = {
    'Công ty': '#7c3aed',
    'Phòng PTKD 1': '#16a34a',
    'Phòng PTKD 2': '#15803d',
    'Phòng PTKD 3': '#166534',
    'Phòng HTKD': '#0ea5e9',
    'Phòng DVKH': '#ea580c',
    // Compact display aliases used only by the Company aggregate view.
    'PTKD 1': '#16a34a',
    'PTKD 2': '#15803d',
    'PTKD 3': '#166534',
    'AD Trí': '#16a34a', 'AD Uy': '#16a34a',
    'AD Có': '#15803d', 'AD Long': '#15803d',
    'AD Trang': '#166534', 'AD Danh': '#166534',
    'A Châu': '#0ea5e9', 'A Kỳ': '#0ea5e9', 'A Hoan': '#0ea5e9', 'C Hoa': '#0ea5e9', 'C Huệ': '#0ea5e9', 'Cả Phòng': '#0ea5e9',
    // Legacy labels — keep old saved plans visually consistent.
    'HTKD': '#0ea5e9',
    'PTKD': '#16a34a',
    'DVKH': '#ea580c',
    'Phòng 1': '#16a34a',
    'Phòng 2': '#15803d',
    'Phòng 3': '#166534',
    'Chưa phân công': '#64748b',
  };
  const getOwnerColor = (owner: string) => CAL_OWNER_COLORS[owner] || '#475569'; // slate for custom/other

  const openCalPwd = () => {
    if (calAuthed) { setCalEditOpen(true); return; }
    setCalPendingEdit(null);
    setCalPwdOpen(true); setCalPwdInput(''); setCalPwdError(false);
  };

  // Parse owner string from DB into array — supports multi-select format "Công ty, HTKD"
  // và giữ lại custom text không thuộc CAL_OWNERS.
  const parseOwners = (owner: string | undefined | null): string[] => {
    if (!owner) return [];
    return owner.split(',').map(s => s.trim()).filter(Boolean);
  };

  const roomAliases: Record<string, string[]> = {
    'Phòng PTKD 1': ['Phòng PTKD 1', 'Phòng 1'],
    'Phòng PTKD 2': ['Phòng PTKD 2', 'Phòng 2'],
    'Phòng PTKD 3': ['Phòng PTKD 3', 'Phòng 3'],
    'Phòng HTKD': ['Phòng HTKD', 'HTKD'],
    'Phòng DVKH': ['Phòng DVKH', 'DVKH'],
  };

  const eventHasRoomOwner = (ev: CalendarEvent, room: string): boolean => {
    const owners = parseOwners(ev.owner);
    const aliases = roomAliases[room] || [room];
    if (owners.some(owner => aliases.includes(owner))) return true;
    if (owners.some(owner => CAL_DETAIL_TO_ROOM[owner] === room)) return true;
    // Legacy generic PTKD predates the three-way room split; keep it visible in all PTKD room views.
    if (room.startsWith('Phòng PTKD ') && owners.includes('PTKD')) return true;
    return false;
  };

  const getEditableOwnersForScope = (ev: CalendarEvent, scope: string): string[] => {
    const owners = parseOwners(ev.owner);
    if (scope === 'Công ty') {
      const explicitRooms = CAL_ROOM_SCOPES.filter(room => eventHasRoomOwner(ev, room));
      return explicitRooms;
    }
    const allowed = CAL_RESPONSIBLE_OPTIONS[scope] || [];
    return owners.filter(owner => allowed.includes(owner));
  };

  const getCalOwnerOptions = (scope: string): string[] => {
    return scope === 'Công ty' ? CAL_ROOM_SCOPES : (CAL_RESPONSIBLE_OPTIONS[scope] || []);
  };

  const getDisplayOwnersForScope = (ev: CalendarEvent, scope: string): string[] => {
    const owners = parseOwners(ev.owner);
    if (scope === 'Công ty') {
      // Preserve one legacy generic PTKD label rather than falsely assigning it to all three new rooms.
      const hasSpecificPTKDRoom = ['Phòng PTKD 1', 'Phòng 1', 'Phòng PTKD 2', 'Phòng 2', 'Phòng PTKD 3', 'Phòng 3']
        .some(alias => owners.includes(alias));
      const rooms = CAL_ROOM_SCOPES.filter(room => {
        if (room.startsWith('Phòng PTKD ') && owners.includes('PTKD') && !hasSpecificPTKDRoom) return false;
        return eventHasRoomOwner(ev, room);
      });
      if (owners.includes('PTKD') && !hasSpecificPTKDRoom) rooms.unshift('PTKD');
      // nmc-kpi-calendar-owner-short-labels-v1
      return (rooms.length > 0 ? Array.from(new Set(rooms)) : ['Công ty'])
        .map(owner => owner.replace(/^Phòng\s+/, ''));
    }
    const details = (CAL_RESPONSIBLE_OPTIONS[scope] || []).filter(person => owners.includes(person));
    return details.length > 0 ? details : ['Chưa phân công'];
  };

  const eventMatchesCalScope = (ev: CalendarEvent, scope: string): boolean => {
    if (scope === 'Công ty') return true;
    return eventHasRoomOwner(ev, scope);
  };

  const sha256Hex = async (value: string): Promise<string> => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  };

  const submitCalPwd = async () => {
    const enteredHash = await sha256Hex(calPwdInput);
    const isMaster = enteredHash === CAL_MASTER_PASSWORD_HASH;
    const expectedRoomHash = CAL_SCOPE_PASSWORD_HASHES[calScope];
    const isSelectedRoomPassword = Boolean(expectedRoomHash && enteredHash === expectedRoomHash);
    if (isMaster || isSelectedRoomPassword) {
      setCalAuthed(true); setCalAuthScope(isMaster ? '*' : calScope); setCalPwdOpen(false); setCalPwdInput(''); setCalPwdError(false);
      // If user clicked an existing entry to edit, open edit form for THAT event.
      // Otherwise, open blank new-entry form.
      if (calPendingEdit) {
        const ev = calPendingEdit;
        const owners = getEditableOwnersForScope(ev, calScope);
        setCalEditForm({
          id: ev.id,
          date: ev.date,
          title: ev.title,
          owners,
          ownerCustom: '',
        });
        setCalPendingEdit(null);
      } else {
        setCalEditForm({ id: null, date: `${calYear}-${calMonth}-01`, title: '', owners: [], ownerCustom: '' });
      }
      setCalEditError(null);
      setCalEditOpen(true);
    } else {
      setCalPwdError(true);
    }
  };

  const openCalEditFor = (ev: CalendarEvent) => {
    if (calAuthed) {
      const owners = getEditableOwnersForScope(ev, calScope);
      setCalEditForm({
        id: ev.id,
        date: ev.date,
        title: ev.title,
        owners,
        ownerCustom: '',
      });
      setCalEditError(null);
      setCalEditOpen(true);
    } else {
      // Not authed yet — remember this event and prompt for password.
      // After successful auth, submitCalPwd will open the edit form for it.
      setCalPendingEdit(ev);
      setCalPwdOpen(true);
      setCalPwdInput('');
      setCalPwdError(false);
    }
  };

  const openCalEditForNew = () => {
    setCalEditForm({ id: null, date: `${calYear}-${calMonth}-01`, title: '', owners: [], ownerCustom: '' });
    setCalEditError(null);
    setCalEditOpen(true);
  };

  const saveCalEdit = async () => {
    if (!calEditForm.date || !calEditForm.title.trim()) {
      setCalEditError('Vui lòng nhập ngày và nội dung.');
      return;
    }
    const finalOwners = [...calEditForm.owners];
    const originalEvent = calEditForm.id ? calendarEvents.find(e => e.id === calEditForm.id) : undefined;
    const originalOwners = parseOwners(originalEvent?.owner);
    let owner: string;

    if (calScope === 'Công ty') {
      const selectedRooms = finalOwners.filter(o => CAL_ROOM_SCOPES.includes(o));
      if (selectedRooms.length === 0) {
        owner = 'Công ty';
      } else {
        // Preserve existing staff detail only for rooms that remain selected.
        const preservedDetails = originalOwners.filter(detail => {
          const detailRoom = CAL_DETAIL_TO_ROOM[detail];
          return Boolean(detailRoom && selectedRooms.includes(detailRoom));
        });
        owner = Array.from(new Set([...selectedRooms, ...preservedDetails])).join(', ');
      }
    } else {
      const allowedDetails = CAL_RESPONSIBLE_OPTIONS[calScope] || [];
      const selectedDetails = finalOwners.filter(o => allowedDetails.includes(o));
      if (selectedDetails.length === 0) {
        setCalEditError('Vui lòng chọn đối tượng phụ trách của phòng.');
        return;
      }

      const currentAliases = new Set([...(roomAliases[calScope] || [calScope]), ...allowedDetails]);
      const preservedOtherOwners = originalOwners.filter(o => {
        if (currentAliases.has(o)) return false;
        if (calScope.startsWith('Phòng PTKD ') && o === 'PTKD') return false;
        return true;
      });
      owner = Array.from(new Set([...preservedOtherOwners, calScope, ...selectedDetails])).join(', ');
    }
    setCalEditSaving(true);
    setCalEditError(null);
    try {
      const method = calEditForm.id ? 'PUT' : 'POST';
      const body: any = { title: calEditForm.title.trim(), date: calEditForm.date, color: '#00ff88', owner };
      if (calEditForm.id) body.id = calEditForm.id;
      const res = await fetch('/api/calendar', {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Failed');
      await refreshCalendarEvents(true);
      setCalEditOpen(false);
    } catch (e) {
      setCalEditError('Lỗi khi lưu. Vui lòng thử lại.');
    } finally {
      setCalEditSaving(false);
    }
  };

  const deleteCalEdit = async () => {
    if (!calEditForm.id) return;
    if (!confirm('Xóa kế hoạch này?')) return;
    setCalEditSaving(true);
    try {
      const res = await fetch(`/api/calendar?id=${calEditForm.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed');
      await refreshCalendarEvents(true);
      setCalEditOpen(false);
    } catch (e) {
      setCalEditError('Lỗi khi xóa. Vui lòng thử lại.');
    } finally {
      setCalEditSaving(false);
    }
  };

  /* Period list */
  const kyList = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (let m = 1; m <= 12; m++) {
      const mk = `${CUR_YEAR}-${String(m).padStart(2, '0')}`;
      if (!seen.has(mk)) { seen.add(mk); list.push(mk); }
    }
    return list;
  }, [CUR_YEAR]);

  useEffect(() => {
    if (!selectedKy && kyList.length) {
      const dk = `${CUR_YEAR}-${CUR_MONTH}`;
      setSelectedKy(kyList.includes(dk) ? dk : kyList[0]);
    }
  }, [kyList, selectedKy, CUR_YEAR, CUR_MONTH]);

  /* Compute dashboard data — using same logic as quan-ly page */
  const dashboard = useMemo(() => {
    if (!rawData) return null;
    const { contracts, staff, revenue } = rawData;

    const currentYear = calYear;
    // Tạm thu dùng tháng nguồn hiện hành. Phát hành chỉ nhận HĐ có ngày PH hợp lệ
    // và lấy năm/tháng theo chính ngày PH, không fallback sang ngày HL hoặc tháng snapshot.
    const getKpiContractDate = (contract: Contract): Date => {
      if (kpiContractMode !== 'phathanh') return getDoanhSoMonth(contract);
      if (!contract.issueDate) return new Date(NaN);
      const issueDate = new Date(contract.issueDate);
      return Number.isNaN(issueDate.getTime()) ? new Date(NaN) : issueDate;
    };
    const yearContracts = contracts.filter(c => {
      const d = getKpiContractDate(c);
      return !isNaN(d.getTime()) && d.getFullYear() === currentYear;
    });

    // Apply period filter
    const periodMonths = getPeriodMonths(overviewPeriod);
    // Snapshot HĐ tồn hiện hành vẫn được dùng riêng cho lựa chọn "HĐ tồn".
    const currentCarryoverMonth = bangkokMonth();
    const allCarryoverContracts = (appData.carryoverContracts || []) as Contract[];
    const carryoverContracts = allCarryoverContracts
      .filter((c: any) => String(c.carryoverMonth || '') === currentCarryoverMonth) as Contract[];

    // Chế độ Phát hành phải gom cả nguồn hợp đồng chính và TẤT CẢ snapshot HĐ tồn,
    // sau đó lọc theo Ngày phát hành. Một HĐ tồn tháng trước có ngày PH trong kỳ
    // đang xem vẫn phải được tính; không giới hạn nguồn theo carryoverMonth hiện tại.
    // Khử trùng lặp theo số HĐ (ưu tiên) hoặc ID để tránh cộng hai lần nếu cùng HĐ
    // xuất hiện ở cả danh sách hợp đồng chính và danh sách HĐ tồn.
    const issuedSourceContracts = Array.from(new Map(
      [...contracts, ...allCarryoverContracts].map((c, index) => {
        const key = String(c.contractNumber || '').trim() || String(c.id || '').trim() || `issued-row-${index}`;
        return [key, c] as const;
      })
    ).values());
    const issuedYearContracts = issuedSourceContracts.filter(c => {
      if (!c.issueDate) return false;
      const d = new Date(c.issueDate);
      return !Number.isNaN(d.getTime()) && d.getFullYear() === currentYear;
    });

    const periodContractsBase = kpiContractMode === 'phathanh'
      ? overviewPeriod === 'carryover'
        ? carryoverContracts
        : overviewPeriod === 'year'
          ? issuedYearContracts
          : issuedYearContracts.filter(c => {
            const d = new Date(c.issueDate as string);
            return periodMonths.includes(d.getMonth() + 1);
          })
      : overviewPeriod === 'carryover'
        ? carryoverContracts
        : overviewPeriod === 'year'
          ? [...yearContracts, ...carryoverContracts]
          : yearContracts.filter(c => {
            const d = getKpiContractDate(c);
            return periodMonths.includes(d.getMonth() + 1);
          });

    // Phát hành: chỉ tính HĐ có Ngày phát hành hợp lệ. Với kỳ tháng/quý/nửa năm/năm,
    // ngày PH quyết định kỳ tính, bất kể HĐ đang nằm trong snapshot tồn tháng nào.
    const periodContracts = kpiContractMode === 'phathanh'
      ? periodContractsBase.filter(c => Boolean(c.issueDate) && !Number.isNaN(new Date(c.issueDate as string).getTime()))
      : periodContractsBase;

    // ========== KH (Kế hoạch) AFYP — from online settings, same keys as quan-ly ==========
    // AD plan = Σ 12 monthly values (keys: nmc-kh-ad-${maAD}-t01..t12)
    const readAdMonthlyPlan = (maAD: string, month: number): number => {
      const mm = String(month).padStart(2, '0');
      return parseFloat(readYearPlanSetting(`nmc-kh-ad-${maAD}-t${mm}`) || '0') || 0;
    };
    const readAdAnnualPlan = (maAD: string): number => {
      let sum = 0;
      for (let m = 1; m <= 12; m++) sum += readAdMonthlyPlan(maAD, m);
      return sum;
    };

    const adPlans = new Map<string, number>();
    adStructList.forEach(ad => {
      adPlans.set(ad.maAD, readAdAnnualPlan(ad.maAD));
    });
    const targetTongAFYP = adStructList.reduce((s, ad) => s + (adPlans.get(ad.maAD) || 0), 0);

    // Helper: tính period KH cho 1 annual KH (dùng monthly ratios)
    const calcPeriodKh = (annualKh: number): number => {
      if (annualKh <= 0) return 0;
      let k = 0;
      periodMonths.forEach(m => {
        const mm = String(m).padStart(2, '0');
        const ratio = parseFloat(readYearPlanSetting(`nmc-kh-ratio-${mm}`) || '0') || 0;
        if (ratio > 0) k += annualKh * ratio / 100;
      });
      return k;
    };

    // ========== Build lookups: BanNhom → AD, AD → Phong ==========
    const phongNameMap = new Map<string, string>();
    phongStructList.forEach(p => phongNameMap.set(p.maPhong, p.tenPhong));

    const adToPhongMap = new Map<string, { maPhong: string; tenPhong: string; tenAD: string }>();
    adStructList.forEach(ad => {
      const pName = phongNameMap.get(ad.maPhong) || '';
      adToPhongMap.set(ad.maAD, { maPhong: ad.maPhong, tenPhong: pName, tenAD: ad.tenAD });
    });

    const bnToAdMap = new Map<string, { maAD: string; tenAD: string; maPhong: string; tenPhong: string }>();
    banNhomStructList.forEach(bn => {
      const adInfo = adToPhongMap.get(bn.maAD);
      if (adInfo) {
        bnToAdMap.set(bn.maBanNhom, { maAD: bn.maAD, tenAD: adInfo.tenAD, maPhong: adInfo.maPhong, tenPhong: adInfo.tenPhong });
      }
    });

    // Số TVV đang hoạt động theo AD: TVV → Mã Ban/Nhóm → Mã AD.
    const activeTvvByAD = new Map<string, number>();
    let activeTvvTotal = 0;
    tvvStructList.forEach(tvv => {
      if (normKey(tvv.note) !== 'HOATDONG') return;
      activeTvvTotal++;
      const adInfo = bnToAdMap.get(String(tvv.maBanNhom || '').trim());
      if (!adInfo) return;
      activeTvvByAD.set(adInfo.maAD, (activeTvvByAD.get(adInfo.maAD) || 0) + 1);
    });

    // ========== TVV tuyển dụng trong period — theo AD/Phong ==========
    const tvvInPeriodByAD = new Map<string, number>();
    const tvvInPeriodByPhong = new Map<string, number>();
    let tvvInPeriodTotal = 0;

    tvvStructList.forEach(t => {
      if (!t.ngayBatDau) return;
      const d = new Date(t.ngayBatDau);
      if (isNaN(d.getTime())) return;
      if (d.getFullYear() !== currentYear) return;
      if (!periodMonths.includes(d.getMonth() + 1)) return;

      const adInfo = bnToAdMap.get(t.maBanNhom);
      if (!adInfo) return;

      tvvInPeriodTotal++;
      tvvInPeriodByAD.set(adInfo.maAD, (tvvInPeriodByAD.get(adInfo.maAD) || 0) + 1);
      tvvInPeriodByPhong.set(adInfo.maPhong, (tvvInPeriodByPhong.get(adInfo.maPhong) || 0) + 1);
    });

    // ========== PA / Banca detection helpers ==========
    const isPaCode = (code: string): boolean => {
      if (!code) return false;
      const c = String(code).trim();
      return c === 'PA' || c === 'U104101014' || c.toLowerCase() === 'pa';
    };
    const isBancaCode = (code: string): boolean => {
      if (!code) return false;
      const c = String(code).trim();
      return c === 'Banca' || c === 'A473DSO000' || c === 'DSO' || c.toLowerCase() === 'banca' || c.toLowerCase() === 'dso';
    };
    const isPaOrBanca = (code: string): boolean => isPaCode(code) || isBancaCode(code);

    // ========== Count TVV in PA + Banca (for Banca-PA card display) ==========
    // User requirement: count TOTAL TVV currently in PHÒNG PA / NHÓM PA / PHÒNG BANCA.
    // Source: DS TVV of structure (/api/structure/tvv).
    // Match by maBanNhom directly (NOT via bnToAdMap — because ban-nhom "U104101014"
    // has empty maAD in DB, so bnToAdMap doesn't have entry → TVV not counted).
    // PA group codes: PA, U104101014  (Nhóm PA có 1062 TVV)
    // Banca group codes: BANCA, A473DSO000, DSO  (Banca có 1 TVV)
    const PA_BANNHOM_CODES = new Set(['PA', 'U104101014']);
    const BANCA_BANNHOM_CODES = new Set(['BANCA', 'A473DSO000', 'DSO']);
    let paTvvCount = 0;
    let bancaTvvCount = 0;
    tvvStructList.forEach(t => {
      const code = String(t.maBanNhom || '').trim().toUpperCase();
      if (PA_BANNHOM_CODES.has(code)) paTvvCount++;
      else if (BANCA_BANNHOM_CODES.has(code)) bancaTvvCount++;
    });
    // Total TVV in Banca-PA card = PA + Banca
    const bancaPaTvvTotal = paTvvCount + bancaTvvCount;

    // ========== Per-Phong and per-AD data ==========
    const phongs: PhongData[] = [];
    let bancaPaPhong: PhongData | null = null;
    let bancaPaIpSum = 0;
    const bancaPaContractIds = new Set<string>();

    for (const phongStruct of phongStructList) {
      const pName = phongStruct.tenPhong;

      // PA or Banca → merge into Banca - PA
      if (isPaOrBanca(phongStruct.maPhong) || isPaOrBanca(pName)) {
        if (!bancaPaPhong) {
          bancaPaPhong = { ten: 'Banca - PA', afyp: 0, kh: 0, lhd: 0, td: 0, hdChuan: 0, tyTrong: 0, activeTvv: 0, ads: [], noAds: true, tvvCount: bancaPaTvvTotal };
        }
        // Match contracts by nhom / ban / maNhom / ad containing PA / Banca / DSO / PGB
        // normKey() returns UPPERCASE; keep these markers in the same case.
        // Otherwise Banca/PGB/DSO contracts disappear from both this card and Company AFYP.
        const paContracts = periodContracts.filter(c => {
          if (isPaOrBanca(c.nhom || '') || isPaOrBanca(c.ban || '') || isPaOrBanca(c.maNhom || '')) return true;
          // Match contracts with ad = 'Banca - PA' or contains 'Banca'
          const adNorm = normKey(c.ad || '');
          if (adNorm.includes('BANCAPA') || adNorm.includes('BANCA')) return true;
          // Match contracts with ban field containing PGB (PGB = Phát hành Banca)
          const banNorm = normKey(c.ban || '');
          if (banNorm.includes('PGB')) return true;
          const nhomNorm = normKey(c.nhom || '');
          if (nhomNorm.includes('BANCA') || nhomNorm.includes('DSO')) return true;
          const maNhomNorm = normKey(c.maNhom || '');
          if (maNhomNorm.includes('BANCA') || maNhomNorm.includes('DSO')) return true;
          return false;
        });

        // Add only contracts not already counted
        const newContracts = paContracts.filter(c => !bancaPaContractIds.has(c.id));
        newContracts.forEach(c => bancaPaContractIds.add(c.id));

        if (bancaPaPhong) {
          bancaPaPhong.afyp += newContracts.reduce((s, c) => s + num(c.afyp), 0);
          bancaPaIpSum += newContracts.reduce((s, c) => s + num(c.pdt10DT), 0);
          bancaPaPhong.lhd += newContracts.filter(c => num(c.tinhLuot3tr) >= activityRoundThreshold).length;
          bancaPaPhong.hdChuan += newContracts.filter(c => num(c.tinhLuot3tr) >= 12000000).length;
          bancaPaPhong.td += tvvInPeriodByPhong.get(phongStruct.maPhong) || 0;
          bancaPaPhong.tyTrong = bancaPaPhong.afyp > 0 ? (bancaPaIpSum / bancaPaPhong.afyp * 100) : 0;
        }
        continue;
      }

      // Regular phong with ADs
      const p: PhongData = { ten: pName, afyp: 0, kh: 0, lhd: 0, td: 0, hdChuan: 0, tyTrong: 0, activeTvv: 0, ads: [], noAds: false };
      let pIpSum = 0;

      const phongADs = adStructList.filter(a => a.maPhong === phongStruct.maPhong);

      phongADs.forEach(adStruct => {
        const adKey = adStruct.tenAD;
        const adNormKey = normKey(adKey);

        // Display short name ("AD Uy"); resolve full name ONLY for contract matching
        const displayName = adKey;
        const leader = rawData.leaders.find(l => normKey(l.agentName).includes(adNormKey) || adNormKey.includes(normKey(l.agentName)));
        const matchName = leader?.agentName || resolveAdName(adKey);
        const matchNormKey = normKey(matchName);

        // Find contracts for this AD — match by normalized name (both adKey and resolved full name)
        // Contracts' ad field stores FULL name (e.g. "Trương Quốc Uy"), adKey may be short ("AD Uy")
        const adContracts = periodContracts.filter(c => {
          // Mã Ban/Nhóm là khóa phân bổ chuẩn và có độ ưu tiên tuyệt đối.
          // Nếu hợp đồng có mã nhóm hợp lệ, chỉ AD được ánh xạ từ mã đó mới được nhận HĐ.
          // Không được fallback sang tên AD khi mã nhóm đang chỉ tới AD khác,
          // vì tên AD cũ/sai có thể làm một HĐ bị cộng cho nhiều AD.
          const groupCodes = [c.maBanNhom, c.maNhom]
            .map(value => String(value || '').trim())
            .filter(Boolean);
          const mappedGroup = groupCodes
            .map(code => bnToAdMap.get(code))
            .find(Boolean);
          if (mappedGroup) return mappedGroup.maAD === adStruct.maAD;
          if (groupCodes.length > 0) return false;

          // Chỉ dùng tên AD làm fallback cho dữ liệu legacy hoàn toàn không có mã nhóm.
          const cAdNorm = normKey(c.ad || '');
          if (!cAdNorm) return false;
          return cAdNorm === adNormKey || cAdNorm.includes(adNormKey) || adNormKey.includes(cAdNorm)
            || cAdNorm === matchNormKey || cAdNorm.includes(matchNormKey) || matchNormKey.includes(cAdNorm);
        });

        const afyp = adContracts.reduce((s, c) => s + num(c.afyp), 0);
        const ip = adContracts.reduce((s, c) => s + num(c.pdt10DT), 0);
        const lhd = adContracts.filter(c => num(c.tinhLuot3tr) >= activityRoundThreshold).length;
        const td = tvvInPeriodByAD.get(adStruct.maAD) || 0;
        const hdChuan = adContracts.filter(c => num(c.tinhLuot3tr) >= 12000000).length;
        const tyTrong = afyp > 0 ? (ip / afyp * 100) : 0;

        // Period KH for AD = Σ of AD's monthly values for months in selected period
        // (AD now uses 12 monthly inputs directly; ratio only applies to Nhóm)
        const adPeriodKh = periodMonths.reduce((s, m) => s + readAdMonthlyPlan(adStruct.maAD, m), 0);

        const d: ADData = { ten: displayName, managerKey: adKey, afyp, kh: adPeriodKh, lhd, td, hdChuan, tyTrong, activeTvv: activeTvvByAD.get(adStruct.maAD) || 0 };
        p.ads.push(d);
        p.afyp += afyp; p.kh += adPeriodKh; p.lhd += lhd; p.td += td; p.hdChuan += hdChuan; p.activeTvv += d.activeTvv;
        pIpSum += ip;
      });

      p.tyTrong = p.afyp > 0 ? (pIpSum / p.afyp * 100) : 0;
      phongs.push(p);
    }

    if (bancaPaPhong) {
      // Phần còn lại ngoài các AD thuộc Phòng kinh doanh được gom vào Banca - PA
      // để tổng SL TVV HĐ của các card luôn khớp chính xác với ô Công ty.
      const regularPhongActiveTvv = phongs.reduce((sum, p) => sum + p.activeTvv, 0);
      bancaPaPhong.activeTvv = Math.max(0, activeTvvTotal - regularPhongActiveTvv);
      phongs.push(bancaPaPhong);
    }

    // ========== Company total = SUM OF ALL PHONGS (ensure consistency) ==========
    // Tổng Công ty lấy đúng 1 lần mỗi hàng HĐ thuộc tháng nguồn.
    // Không cộng tổng theo AD/phòng vì một HĐ có thể match nhiều nhãn AD.
    const totalAFYP = periodContracts.reduce((sum, c) => sum + num(c.afyp), 0);
    const totalKH = phongs.reduce((s, p) => s + p.kh, 0);
    const totalLhd = periodContracts.filter(c => num(c.tinhLuot3tr) >= activityRoundThreshold).length;
    const totalTd = phongs.reduce((s, p) => s + p.td, 0);
    const totalHdChuan = periodContracts.filter(c => num(c.tinhLuot3tr) >= 12000000).length;

    const totalIP = periodContracts.reduce((s, c) => s + num(c.pdt10DT), 0);
    const slHD = periodContracts.length;
    const ipAfypRatio = totalAFYP > 0 ? (totalIP / totalAFYP) * 100 : 0;

    const total: TotalData = {
      afyp: totalAFYP,
      kh: totalKH,
      lhd: totalLhd,
      td: totalTd,
      hdChuan: totalHdChuan,
      tyTrong: ipAfypRatio,
      totalIP,
      slHD,
      nangSuat: totalLhd > 0 ? slHD / totalLhd : 0,
      doLonHD: slHD > 0 ? totalAFYP / slHD : 0,
    };

    return { total, phongs, periodContracts };
  }, [rawData, appData.carryoverContracts, overviewPeriod, kpiContractMode, onlineSettings, readYearPlanSetting, adStructList, phongStructList, banNhomStructList, tvvStructList, calYear]);

  /* Compute detail data */
  const detailData = useMemo(() => {
    if (!rawData) return [];
    const { contracts } = rawData;

    // Determine which months to include based on detailMonth filter
    let selectedMonths: number[];
    if (detailMonth === 'H1') selectedMonths = [1,2,3,4,5,6];
    else if (detailMonth === 'Q1') selectedMonths = [1,2,3];
    else if (detailMonth === 'Q2') selectedMonths = [4,5,6];
    else if (detailMonth === 'Q3') selectedMonths = [7,8,9];
    else if (detailMonth === 'Q4') selectedMonths = [10,11,12];
    else if (detailMonth === 'Y') selectedMonths = [1,2,3,4,5,6,7,8,9,10,11,12];
    else { const m = parseInt(detailMonth, 10); selectedMonths = m ? [m] : [1,2,3,4,5,6,7,8,9,10,11,12]; }

    // Get period contracts using getDoanhSoMonth (same as main dashboard)
    const yearContracts = contracts.filter(c => {
      const d = getDoanhSoMonth(c);
      return !isNaN(d.getTime()) && d.getFullYear() === calYear;
    });
    const periodContracts = yearContracts.filter(c => {
      const d = getDoanhSoMonth(c);
      return selectedMonths.includes(d.getMonth() + 1);
    });

    // Load BanNhom KH from settings (same as quan-ly)
    const nhomPlans = new Map<string, number>();
    banNhomStructList.forEach(bn => {
      const val = parseFloat(readYearPlanSetting(`nmc-kh-nhom-${bn.maBanNhom}`) || '0') || 0;
      nhomPlans.set(bn.maBanNhom, val);
    });

    // Build GroupDetail items from DB structure (Phong > AD > BanNhom)
    const items: GroupDetail[] = [];

    for (const phongStruct of phongStructList) {
      const phongADs = adStructList.filter(a => a.maPhong === phongStruct.maPhong);

      for (const adStruct of phongADs) {
        const adBannhoms = banNhomStructList.filter(bn => bn.maAD === adStruct.maAD);

        for (const bn of adBannhoms) {
          // Match contracts cho BanNhom bằng maBanNhom hoặc maNhom (strict, không fallback name).
          // Nếu contract không có maBanNhom/maNhom khớp → không cộng HĐ đó (để trống).
          const bnContracts = periodContracts.filter(c => {
            const cMaBN = c.maBanNhom || c.maNhom || '';
            return cMaBN === bn.maBanNhom;
          });

          const afyp = bnContracts.reduce((s, c) => s + num(c.afyp), 0);
          const afypTrd = Math.round(afyp / 1000000);

          // KH for this BanNhom — annual × monthly ratios for selected period
          const annualKh = nhomPlans.get(bn.maBanNhom) || 0;
          let periodKh = 0;
          if (annualKh > 0) {
            selectedMonths.forEach(m => {
              const mm = String(m).padStart(2, '0');
              const ratio = parseFloat(readYearPlanSetting(`nmc-kh-ratio-${mm}`) || '0') || 0;
              if (ratio > 0) periodKh += annualKh * ratio / 100;
            });
          }
          const khTrd = Math.round(periodKh / 1000000);
          // Tỷ lệ hoàn thành: dùng số AFYP và KH nguyên thủy (đ), KHÔNG dùng số đã làm tròn sang triệu đồng
          // để tránh sai lệch % khi AFYP/KH nhỏ (vd 10.5M / 8.3M = 126.5% thay vì 11/8 = 137.5%).
          const pct = periodKh > 0 ? (afyp / periodKh * 100) : 0;

          // Get TN (Trưởng Nhóm/Ban) từ DS TB/TN (leaders table) — KHÔNG dùng DS TVV
          // Match theo maNhom === bn.maBanNhom (cùng pattern với trang Quản lý)
          // KHÔNG fallback — nếu không có TN trong DS TB/TN thì để trống
          const tnLeader = rawData.leaders.find(l =>
            l.maNhom === bn.maBanNhom && isTBorTNPosition(l.position)
          );
          if (!tnLeader) continue;
          const tnName = tnLeader.agentName;

          items.push({
            name: bn.tenBanNhom,
            maBanNhom: bn.maBanNhom,
            tenAD: adStruct.tenAD,
            maAD: adStruct.maAD,
            tenPhong: phongStruct.tenPhong,
            maPhong: phongStruct.maPhong,
            afyp: afypTrd,
            kh: khTrd,
            pct,
            tnName,
            tnCode: tnLeader?.agentCode || '',
            afypAmount: afyp,
            planAmount: periodKh,
          });
        }
      }
    }

    items.sort((a, b) => b.pct - a.pct);
    return items;
  }, [rawData, detailMonth, calYear, banNhomStructList, adStructList, phongStructList, onlineSettings, readYearPlanSetting]);

  /* ============= AD detail popup data ============= */
  const adPopupData = useMemo(() => {
    if (!adPopup || !dashboard || !rawData) return null;

    // All BanNhom of this AD
    const adBannhoms = banNhomStructList.filter(bn => bn.maAD === adPopup.maAD);
    if (adBannhoms.length === 0) return null;

    // Selected nhóm (default first)
    const selectedMaBN = adPopupNhom && adBannhoms.some(bn => bn.maBanNhom === adPopupNhom)
      ? adPopupNhom
      : adBannhoms[0].maBanNhom;
    const selectedBN = adBannhoms.find(bn => bn.maBanNhom === selectedMaBN) || adBannhoms[0];

    // The popup must reconcile with the card that opened it. On the main view,
    // use the dashboard period; on the detail view, use the selected T/Q/H1/Y.
    // Previously this popup always used all year contracts and months 6-12,
    // causing a group card such as 102tr / 68tr = 148.5% to open as
    // 215.605tr / 720tr = 29.9%.
    const popupMonths = view === 'detail'
      ? getDetailPeriodMonths(detailMonth)
      : getPeriodMonths(overviewPeriod);
    const popupPeriodLabel = view === 'detail'
      ? getDetailPeriodLabel(detailMonth)
      : getPeriodLabel(overviewPeriod);
    const popupYearContracts = rawData.contracts.filter(c => {
      const d = getDoanhSoMonth(c);
      return !isNaN(d.getTime()) && d.getFullYear() === calYear && popupMonths.includes(d.getMonth() + 1);
    });

    // Contracts của nhóm đang chọn — match bằng maBanNhom || maNhom (đồng bộ với dashboard).
    // Dữ liệu hợp đồng đôi khi thiếu maBanNhom (trống) nhưng vẫn có maNhom → vẫn match được.
    const finalContracts = popupYearContracts.filter(c => {
      const cMaBN = c.maBanNhom || c.maNhom || '';
      return cMaBN === selectedBN.maBanNhom;
    });

    // Group metrics
    const afyp = finalContracts.reduce((s, c) => s + num(c.afyp), 0);
    const lhd = finalContracts.filter(c => num(c.tinhLuot3tr) >= activityRoundThreshold).length;
    const hdChuan = finalContracts.filter(c => num(c.tinhLuot3tr) >= 12000000).length;
    const slHD = finalContracts.length;
    const nangSuat = lhd > 0 ? slHD / lhd : 0;
    const doLonHD = slHD > 0 ? afyp / slHD : 0;

    // KH for the same period as the card (annual KH × monthly ratios).
    const annualKh = parseFloat(readYearPlanSetting(`nmc-kh-nhom-${selectedBN.maBanNhom}`) || '0') || 0;
    const periodKh = popupMonths.reduce((sum, month) => {
      const mm = String(month).padStart(2, '0');
      const ratio = parseFloat(readYearPlanSetting(`nmc-kh-ratio-${mm}`) || '0') || 0;
      return sum + (ratio > 0 ? annualKh * ratio / 100 : 0);
    }, 0);
    const tlht = periodKh > 0 ? (afyp / periodKh * 100) : 0;

    // TVV of nhóm
    const allTvv = tvvStructList.filter(t => t.maBanNhom === selectedBN.maBanNhom);
    const tvvMoi = allTvv.filter(t => {
      if (!t.ngayBatDau) return false;
      const d = new Date(t.ngayBatDau);
      return !isNaN(d.getTime()) && d.getFullYear() === calYear;
    }).length;
    const tvvConLai = allTvv.length - tvvMoi;
    const tvvTtn = allTvv.filter(t => {
      const n = normKey(t.chucVu);
      return n.includes('TIEN') || n.includes('TIENTRUONGNHOM');
    }).length;

    // Sort TVV by chucVu: TB → TN → TTN → TVV
    const getOrder = (cv: string): number => {
      const n = normKey(cv);
      if (n.includes('TRUONG') && n.includes('BAN')) return 1;
      if (n.includes('TRUONG') && n.includes('NHOM') && !n.includes('TIEN')) return 2;
      if (n.includes('TIEN') || n.includes('TIENTRUONGNHOM')) return 3;
      return 4;
    };
    const abbreviateChucVu = (cv: string): string => {
      const n = normKey(cv);
      if (n.includes('TRUONG') && n.includes('BAN')) return 'TB';
      if (n.includes('TRUONG') && n.includes('NHOM') && !n.includes('TIEN')) return 'TN';
      if (n.includes('TIEN')) return 'TTN';
      return 'TVV';
    };

    const sortedTvv = [...allTvv].sort((a, b) => {
      const ordA = getOrder(a.chucVu);
      const ordB = getOrder(b.chucVu);
      if (ordA !== ordB) return ordA - ordB;
      return a.agentName.localeCompare(b.agentName, 'vi');
    });

    // IP per month per TVV — CỘT CỐ ĐỊNH T6→T12 (yêu cầu 19/11/2026): bảng chi tiết
    // luôn hiển thị 7 cột IP tháng 6→12, tính theo agentCode, KHÔNG lọc qua
    // finalContracts (dữ liệu đôi khi thiếu maBanNhom) và KHÔNG phụ thuộc kỳ đang
    // xem (lấy hợp đồng cả năm, lọc tháng doanh số 6→12). Metrics nhóm (AFYP/KH/TLHT)
    // phía trên vẫn theo đúng kỳ của thẻ để không lệch số với card.
    // IP = sum của contract.pdt10DT theo tháng doanh số (issueDate, fallback effectiveDate).
    // Nếu pdt10DT = 0 → để 0 (không fallback sang fyp hay số khác).
    const IP_MONTHS_FIXED = [6, 7, 8, 9, 10, 11, 12];
    const ipYearContracts = rawData.contracts.filter(c => {
      const d = getDoanhSoMonth(c);
      return !isNaN(d.getTime()) && d.getFullYear() === calYear && IP_MONTHS_FIXED.includes(d.getMonth() + 1);
    });
    const months37 = IP_MONTHS_FIXED;
    const tvvTable = sortedTvv.map((t, idx) => {
      const ipByMonth: Record<number, number> = {};
      months37.forEach(m => {
        ipByMonth[m] = ipYearContracts
          .filter(c => c.agentCode === t.agentCode)
          .filter(c => {
            const d = getDoanhSoMonth(c);
            return !isNaN(d.getTime()) && (d.getMonth() + 1) === m;
          })
          .reduce((s, c) => s + num(c.pdt10DT), 0);
      });
      return {
        stt: idx + 1,
        agentCode: t.agentCode,
        agentName: t.agentName,
        chucVu: abbreviateChucVu(t.chucVu),
        ipByMonth,
        ipTotal: months37.reduce((s, m) => s + ipByMonth[m], 0),
      };
    });

    return {
      ad: adPopup,
      bannhoms: adBannhoms,
      selectedBN,
      periodLabel: popupPeriodLabel,
      groupInfo: {
        periodKh,
        afyp,
        tlht,
        lhd,
        hdChuan,
        td: tvvMoi,
        nangSuat,
        doLonHD,
        slHD,
        totalTvv: allTvv.length,
        tvvMoi,
        tvvTtn,
        tvvConLai,
      },
      tvvTable,
      months37,
    };
  }, [adPopup, adPopupNhom, dashboard, rawData, banNhomStructList, tvvStructList, onlineSettings, readYearPlanSetting, activityRoundThreshold, calYear, view, detailMonth, overviewPeriod]);


  /* ============= BANCA-PA detail popup data ============= */
  /* Popup cho phòng Banca - PA: KHÔNG có phần tổng hợp ở trên, chỉ có bảng chi tiết.
     Bao gồm TVV thuộc phòng Banca + phòng PA (hoặc nhóm PA).

     Filter (per user spec — đối chiếu trang Cấu trúc):
     - maBanNhom = U104101014  → Nhóm PA (user-confirmed: đây là mã nhóm PA)
     - maBanNhom = PA          → Phòng PA (bannhom "PA" → AD "PA" → Phòng PA)
     - maBanNhom = Banca       → Phòng Banca (bannhom "Banca" → AD "Banca" → Phòng Banca)
     - maBanNhom = A473DSO000  → Banca/DSO (Nguyễn Yến Linh)
     - maBanNhom = DSO         → Banca/DSO (variation) */
  const bancaPopupData = useMemo(() => {
    if (!dashboard || !rawData) return null;

    // Per user: U104101014 = mã nhóm PA. Plus Banca codes.
    const TARGET_BANNHOM_CODES = new Set(['U104101014', 'PA', 'BANCA', 'A473DSO000', 'DSO']);

    // Filter TVV by maBanNhom (case-insensitive, trim whitespace)
    const bancaTvvList: TVVStructItem[] = tvvStructList.filter(t => {
      const code = String(t.maBanNhom || '').trim().toUpperCase();
      return TARGET_BANNHOM_CODES.has(code);
    });

    // Sort TVV by chucVu: TB → TN → TTN → TVV
    const getOrder = (cv: string): number => {
      const n = normKey(cv);
      if (n.includes('TRUONG') && n.includes('BAN')) return 1;
      if (n.includes('TRUONG') && n.includes('NHOM') && !n.includes('TIEN')) return 2;
      if (n.includes('TIEN') || n.includes('TIENTRUONGNHOM')) return 3;
      return 4;
    };
    const abbreviateChucVu = (cv: string): string => {
      const n = normKey(cv);
      if (n.includes('TRUONG') && n.includes('BAN')) return 'TB';
      if (n.includes('TRUONG') && n.includes('NHOM') && !n.includes('TIEN')) return 'TN';
      if (n.includes('TIEN')) return 'TTN';
      return 'TVV';
    };

    const sortedTvv = [...bancaTvvList].sort((a, b) => {
      const ordA = getOrder(a.chucVu);
      const ordB = getOrder(b.chucVu);
      if (ordA !== ordB) return ordA - ordB;
      return a.agentName.localeCompare(b.agentName, 'vi');
    });

    // Reconcile the Banca/PA table with the same period as the card that opened it.
    const popupMonths = view === 'detail'
      ? getDetailPeriodMonths(detailMonth)
      : getPeriodMonths(overviewPeriod);
    const popupYearContracts = rawData.contracts.filter(c => {
      const d = getDoanhSoMonth(c);
      return !isNaN(d.getTime()) && d.getFullYear() === calYear && popupMonths.includes(d.getMonth() + 1);
    });

    const months37 = popupMonths;
    const tvvTable = sortedTvv.map((t, idx) => {
      const ipByMonth: Record<number, number> = {};
      months37.forEach(m => {
        ipByMonth[m] = popupYearContracts
          .filter(c => c.agentCode === t.agentCode)
          .filter(c => {
            const d = getDoanhSoMonth(c);
            return !isNaN(d.getTime()) && (d.getMonth() + 1) === m;
          })
          .reduce((s, c) => s + num(c.pdt10DT), 0);
      });
      return {
        stt: idx + 1,
        agentCode: t.agentCode,
        agentName: t.agentName,
        chucVu: abbreviateChucVu(t.chucVu),
        ipByMonth,
        ipTotal: months37.reduce((s, m) => s + ipByMonth[m], 0),
      };
    });

    return {
      tvvTable,
      months37,
      totalTvv: sortedTvv.length,
    };
  }, [dashboard, rawData, tvvStructList, calYear, view, detailMonth, overviewPeriod]);


  /* Monthly AFYP chart data */
  const chartData = useMemo(() => {
    if (!rawData) return [];
    const months: { month: number; label: string; afyp: number; kh: number }[] = [];
    const currentYear = calYear;

    // Use adStructList for KH calculation (same as quan-ly)
    // AD plan = Σ 12 monthly values (keys: nmc-kh-ad-${maAD}-t01..t12)
    const chartReadAdMonthlyPlan = (maAD: string, month: number): number => {
      const mm = String(month).padStart(2, '0');
      return parseFloat(readYearPlanSetting(`nmc-kh-ad-${maAD}-t${mm}`) || '0') || 0;
    };
    const chartReadAdAnnualPlan = (maAD: string): number => {
      let sum = 0;
      for (let m = 1; m <= 12; m++) sum += chartReadAdMonthlyPlan(maAD, m);
      return sum;
    };
    const chartAdPlans = new Map<string, number>();
    adStructList.forEach(ad => {
      chartAdPlans.set(ad.maAD, chartReadAdAnnualPlan(ad.maAD));
    });
    const chartTargetTong = adStructList.reduce((s, ad) => s + (chartAdPlans.get(ad.maAD) || 0), 0);

    for (let m = 1; m <= 12; m++) {
      const mContracts = rawData.contracts.filter(c => {
        const d = getDoanhSoMonth(c);
        return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() + 1 === m;
      });

      // Chart afyp = Σ afyp of ALL contracts in this month (same as quan-ly chart, line 4036)
      // Do NOT iterate adKeys and sum per-AD — that approach double-counts "Banca - PA"
      // contracts (matched by both "Banca" and "PA" adKeys via normKey().includes()).
      // Use the simple sum to match quan-ly exactly.
      const afyp = mContracts.reduce((s, c) => s + num(c.afyp), 0);

      // KH for this month = Σ all ADs' monthly value for this month (AD uses 12 monthly inputs directly)
      const kh = adStructList.reduce((s, ad) => s + chartReadAdMonthlyPlan(ad.maAD, m), 0);

      months.push({ month: m, label: `T${m}`, afyp, kh });
    }
    return months;
  }, [rawData, onlineSettings, adStructList, readYearPlanSetting, calYear]);

  /* Format ky label */
  const formatKyLabel = (ky: string) => {
    if (!ky) return '--';
    const monthMatch = ky.match(/(\d{2})$/);
    if (/^\d{4}-\d{2}$/.test(ky) && monthMatch) return `T${parseInt(monthMatch[1])}`;
    return ky.replace(/^\d{4}-/, '');
  };

  /* Calendar render data */
  const calendarRows = useMemo(() => {
    const monthNum = parseInt(calMonth, 10);
    if (!monthNum) return [];
    const daysInMonth = new Date(calYear, monthNum, 0).getDate();
    const rows: { day: number; weekday: number; events: CalendarEvent[]; isToday: boolean; isWeekend: boolean; isSunday: boolean }[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(calYear, monthNum - 1, day);
      const weekday = dateObj.getDay();
      const dateStr = `${calYear}-${calMonth}-${String(day).padStart(2, '0')}`;
      const dayEvents = calendarEvents.filter(e => e.date === dateStr && eventMatchesCalScope(e, calScope));
      rows.push({
        day, weekday, events: dayEvents,
        isToday: calYear === CUR_YEAR && day === NOW.getDate() && calMonth === CUR_MONTH,
        isWeekend: weekday === 6,
        isSunday: weekday === 0,
      });
    }
    return rows;
  }, [calMonth, calScope, calYear, CUR_YEAR, CUR_MONTH, calendarEvents, NOW]);

  const toggleDailyNewsCalendarEvent = useCallback(async (eventId: number) => {
    if (!adminAuthed) return;
    const next = dailyNewsMarkedEventIds.includes(eventId)
      ? dailyNewsMarkedEventIds.filter(id => id !== eventId)
      : [...dailyNewsMarkedEventIds, eventId];
    setDailyNewsMarkedEventIds(next);
    try {
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [DAILY_NEWS_MARKED_EVENTS_KEY]: JSON.stringify(next) }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) throw new Error('save failed');
      setOnlineSettings(prev => ({ ...prev, [DAILY_NEWS_MARKED_EVENTS_KEY]: JSON.stringify(next) }));
    } catch {
      setDailyNewsMarkedEventIds(dailyNewsMarkedEventIds);
      alert('Không thể lưu đánh dấu tin nhanh. Vui lòng thử lại.');
    }
  }, [adminAuthed, dailyNewsMarkedEventIds]);

  // Chương trình Sao Việt cũ đã kết thúc; giữ nguyên khu vực để nhập chương trình mới,
  // nhưng không phát hành ảnh/thông tin của chương trình trước ra màn hình người xem.
  const publishedHonourImages: Record<string, string> = {};

  /* Render AFYP Chart SVG — with KH line */
  const renderChart = () => {
    if (typeof window === 'undefined' || !chartData.some(d => d.afyp > 0 || d.kh > 0)) return null;

    const W = 600, H = 320;
    const padL = 68, padR = 20, padT = 30, padB = 40;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const maxVal = Math.max(1, ...chartData.map(d => Math.max(d.afyp, d.kh)));
    const niceMax = Math.pow(10, Math.floor(Math.log10(maxVal))) * (maxVal / Math.pow(10, Math.floor(Math.log10(maxVal))) > 5 ? 10 : maxVal / Math.pow(10, Math.floor(Math.log10(maxVal))) > 2 ? 5 : 2);
    const slotW = chartW / 12;
    const barW = slotW * 0.45;

    let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%">`;
    svg += '<defs>';
    svg += '<linearGradient id="barCyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>';
    svg += '<linearGradient id="barGreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#16a34a"/></linearGradient>';
    svg += '<linearGradient id="barGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/></linearGradient>';
    svg += '<linearGradient id="barRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f87171"/><stop offset="100%" stop-color="#dc2626"/></linearGradient>';
    svg += '<filter id="barShadow" x="-10%" y="-5%" width="120%" height="115%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.3"/></filter>';
    svg += '</defs>';

    for (let gi = 0; gi <= 5; gi++) {
      const gy = padT + chartH - (chartH * gi / 5);
      svg += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W-padR}" y2="${gy.toFixed(1)}" stroke="#1e3a5f" stroke-width="1" stroke-dasharray="${gi===0?'0':'4,4'}"/>`;
      const gVal = niceMax * gi / 5;
      svg += `<text x="${padL-8}" y="${(gy+4).toFixed(1)}" fill="#6b8aaa" font-size="11" text-anchor="end" font-family="inherit">${fmtShort(gVal)}</text>`;
    }

    // KH line points
    const khLinePoints: string[] = [];
    chartData.forEach((d, mi) => {
      const cx = padL + slotW * mi + slotW / 2;
      if (d.kh > 0) {
        const khH = d.kh / niceMax * chartH;
        khLinePoints.push(`${cx.toFixed(1)},${(padT+chartH-khH).toFixed(1)}`);
      }
    });

    // AFYP bars
    const afypLinePoints: string[] = [];
    chartData.forEach((d, mi) => {
      const cx = padL + slotW * mi + slotW / 2;
      if (d.afyp > 0) {
        const afypH = d.afyp / niceMax * chartH;
        const khPct = d.kh > 0 ? (d.afyp / d.kh * 100) : 0;
        const gradId = khPct >= 100 ? 'barGreen' : khPct >= 70 ? 'barGold' : 'barCyan';
        const barX = cx - barW / 2;
        svg += `<rect x="${barX.toFixed(1)}" y="${(padT+chartH-afypH).toFixed(1)}" width="${barW.toFixed(1)}" height="${afypH.toFixed(1)}" rx="4" fill="url(#${gradId})" filter="url(#barShadow)"/>`;
        svg += `<text x="${cx.toFixed(1)}" y="${(padT+chartH-afypH-8).toFixed(1)}" fill="#fbbf24" font-size="10" font-weight="700" text-anchor="middle" font-family="inherit">${fmtShort(d.afyp)}</text>`;
        afypLinePoints.push(`${cx.toFixed(1)},${(padT+chartH-afypH).toFixed(1)}`);
      }
      svg += `<text x="${cx.toFixed(1)}" y="${H-12}" fill="#8faabe" font-size="11" text-anchor="middle" font-weight="600" font-family="inherit">${d.label}</text>`;
    });

    // KH line
    if (khLinePoints.length > 1) {
      svg += `<polyline points="${khLinePoints.join(' ')}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="6,3"/>`;
      khLinePoints.forEach(pt => {
        const [cx, cy] = pt.split(',');
        svg += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#0b1a2e" stroke="#f59e0b" stroke-width="2"/>`;
      });
    }

    // AFYP trend line
    if (afypLinePoints.length > 1) {
      svg += `<polyline points="${afypLinePoints.join(' ')}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    }

    svg += '</svg>';
    return svg;
  };

  /* Render helpers */
  const pct = dashboard ? (dashboard.total.kh ? (dashboard.total.afyp / dashboard.total.kh * 100) : 0) : 0;
  const cp = Math.min(pct, 100);
  // The selected data year controls historical views. After the calendar
  // rolls into 2027, viewing 2026 must still expose all twelve 2026 months.
  const selectedMonthNumber = calYear === CUR_YEAR ? Number(CUR_MONTH) : 12;
  const currentMonthKey = `${calYear}-${String(selectedMonthNumber).padStart(2, '0')}`;
  useEffect(() => {
    if (tamthuMonthKey !== 'carryover' && !tamthuMonthKey.startsWith(`${calYear}-`)) {
      setTamthuMonthKey(currentMonthKey);
      setTamthuNhomFilter('');
      setTamthuNameFilter('');
    }
  }, [calYear, currentMonthKey, tamthuMonthKey]);
  const kpiContracts = rawData?.contracts || [];
  const tamthuIsCarryover = tamthuMonthKey === 'carryover';
  const carryoverMonthNumber = Number(CUR_MONTH) === 1 ? 12 : Number(CUR_MONTH) - 1;
  const tamthuIsCurrentMonth = tamthuMonthKey === currentMonthKey;
  const tamthuRowsWithResolvedGroup = useMemo(() => {
    const codeKey = (value: string | null | undefined) => String(value || '').trim().toUpperCase();
    const groupNameByCode = new Map<string, string>();
    banNhomStructList.forEach((group) => {
      const code = codeKey(group.maBanNhom);
      const name = String(group.tenBanNhom || '').trim();
      if (code && name) groupNameByCode.set(code, name);
    });

    const groupCodeByAgent = new Map<string, string>();
    tvvStructList.forEach((tvv) => {
      const agentCode = codeKey(tvv.agentCode);
      const groupCode = codeKey(tvv.maBanNhom);
      if (agentCode && groupCode && !groupCodeByAgent.has(agentCode)) {
        groupCodeByAgent.set(agentCode, groupCode);
      }
    });

    const usableGroupName = (groupCode: string) => {
      if (!groupCode) return '';
      const name = groupNameByCode.get(groupCode) || '';
      // Some auto-created structure rows use the machine code as the name.
      // Do not present such codes as if they were a real group name.
      if (codeKey(name) === groupCode && /\d/.test(groupCode)) return '';
      return name;
    };

    return tamthuDetailRows.map((contract) => {
      const sourceGroupName = String(contract.nhom || '').trim();
      if (sourceGroupName) return { ...contract, resolvedNhom: sourceGroupName };

      const agentGroupCode = groupCodeByAgent.get(codeKey(contract.agentCode)) || '';
      const sourceGroupCode = codeKey(contract.maNhom);
      const resolvedNhom = usableGroupName(agentGroupCode)
        || usableGroupName(sourceGroupCode)
        || 'Chưa phân nhóm';
      return { ...contract, resolvedNhom };
    });
  }, [tamthuDetailRows, banNhomStructList, tvvStructList]);
  const tamthuHistoricalRows = useMemo(() => {
    if (tamthuMonthKey === currentMonthKey || tamthuIsCarryover) return [] as Array<TamthuDetailRow & { resolvedNhom: string }>;
    const targetMonth = new Date(calYear, Number(tamthuMonthKey.slice(5)) - 1, 1);
    const dateText = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString('vi-VN') : '';
    return kpiContracts
      .filter((contract) => { const month = getDoanhSoMonth(contract); return month.getFullYear() === targetMonth.getFullYear() && month.getMonth() === targetMonth.getMonth(); })
      .map((contract, index) => ({
        rowNo: index + 1, nhom: contract.nhom || '', maNhom: contract.maNhom || contract.maBanNhom || '',
        agentCode: contract.agentCode || '', agentName: contract.agentName || '', effectiveDate: dateText(contract.effectiveDate), issueDate: dateText(contract.issueDate),
        pdt: Number(contract.pdt10DT || 0), afyp: Number(contract.afyp || 0), contractStatus: contract.contractStatus || '', nguonDuLieu: contract.nguonDuLieu || '', resolvedNhom: contract.nhom || 'Chưa phân nhóm',
      }));
  }, [kpiContracts, tamthuMonthKey, currentMonthKey, calYear, tamthuIsCarryover]);
  const tamthuCarryoverRows = useMemo(() => (appData?.carryoverContracts || [])
    .filter((contract: any) => String(contract.carryoverMonth || '') === currentMonthKey)
    .map((contract: any, index: number) => ({
    rowNo: index + 1, nhom: contract.nhom || '', maNhom: contract.maNhom || contract.maBanNhom || '', agentCode: contract.agentCode || '', agentName: contract.agentName || '',
    effectiveDate: contract.effectiveDate ? new Date(contract.effectiveDate).toLocaleDateString('vi-VN') : '', issueDate: contract.issueDate ? new Date(contract.issueDate).toLocaleDateString('vi-VN') : '',
    pdt: Number(contract.pdt10DT || 0), afyp: Number(contract.afyp || 0), contractStatus: contract.contractStatus || '', nguonDuLieu: contract.nguonDuLieu || '', resolvedNhom: contract.nhom || 'Chưa phân nhóm',
  })), [appData?.carryoverContracts, currentMonthKey]);
  const tamthuContracts = useMemo(() => {
    // Tháng hiện tại dùng snapshot Tạm thu; tháng lịch sử lấy đúng kỳ từ mục Doanh số.
    const records = tamthuIsCarryover ? tamthuCarryoverRows : tamthuMonthKey === currentMonthKey ? tamthuRowsWithResolvedGroup : tamthuHistoricalRows;
    const query = tamthuNameFilter.trim().toLocaleLowerCase('vi-VN');
    return records.filter((contract) => {
      const nhom = contract.resolvedNhom;
      if (tamthuNhomFilter && nhom !== tamthuNhomFilter) return false;
      if (!query) return true;
      return [contract.agentName, contract.agentCode]
        .some((value) => String(value || '').toLocaleLowerCase('vi-VN').includes(query));
    });
  }, [tamthuRowsWithResolvedGroup, tamthuHistoricalRows, tamthuCarryoverRows, tamthuMonthKey, currentMonthKey, tamthuIsCarryover, tamthuNhomFilter, tamthuNameFilter]);
  const tamthuSortedContracts = useMemo(() => [...tamthuContracts].sort((a, b) => {
    const parse = (value: string) => { const m = String(value || '').match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/); return m ? new Date(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), Number(m[2]) - 1, Number(m[1])).getTime() : Number.MAX_SAFE_INTEGER; };
    return parse(a.effectiveDate) - parse(b.effectiveDate);
  }), [tamthuContracts]);
  const tamthuNhomOptions = useMemo(() => Array.from(new Set(
    tamthuContracts.map((contract) => contract.resolvedNhom)
  )).sort((a, b) => a.localeCompare(b, 'vi')), [tamthuContracts]);
  const tamthuAfypTotal = useMemo(() => tamthuContracts.reduce((sum, contract) => sum + num(contract.afyp), 0), [tamthuContracts]);

  const dailyNews = useMemo(() => {
    const todayKey = `${CUR_YEAR}-${CUR_MONTH}-${String(NOW.getDate()).padStart(2, '0')}`;
    const todayRows = tamthuRowsWithResolvedGroup.filter(row => toDateKey(row.effectiveDate) === todayKey && num(row.afyp) > 0);
    const groupTotals = new Map<string, number>();
    todayRows.forEach(row => {
      const group = row.resolvedNhom || row.nhom || 'Chưa phân nhóm';
      groupTotals.set(group, (groupTotals.get(group) || 0) + num(row.afyp));
    });
    const topGroups = Array.from(groupTotals.entries()).map(([name, afyp]) => ({ name, afyp }))
      .sort((a, b) => b.afyp - a.afyp || a.name.localeCompare(b.name, 'vi')).slice(0, 3);
    const tvvRows = todayRows.map(row => ({ name: row.agentName || row.agentCode || 'Chưa xác định', afyp: num(row.afyp), group: row.resolvedNhom || row.nhom || '' }))
      .sort((a, b) => b.afyp - a.afyp || a.name.localeCompare(b.name, 'vi'));
    const markedPlans = calendarEvents.filter(event => dailyNewsMarkedEventIds.includes(event.id) && event.title.trim())
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    return { topGroups, tvvRows, markedPlans, hasSales: todayRows.length > 0 };
  }, [CUR_YEAR, CUR_MONTH, NOW, tamthuRowsWithResolvedGroup, calendarEvents, dailyNewsMarkedEventIds]);

  /* Detail top 3 */
  const top3Items = detailData.filter(x => x.kh > 0).slice(0, 3);
  const top3Order = [top3Items.length > 1 ? top3Items[1] : null, top3Items[0] || null, top3Items.length > 2 ? top3Items[2] : null];
  const crowns = [<Award key="a" size={14} />, <Crown key="c" size={14} />, <Medal key="m" size={14} />];
  const cls3 = ['t3-silver', 't3-gold', 't3-bronze'];

  /* AD list for detail filter — derived from detailData */
  const detailAdList = useMemo(() => {
    const map = new Map<string, { maAD: string; tenAD: string }>();
    detailData.forEach(item => {
      if (!map.has(item.maAD)) map.set(item.maAD, { maAD: item.maAD, tenAD: item.tenAD });
    });
    return Array.from(map.values());
  }, [detailData]);

  /* Filtered detail data (by selected AD) */
  const filteredDetailData = useMemo(() => {
    if (detailAdFilter === 'all') return detailData;
    return detailData.filter(item => item.maAD === detailAdFilter);
  }, [detailData, detailAdFilter]);

  const exportGroupDetailExcel = async () => {
    if (standalone || !adminAuthed || detailExporting || filteredDetailData.length === 0) return;
    setDetailExporting(true);
    // Snapshot the visible period/filter before loading the Excel module.
    const rows = filteredDetailData;
    const period = detailMonth === 'Y' ? `NĂM ${calYear}`
      : detailMonth === 'H1' ? `6T ĐẦU ${calYear}`
      : detailMonth.startsWith('Q') ? `${detailMonth}/${calYear}`
      : `T${parseInt(detailMonth, 10)}/${calYear}`;
    try {
      const XLSX = await import('xlsx-js-style');
      const sheet = XLSX.utils.aoa_to_sheet([
        ['STT', 'NHÓM', 'MÃ TN', 'HỌ TÊN TN', `KẾ HOẠCH ${period}`, `THỰC HIỆN ${period}`, 'TỶ LỆ HT (%)'],
        ...rows.map((item, index) => [
          index + 1, item.name, item.tnCode, item.tnName,
          item.planAmount, item.afypAmount, item.pct / 100,
        ]),
      ]);
      sheet['!cols'] = [8, 28, 18, 32, 26, 26, 18].map(wch => ({ wch }));
      sheet['!autofilter'] = { ref: `A1:G${rows.length + 1}` };
      sheet['!rows'] = [{ hpt: 32 }];
      for (let row = 0; row <= rows.length; row++) {
        for (let col = 0; col < 7; col++) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
          if (!cell) continue;
          cell.s = {
            font: { name: 'Arial', sz: 11, bold: row === 0, color: { rgb: row === 0 ? 'FFFFFF' : '16324F' } },
            fill: { fgColor: { rgb: row === 0 ? '16324F' : row % 2 ? 'EFF6FC' : 'FFFFFF' } },
            alignment: { vertical: 'center', horizontal: row === 0 || col === 0 || col === 2 ? 'center' : col >= 4 ? 'right' : 'left', wrapText: row === 0 },
            border: { bottom: { style: 'thin', color: { rgb: 'D7E3EF' } } },
          };
          if (row > 0 && (col === 4 || col === 5)) cell.z = '#,##0.##';
          if (row > 0 && col === 6) cell.z = '0.0%';
        }
      }
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, 'Chi tiet ban nhom');
      XLSX.writeFile(workbook, `ChiTietBanNhom_${period.replace(/[ /]+/g, '_')}.xlsx`);
    } catch (error) {
      console.error('Group detail Excel export failed', error);
      alert('Không thể tải Excel. Vui lòng thử lại.');
    } finally {
      setDetailExporting(false);
    }
  };

  const renderDailyNews = (visibilityClass: string) => {
    const medal = ['①', '②', '③'];
    return (
      <section className={`daily-news ${visibilityClass}`} aria-label="Vinh danh trong ngày">
        <div className="daily-news-head"><Trophy size={15} /> Vinh danh trong ngày</div>
        <div className="daily-news-grid">
          {dailyNews.hasSales && <div className="daily-news-card daily-news-card--groups">
            <div className="daily-news-card-title">Vinh danh nhóm hôm nay</div>
            {dailyNews.topGroups.map((item, index) => <div className="daily-news-rank" key={item.name}>
              <span className="daily-news-medal">{medal[index]}</span><span title={item.name}>{item.name}</span><span className="daily-news-value">{fmt(item.afyp)} đ</span>
            </div>)}
          </div>}
          {dailyNews.hasSales && <div className="daily-news-card daily-news-card--tvv">
            <div className="daily-news-card-title">Vinh danh TVV hôm nay</div>
            {dailyNews.tvvRows.map((item, index) => <div className="daily-news-rank" key={`${item.name}-${index}`}>
              <span className="daily-news-medal">★</span><span title={item.group ? `${item.name} · ${item.group}` : item.name}>{item.name}</span><span className="daily-news-value">{fmt(item.afyp)} đ</span>
            </div>)}
          </div>}
          {!dailyNews.hasSales && (
            <div className="daily-news-empty">Hôm nay chưa có dữ liệu vinh danh.</div>
          )}
        </div>
      </section>
    );
  };

  const renderKpiInformation = (visibilityClass: string) => (
    <section className={`kpi-info-section ${visibilityClass}`} aria-label="Thông tin cần biết">
      <div className="kpi-info-heading"><BookOpen size={15} /> Thông tin cần biết</div>
      <div className="kpi-info-grid desktop-info-grid">
        <KpiContestNotice />
        <div className="kpi-info-plan">
          <div className="kpi-info-plan-title"><CalendarDays size={14} /> Kế hoạch khung</div>
          {dailyNews.markedPlans.length > 0 ? (
            <div className="daily-news-ticker"><div className="daily-news-ticker-track">
              {[...dailyNews.markedPlans, ...dailyNews.markedPlans].map((event, index) => <div className="daily-news-ticker-item" key={`${event.id}-${index}`}>
                <span aria-hidden="true">📌</span><span className="daily-news-ticker-date">{new Date(event.date).toLocaleDateString('vi-VN')}</span><span>{event.title}</span>
              </div>)}
            </div></div>
          ) : <div className="daily-news-empty">Chưa có kế hoạch khung sắp tới.</div>}
        </div>
      </div>
    </section>
  );

  return (
    <div className="kpi-app">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {/* Bg-scene đã bỏ — dùng chung SpaceBackground (xám + vân tổ ong) từ layout.tsx */}

      {/* ===== APP LOADER GATE =====
          Fullscreen splash gate — chờ tải xong toàn bộ dữ liệu (AppDataProvider)
          mới cho vào UI chính. Nếu load lỗi, hiện nút 'Thử lại'.
          Áp dụng cho cả main app (/kpi, /kpi-standalone) và kpi-app standalone (angiang2026-nhom.vercel.app). */}
      <AppLoader variant="kpi" show={appDataLoading || !kpiDataReady} error={loadError} onRetry={reload} />

      {/* ===== KPI EMBEDDED SHEET OVERLAY =====
          Khi user bấm 1 trong 3 nút (Thi đua / Chính sách / CLB Sao Việt),
          nội dung sẽ được mở NGAY TRONG KPI app bằng iframe đến /quan-ly?sheet=xxx&from=kpi.
          - /quan-ly đã có logic ẩn sidebar + Cài đặt khi from=kpi → user chỉ xem đúng sheet đó.
          - Nếu đang ở standalone domain (không phải /kpi path), fallback mở tab mới.
          - Có nút Back để quay về dashboard KPI. */}
      {kpiSheet !== 'home' && (
        <div className="kpi-embed-overlay" role="dialog" aria-modal="true">
          <KpiEmbeddedHeader
            title={kpiSheet === 'saoviet' ? 'Thi đua' : kpiSheet === 'report' ? 'Chính Sách 2026' : kpiSheet === 'cskk-2026' ? 'Chính Sách Khuyến Khích 2026' : kpiSheet === 'clb-saoviet' ? 'CLB Sao Việt' : kpiLinkTitle}
            icon={kpiSheet === 'saoviet' ? <Flag size={16} /> : kpiSheet === 'report' || kpiSheet === 'cskk-2026' ? <BookOpen size={16} /> : kpiSheet === 'clb-saoviet' ? <Star size={16} /> : <span aria-hidden="true">↗</span>}
            onBack={closeKpiSheet}
            showOpenButton={!standalone}
            onOpenNewTab={() => {
              const url = kpiSheet === 'link' ? kpiLinkUrl : buildMainUrl(`/quan-ly?sheet=${kpiSheet}&admin=1&from=kpi&year=${calYear}`, standalone);
              window.open(url, '_blank', 'noopener,noreferrer');
            }}
          />
          <div className="kpi-embed-body">
            {kpiEmbedLoading && (
              <div className="kpi-embed-loader" role="status" aria-live="polite" aria-label="Đang tải nội dung">
                <div className="kpi-embed-loader-card">
                  <div className="kpi-embed-loader-mark" aria-hidden="true"><span /><span /><span /><span /></div>
                  <strong>ĐANG TẢI DỮ LIỆU</strong>
                  <span>{kpiEmbedSlow ? 'Máy chủ đang xử lý, vui lòng chờ thêm...' : 'Đang tải, vui lòng chờ...'}</span>
                  <div className="kpi-embed-loader-progress" aria-hidden="true"><span /></div>
                </div>
              </div>
            )}
            <iframe
              ref={kpiIframeRef}
              key={kpiSheet}
              src={kpiSheet === 'link' ? kpiLinkUrl : buildMainUrl('/quan-ly?sheet=' + kpiSheet + (standalone ? '&from=kpi' : '&admin=1&from=kpi') + `&year=${calYear}`, standalone)}
              title={kpiSheet === 'link' ? kpiLinkTitle : kpiSheet === 'saoviet' ? 'Thi đua' : kpiSheet === 'report' ? 'Chính Sách 2026' : kpiSheet === 'cskk-2026' ? 'Chính Sách Khuyến Khích 2026' : 'CLB Sao Việt'}
              className="kpi-embed-iframe"
              loading="eager"
              allow="fullscreen"
              onLoad={() => {
                // KPI_LINKED_MIN_VISIBLE_MS chỉ còn là mốc tương thích build;
                // không được dùng để ẩn loading trước khi sheet báo sẵn sàng.
                if (kpiSheet === 'link') setKpiEmbedLoading(false);
              }}
              // /quan-ly tự gửi nmc:kpi-embedded-ready sau khi dữ liệu và nội dung
              // chương trình đã render xong; không ẩn loading chỉ vì iframe đã load HTML.
              style={{
                visibility: kpiEmbedLoading ? 'hidden' : 'visible',
                opacity: kpiEmbedLoading ? 0 : 1,
                pointerEvents: kpiEmbedLoading ? 'none' : 'auto',
                transition: 'opacity .16s ease-out',
              }}
            />
          </div>
        </div>
      )}

      {quickLinkDraft && kpiAdminAuthed && (
        <div className="kpi-quick-link-modal" role="dialog" aria-modal="true" aria-label="Thêm liên kết nhanh">
          <form className="kpi-quick-link-card" onSubmit={(event) => { event.preventDefault(); void saveQuickLink(); }}>
            <h2>Thêm liên kết nhanh</h2>
            <label>Tiêu đề nút<input autoFocus value={quickLinkDraft.title} onChange={(event) => setQuickLinkDraft({ ...quickLinkDraft, title: event.target.value })} placeholder="Ví dụ: Tra cứu hợp đồng" /></label>
            <label>Link kết<input value={quickLinkDraft.url} onChange={(event) => setQuickLinkDraft({ ...quickLinkDraft, url: event.target.value })} placeholder="https://..." /></label>
            <label>Màu của nút<select value={quickLinkDraft.color} onChange={(event) => setQuickLinkDraft({ ...quickLinkDraft, color: event.target.value })}>{QUICK_LINK_COLORS.map(color => <option key={color.value} value={color.value}>{color.label}</option>)}</select></label>
            <div className="kpi-quick-link-card-actions"><button type="button" className="kpi-quick-link-cancel" onClick={() => setQuickLinkDraft(null)}>Hủy</button><button type="submit" className="kpi-quick-link-save">Lưu liên kết</button></div>
          </form>
        </div>
      )}
      {quickLinkNotice && (
        <div className="kpi-quick-link-modal" role="alertdialog" aria-modal="true">
          <div className="kpi-quick-link-card"><h2>Liên kết đang bị khóa</h2><p style={{ color: '#d5e9ef', fontSize: 13, lineHeight: 1.5 }}>Đã khóa bởi Admin.</p><div className="kpi-quick-link-card-actions"><button type="button" className="kpi-quick-link-save" onClick={() => setQuickLinkNotice(null)}>Đã hiểu</button></div></div>
        </div>
      )}

      <div className="app-wrap">
        {/* ===== MAIN VIEW ===== */}
        <section className={`view ${view === 'main' ? 'active' : ''}`} id="view-main" role="main">
          <header>
            <div className="main-header">
              {/* Nút back:
                  - KPI0 (standalone=false): LUÔN hiển thị, bấm về `/` (main app)
                    (trước đây chỉ hiện khi adminAuthed → sai, vì admin vào từ main app
                     nhưng chưa login admin trên /kpi sẽ mất nút back)
                  - KPI tách (standalone=true): KHÔNG hiển thị (user không được về main app) */}
              <div>
                <h1 className="hero-title">Tiến Độ Kinh Doanh</h1>
                <p className="hero-sub">Bảo Việt Nhân Thọ An Giang</p>
              </div>
              {/* Icon khóa quản trị KPI (nhỏ, góc phải trang chính) — mở khóa → hiện nút cài ảnh đại diện nhóm */}
              <button
                type="button"
                className={`kpi-admin-btn${kpiAdminAuthed ? ' authed' : ''}`}
                onClick={() => {
                  if (kpiAdminAuthed) { lockKpiAdmin(); }
                  else { setKpiAdminPass(''); setKpiAdminError(false); setKpiAdminPromptOpen(true); }
                }}
                title={kpiAdminAuthed ? 'Quản trị: đang mở khóa (bấm để khóa lại)' : 'Đăng nhập quản trị'}
                aria-label="Quản trị KPI"
              >
                <LockKeyhole size={15} />
              </button>
            </div>
             <div className={`ctrl-bar${noticeEnabled && noticeContent ? ' has-notice' : ''}`}>
              <div className={`ctrl-select-wrap desktop-period-filter ${periodDropdownOpen ? 'open' : ''}`}>
                <button type="button" className={`ctrl-select ctrl-select-period${overviewPeriod === 'carryover' ? ' carryover-active' : ''}`} aria-label="Chọn kỳ xem" onClick={() => setPeriodDropdownOpen(!periodDropdownOpen)}>
                  <CalendarDays size={14} className="ctrl-icon" />
                  <span className="ctrl-period-label">{overviewPeriod === 'carryover' ? `HĐ tồn tháng ${carryoverMonthNumber}` : overviewPeriod.startsWith('month-') ? `T${overviewPeriod.split('-')[1]}` : overviewPeriod.startsWith('q') ? overviewPeriod.replace('q', 'Q').toUpperCase() : overviewPeriod === 'h1' ? 'H1' : overviewPeriod === 'h2' ? 'H2' : overviewPeriod === 'year' ? 'Năm' : 'T?'}</span>
                </button>
                <div className="ctrl-select-popup" role="listbox">
                  <p style={{ gridColumn: '1/-1', fontSize: '10px', fontWeight: 800, color: '#9db3d2', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '2px 0' }}>Tháng</p>
                  {Array.from({ length: 12 }, (_, i) => { const key = `month-${i + 1}`; return <button key={key} className={`ctrl-select-opt ${overviewPeriod === key ? 'on' : ''}`} onClick={() => { setOverviewPeriod(key); setPeriodDropdownOpen(false); }}>T{i + 1}</button>; })}
                  <p style={{ gridColumn: '1/-1', fontSize: '10px', fontWeight: 800, color: '#9db3d2', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '2px 0', marginTop: '4px' }}>Quý</p>
                  {(['q1', 'q2', 'q3', 'q4'] as const).map(q => <button key={q} className={`ctrl-select-opt ${overviewPeriod === q ? 'on' : ''}`} onClick={() => { setOverviewPeriod(q); setPeriodDropdownOpen(false); }}>{q.replace('q', 'Q').toUpperCase()}</button>)}
                  <p style={{ gridColumn: '1/-1', fontSize: '10px', fontWeight: 800, color: '#9db3d2', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '2px 0', marginTop: '4px' }}>Khác</p>
                  <button className={`ctrl-select-opt ${overviewPeriod === 'h1' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('h1'); setPeriodDropdownOpen(false); }}>H1</button>
                  <button className={`ctrl-select-opt ${overviewPeriod === 'h2' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('h2'); setPeriodDropdownOpen(false); }}>H2</button>
                  <button className={`ctrl-select-opt ${overviewPeriod === 'year' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('year'); setPeriodDropdownOpen(false); }}>Cả năm</button>
                  <button className={`ctrl-select-opt carryover-option ${overviewPeriod === 'carryover' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('carryover'); setPeriodDropdownOpen(false); }}>HĐ tồn tháng {carryoverMonthNumber}</button>
                </div>
              </div>
              <div className="kpi-contract-mode-switch desktop-mode-switch" role="group" aria-label="Chế độ tính số liệu KPI">
                <button type="button" className={`kpi-contract-mode-btn tamthu${kpiContractMode === 'tamthu' ? ' active' : ''}`} aria-pressed={kpiContractMode === 'tamthu'} onClick={() => setKpiContractMode('tamthu')}>Tạm thu</button>
                <button type="button" className={`kpi-contract-mode-btn phathanh${kpiContractMode === 'phathanh' ? ' active' : ''}`} aria-pressed={kpiContractMode === 'phathanh'} onClick={() => setKpiContractMode('phathanh')}>Phát hành</button>
              </div>
              {noticeEnabled && noticeContent && (
                <div className="kpi-notice-banner" role="marquee" aria-live="polite" aria-label="Thông báo KPI">
                  <span
                    className="kpi-notice-marquee"
                    dangerouslySetInnerHTML={{ __html: noticeContent }}
                  />
                </div>
              )}
            </div>
          </header>

          {loading && (
            <div id="skeleton-main">
              <div className="skel skel-cty" />
              <div className="skel skel-phong" />
              <div className="skel skel-ad" />
              <div className="skel skel-ad" />
              <div className="skel skel-phong" />
            </div>
          )}

          {error && (
            <div className="error-state">
              <p>Không thể tải dữ liệu. Vui lòng thử lại.</p>
              <button className="btn-sync" onClick={fetchData}>Thử lại</button>
            </div>
          )}

          {dashboard && !loading && (
            <>
              {/* Company Card (Mobile) — chỉ hiển thị mobile, ẩn desktop để tránh trùng với .dsk-company */}
              <div id="kpi-company" className="mobile-only">
                <div className={`kpi-card kpi-cty anim-in${glowCls(pct)}`}>
                  <div className={`ctrl-select-wrap company-period-pin ${periodDropdownOpen ? 'open' : ''}`}>
                       <button type="button" className="ctrl-select" aria-label="Chọn kỳ xem" onClick={() => setPeriodDropdownOpen(!periodDropdownOpen)}>
                         <CalendarDays size={13} className="ctrl-icon" />
                         <span className="ctrl-period-label">{overviewPeriod === 'carryover' ? `HĐ tồn tháng ${carryoverMonthNumber}` : overviewPeriod.startsWith('month-') ? `T${overviewPeriod.split('-')[1]}` : overviewPeriod.startsWith('q') ? overviewPeriod.replace('q', 'Q').toUpperCase() : overviewPeriod === 'h1' ? 'H1' : overviewPeriod === 'h2' ? 'H2' : overviewPeriod === 'year' ? 'Năm' : 'T?'}</span>
                       </button>
                       <div className="ctrl-select-popup" role="listbox">
                         <p style={{ gridColumn: '1/-1', fontSize: '10px', fontWeight: 800, color: '#9db3d2', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '2px 0' }}>Tháng</p>
                         {Array.from({ length: 12 }, (_, i) => { const key = `month-${i + 1}`; return <button key={key} className={`ctrl-select-opt ${overviewPeriod === key ? 'on' : ''}`} onClick={() => { setOverviewPeriod(key); setPeriodDropdownOpen(false); }}>T{i + 1}</button>; })}
                         <p style={{ gridColumn: '1/-1', fontSize: '10px', fontWeight: 800, color: '#9db3d2', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '2px 0', marginTop: '4px' }}>Quý</p>
                         {(['q1', 'q2', 'q3', 'q4'] as const).map(q => <button key={q} className={`ctrl-select-opt ${overviewPeriod === q ? 'on' : ''}`} onClick={() => { setOverviewPeriod(q); setPeriodDropdownOpen(false); }}>{q.replace('q', 'Q').toUpperCase()}</button>)}
                         <p style={{ gridColumn: '1/-1', fontSize: '10px', fontWeight: 800, color: '#9db3d2', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '2px 0', marginTop: '4px' }}>Khác</p>
                         <button className={`ctrl-select-opt ${overviewPeriod === 'h1' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('h1'); setPeriodDropdownOpen(false); }}>H1</button>
                         <button className={`ctrl-select-opt ${overviewPeriod === 'h2' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('h2'); setPeriodDropdownOpen(false); }}>H2</button>
                         <button className={`ctrl-select-opt ${overviewPeriod === 'year' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('year'); setPeriodDropdownOpen(false); }}>Cả năm</button>
                         <button className={`ctrl-select-opt carryover-option ${overviewPeriod === 'carryover' ? 'on' : ''}`} onClick={() => { setOverviewPeriod('carryover'); setPeriodDropdownOpen(false); }}>HĐ tồn tháng {carryoverMonthNumber}</button>
                       </div>
                  <div className="kpi-contract-mode-switch" role="group" aria-label="Chế độ tính số liệu KPI">
                    <button type="button" className={`kpi-contract-mode-btn tamthu${kpiContractMode === 'tamthu' ? ' active' : ''}`} aria-pressed={kpiContractMode === 'tamthu'} onClick={() => setKpiContractMode('tamthu')}>Tạm thu</button>
                    <button type="button" className={`kpi-contract-mode-btn phathanh${kpiContractMode === 'phathanh' ? ' active' : ''}`} aria-pressed={kpiContractMode === 'phathanh'} onClick={() => setKpiContractMode('phathanh')}>Phát hành</button>
                  </div>
                  </div>
                  <div className="cty-inner">
                    <div className="cty-head">
                      <div className="cty-name"><Trophy size={16} style={{ color: '#ffc46b' }} /><span>Công Ty</span></div>
                      <div className="cty-pct-num"><AnimPct value={pct} /></div>
                    </div>
                    <div className="cty-body">
                      <div className="afyp-kh-row">
                        <span className="afyp-big" style={{ fontSize: 'clamp(1.6rem, 5.5vw, 2.4rem)' }}>{fmt(dashboard.total.afyp)}<span style={{ fontSize: '0.4em', fontWeight: 600, color: '#8ab8e0', marginLeft: 3 }}>đ</span></span>
                        {dashboard.total.kh > 0 && <span className="kh-small">/{fmt(Math.round(dashboard.total.kh))}<span style={{ fontSize: '0.75em', color: '#6ab0e8', marginLeft: 2 }}>đ</span></span>}
                      </div>
                      {dashboard.total.kh > 0 && <div className="cty-progress"><div className="cty-progress-fill" style={{ width: `${cp}%` }} /></div>}
                    </div>
                    <div className="cty-stats">
                      <div className="cty-stat hd"><div className="cty-stat-label">LƯỢT HĐ</div><div className="cty-stat-val"><AnimNum value={dashboard.total.lhd} /></div></div>
                      <div className="cty-stat td"><div className="cty-stat-label">TUYỂN DỤNG</div><div className="cty-stat-val"><AnimNum value={dashboard.total.td} /></div></div>
                      <div className="cty-stat chuan"><div className="cty-stat-label">Lượt HĐC</div><div className="cty-stat-val"><AnimNum value={dashboard.total.hdChuan} /></div></div>
                      <div className="cty-stat ip"><div className="cty-stat-label">%IP</div><div className="cty-stat-val">{Math.round(dashboard.total.tyTrong)}</div></div>
                      <div className="cty-stat ns"><div className="cty-stat-label">NĂNG SUẤT</div><div className="cty-stat-val">{dashboard.total.nangSuat.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div></div>
                      <div className="cty-stat dl"><div className="cty-stat-label">ĐLHĐ <span className="cty-stat-sub">(TRĐ)</span></div><div className="cty-stat-val">{(dashboard.total.doLonHD / 1000000).toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</div></div>
                      <div className="cty-stat sl"><div className="cty-stat-label">SỐ LƯỢNG HĐ</div><div className="cty-stat-val"><AnimNum value={dashboard.total.slHD} /></div></div>
                      <div className="cty-stat tbtn"><div className="cty-stat-label">SL TVV HĐ</div><div className="cty-stat-val">{activeTvvCount}</div></div>
                    </div>

                  </div>
                </div>

                {/* Desktop Company Strip đã được chuyển vào trong .split-center (cột trái của desktop-split) */}
              </div>

              {/* Navigation Grid — mobile: 2 rows × 3 cols = 6 buttons */}
              <nav className="nav-grid mobile-only" aria-label="Điều hướng">
                <button className="nav-btn nav-detail" onClick={() => { setDetailAdFilter('all'); setDetailAdDropdownOpen(false); setView('detail'); window.scrollTo({ top: 0, behavior: 'auto' }); }}>
                  <span className="nav-icon"><BarChart3 size={14} /></span> <span className="nav-label">Chi tiết nhóm</span>
                </button>
                <button type="button" className="nav-btn nav-policy" onClick={() => openKpiSheet('cskk-2026')}>
                  <span className="nav-icon"><BookOpen size={14} /></span> <span className="nav-label">Chính sách khuyến khích</span>
                </button>
                <button type="button" className="nav-btn nav-target-reg" onClick={() => { setView('tamthu-detail'); window.scrollTo({ top: 0, behavior: 'auto' }); }}>
                  <span className="nav-icon"><Clipboard size={14} /></span> <span className="nav-label">Chi Tiết Tạm Thu</span>
                </button>
                <button type="button" className="nav-btn nav-policy" onClick={() => openKpiSheet('report')}>
                  <span className="nav-icon"><CalendarDays size={14} /></span> <span className="nav-label">Chính sách 2026</span>
                </button>
                <button type="button" className="nav-btn nav-clb" onClick={() => openKpiSheet('clb-saoviet')}>
                  <span className="nav-icon"><Star size={14} /></span> <span className="nav-label">CLB Sao Việt</span>
                </button>
                <button type="button" className="nav-btn nav-race" onClick={() => openKpiSheet('saoviet')}>
                  <span className="nav-icon"><Flag size={14} /></span> <span className="nav-label">Thi đua</span>
                </button>
              </nav>

              {/* Region Divider - Mobile (clickable to collapse) */}
              <div
                className={`region-divider mobile-only is-collapse-btn${khuVucCollapsed ? ' collapsed' : ''}`}
              >
                <button type="button" className="region-divider-title" onClick={requestKhuVucToggle} aria-expanded={!khuVucCollapsed} aria-controls="kpi-region-mobile">
                  <span className="region-chevron" aria-hidden="true" />
                  TIẾN ĐỘ KHU VỰC
                </button>
                <button type="button" className="cskk-region-btn" onClick={(event) => { event.stopPropagation(); setView('calendar'); window.scrollTo({ top: 0, behavior: 'auto' }); }} aria-label="Mở Kế hoạch khung">
                  <CalendarDays size={14} /> KẾ HOẠCH KHUNG
                </button>
              </div>
              <div className="mobile-only">
                {renderQuickLinks('mobile-only')}
                {renderKpiInformation('mobile-only')}
              </div>

              {/* Mobile Region - Redesign as table-style cards (collapsible)
                  User fix: chỉ thu gọn cards (incl. Banca card), KHÔNG ẩn banca-imgs-section
                  và target-reg-section ở dưới. */}
              <div className={`khuvuc-region mobile-only${khuVucCollapsed ? ' collapsed' : ''}`} id="kpi-region-mobile">
              <div className="rg-wrap mobile-only">
                {dashboard.phongs.map((phong, pi) => {
                  const pPct = phong.kh ? (phong.afyp / phong.kh * 100) : 0;
                  const pCp = Math.min(pPct, 100);
                  const pProgStart = progressColor(Math.max(pPct - 24, 0));
                  const pProgEnd = progressColor(pPct);
                  const pAfypTrd = Math.round(phong.afyp / 1000000);
                  const pKhTrd = Math.round(phong.kh / 1000000);
                  const pCls = phong.noAds ? 'is-banca' : '';
                  const glowClsStr = glowCls(pPct);
                  const isBanca = !!phong.noAds;
                  return (
                    <Fragment key={pi}>
                      {isBanca && <div className="banca-separator" aria-hidden="true" />}
                      <div
                        className={`rg-card ${pCls} anim-in${glowClsStr}${isBanca ? ' is-clickable' : ''}`}
                        style={{ animationDelay: `${pi * 60}ms` }}
                        onClick={isBanca ? () => setBancaPopupOpen(true) : undefined}
                      >
                      {/* Header: tên phòng + %KH trên góc phải (như cũ) */}
                      <div className="rg-head">
                        <div className="rg-head-left">
                          <Clipboard size={14} style={{ color: '#fff', flexShrink: 0 }} />
                          <span className="rg-head-name">{phong.ten}</span>
                        </div>
                        {!phong.noAds && phong.kh > 0 && <span className="rg-head-pct"><AnimPct value={pPct} /></span>}
                        {isBanca && <span className="rg-head-hint">Xem chi tiết TVV →</span>}
                      </div>
                      {/* AFYP row: AFYP + KH inline (1 bên, như cũ) — đơn vị đ */}
                      {(phong.afyp > 0 || phong.noAds) && (
                        <div className="rg-afyp-row">
                          <span className="rg-afyp"><AnimNum value={phong.afyp} /><span className="rg-afyp-unit">đ</span></span>
                          {phong.noAds ? (
                            <span className="rg-banca-tvv-count">SL TVV: {phong.tvvCount ?? 0}</span>
                          ) : (
                            pKhTrd > 0 && <span className="rg-kh">KH: {fmt(phong.kh)} đ</span>
                          )}
                        </div>
                      )}
                      {/* Progress bar (no % overlay — như cũ) */}
                      {!phong.noAds && phong.kh > 0 && (
                        <div className="rg-prog"><div className="rg-prog-fill" style={{ width: `${pCp}%`, background: `linear-gradient(90deg,${pProgStart},${pProgEnd})` }} /></div>
                      )}
                      {/* Summary 4 stats: Lượt HĐ / Tuyển dụng / HĐ chuẩn / Tỷ trọng IP (BỎ AFYP — đã có ở dòng trên) */}
                      <div className={`rg-summary${phong.noAds ? ' rg-summary-banca' : ''}`}>
                        <div className="rg-sum-cell">
                          <div className="rg-sum-label">Lượt</div>
                          <div className="rg-sum-val hd"><AnimNum value={phong.lhd} /></div>
                        </div>
                        {!phong.noAds && (
                        <div className="rg-sum-cell">
                          <div className="rg-sum-label">Tuyển dụng</div>
                          <div className="rg-sum-val td"><AnimNum value={phong.td} /></div>
                        </div>
                        )}
                        <div className="rg-sum-cell">
                          <div className="rg-sum-label">HĐ chuẩn</div>
                          <div className="rg-sum-val chuan"><AnimNum value={phong.hdChuan} /></div>
                        </div>
                        {!phong.noAds && (
                        <div className="rg-sum-cell">
                          <div className="rg-sum-label">Tỷ trọng IP</div>
                          <div className="rg-sum-val ip">{fmtTyTrong(phong.tyTrong)}</div>
                        </div>
                        )}
                        <div className="rg-sum-cell">
                          <div className="rg-sum-label">SL TVV HĐ</div>
                          <div className="rg-sum-val active-tvv"><AnimNum value={phong.activeTvv} /></div>
                        </div>
                      </div>
                      {/* Thin separator (thay cho dòng Tỷ trọng IP riêng) */}
                      <div className="rg-divider" />
                      {/* AD Table */}
                      {!phong.noAds && phong.ads.length > 0 && (
                        <div className="rg-ad-wrap">
                          <table className="rg-ad-table">
                            <thead>
                              <tr>
                                <th>AD</th>
                                <th>AFYP</th>
                                <th>LƯỢT</th>
                                <th>TD</th>
                                <th>HĐC</th>
                                <th>IP%</th>
                                <th>SL TVV HĐ</th>
                              </tr>
                            </thead>
                            <tbody>
                              {phong.ads.map((ad, ai) => {
                                const aPct = ad.kh ? (ad.afyp / ad.kh * 100) : 0;
                                const aCp = Math.min(aPct, 100);
                                const aPctCls = pctClass(aPct);
                                const aGlow = aPct >= 100 ? 'rg-ad-glow' : '';
                                const adStructForPopup = adStructList.find(a => a.tenAD === ad.managerKey);
                                const adAvatarId = adStructForPopup?.maAD || ad.managerKey;
                                const adAvatarUrl = adAvatars[adAvatarId];
                                const adAvatarIsUploading = adAvatarUploading === adAvatarId;
                                const canOpenPopup = !!adStructForPopup;
                                const openAdPopup = (e: React.MouseEvent) => {
                                  if (!adStructForPopup) return;
                                  const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
                                  const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
                                  setAdPopupNhom(null);
                                  setAdPopup({
                                    maAD: adStructForPopup.maAD,
                                    tenAD: ad.ten,
                                    originX: e.clientX - vw / 2,
                                    originY: e.clientY - vh / 2,
                                  });
                                };
                                return (
                                  <tr
                                    key={ai}
                                    className={`rg-ad-data-row ${aGlow}${canOpenPopup ? ' rg-ad-row-clickable' : ''}`}
                                    style={{ background: `linear-gradient(90deg, ${progressTint(aPct)} 0%, ${progressTint(aPct)} ${aCp}%, transparent ${aCp}%, transparent 100%)` }}
                                    onClick={openAdPopup}
                                  >
                                    <td>
                                      <div className="rg-ad-main-cell">
                                        <span className="rg-ad-avatar" aria-hidden={!kpiAdminAuthed}>
                                          {adAvatarUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={adAvatarUrl} alt="" />
                                          ) : (
                                            <span className="rg-ad-avatar-ph">{grpAvatarInitials(ad.ten)}</span>
                                          )}
                                          {adAvatarIsUploading && <span className="rg-ad-avatar-updating" />}
                                          {kpiAdminAuthed && (
                                            <span className="rg-ad-avatar-admin">
                                              <button
                                                type="button"
                                                className="rg-ad-avatar-edit"
                                                title="Cài ảnh đại diện AD"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  adAvatarTargetRef.current = adAvatarId;
                                                  adAvatarFileRef.current?.click();
                                                }}
                                              >
                                                <Settings size={10} />
                                              </button>
                                              {adAvatarUrl && (
                                                <button
                                                  type="button"
                                                  className="rg-ad-avatar-edit rg-ad-avatar-del"
                                                  title="Xóa ảnh đại diện AD"
                                                  onClick={(e) => { e.stopPropagation(); void deleteAdAvatar(adAvatarId); }}
                                                >
                                                  <X size={10} />
                                                </button>
                                              )}
                                            </span>
                                          )}
                                        </span>
                                        {kpiAdminAuthed && (
                                          <button
                                            type="button"
                                            className="rg-ad-avatar-upload-label"
                                            title={adAvatarUrl ? 'Đổi ảnh đại diện AD' : 'Thêm ảnh đại diện AD'}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              adAvatarTargetRef.current = adAvatarId;
                                              adAvatarFileRef.current?.click();
                                            }}
                                          >
                                            {adAvatarUrl ? 'Đổi ảnh' : '+ Ảnh AD'}
                                          </button>
                                        )}
                                      <div className="rg-ad-name-cell">
                                        <span className="rg-ad-name-line">
                                          <span className="rg-ad-name">{ad.ten}</span>
                                          <span className={`rg-ad-name-pct ${aPctCls}`}>({Math.round(aPct)}%)</span>
                                        </span>
                                      </div>
                                      </div>
                                    </td>
                                    <td><div className="rg-ad-afyp-cell"><span className="rg-ad-afyp">{fmt(ad.afyp)}<span className="rg-ad-afyp-unit">đ</span></span>{ad.kh > 0 && <span className="rg-ad-afyp-plan">KH: {fmt(ad.kh)}đ</span>}</div></td>
                                    <td className="rg-ad-val lhd">{ad.lhd}</td>
                                    <td className="rg-ad-val td">{ad.td}</td>
                                    <td className="rg-ad-val hdc">{ad.hdChuan}</td>
                                    <td className="rg-ad-val ip">{Math.round(ad.tyTrong)}%</td>
                                    <td className="rg-ad-val active-tvv">{ad.activeTvv}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                    </Fragment>
                  );
                })}
              </div>
              </div>{/* end khuvuc-region mobile — chỉ chứa cards (incl banca) */}

              {/* === VINH DANH (3 Bạch Kim + 20 Hạng Vàng) ===
                  User request: sau card BANCA, thêm 1 khoảng trống cỡ 50% màn hình
                  chứa các hình tròn nhỏ. Chỉ admin thấy ô trống để upload.
                  Non-admin không thấy gì (không hiển thị khung trống).
                  User fix (v2): bố trí so le, to nhỏ ngẫu hứng như bức tường vinh danh.
                  50% ô trống phía trên chứa ảnh, 50% phía dưới để trống. */}
              {renderDailyNews('mobile-only')}
              {(
                <div className={`banca-imgs-section mobile-only${Object.keys(publishedHonourImages).length === 0 ? ' is-empty' : ''}`}>
                  <div className="banca-imgs-header">
                    <div className="banca-imgs-title">✦ Vinh Danh Ngôi Sao</div>
                    <button
                      onClick={() => setBancaImgAdminOpen(true)}
                      style={{
                        display: adminAuthed ? undefined : 'none', padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(255,215,107,.30)',
                        background: 'rgba(255,215,107,.10)', color: '#ffd76b', fontSize: 10, fontWeight: 700,
                        cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '.05em',
                      }}
                    >
                      ⚙ Cài đặt ảnh
                    </button>
                  </div>
                  {/* Vinh danh: Bạch Kim 2 dòng, Vàng 5 dòng; người xem không thấy ô trống. */}
                  <div className="banca-imgs-wall">
                    {[
  { id: 'platinum', label: 'Sao Việt Bạch Kim', indices: honourOrder.slice(0, HONOUR_PLATINUM_COUNT) },
  { id: 'gold', label: 'Sao Việt Hạng Vàng', indices: honourOrder.slice(HONOUR_PLATINUM_COUNT) },
].map(({ id, label, indices }) => {
  const rows = getVisibleHonourRows(indices, id as 'platinum' | 'gold', adminAuthed, publishedHonourImages);
  if (rows.length === 0) return null;
  return (
    <section className={`honour-tier ${id}`} key={id}>
      <div className="honour-tier-title">{label}</div>
      <div className={`honour-image-grid${id === 'gold' ? ' honour-gold-pyramid' : ''}`}>
        {rows.map((row, rowIndex) => (
          <div className={id === 'gold' ? `honour-gold-row honour-gold-row-${row.length}` : 'honour-platinum-row'} key={`${id}-row-${rowIndex}`}>
          {row.map((i) => {
          const idx = String(i + 1).padStart(2, '0');
          const key = `kpi-banca-img-${idx}`;
          const url = publishedHonourImages[key];
          const isUploading = bancaImgUploading === key;
          return (
            <div
              key={key}
              className={`banca-img-cell${isUploading ? ' is-uploading' : ''}`}
              onClick={() => {
                if (url && !isUploading) setBancaProfileOpenKey(key);
              }}
              title={url ? 'Xem thông tin vinh danh' : undefined}
            >
              {url ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`${id === 'platinum' ? 'Bạch Kim' : 'Vàng'} ${idx}`} />
                  {adminAuthed && <button className="banca-img-del" onClick={(e) => { e.stopPropagation(); deleteBancaImage(key); }} title="Xóa ảnh">×</button>}
                </>
              ) : (
                <span className="banca-img-placeholder">+{idx}</span>
              )}
            </div>
          );
          })}
          </div>
        ))}
      </div>
    </section>
  );
})}
                  </div>
                  {adminAuthed && Object.keys(publishedHonourImages).length === 0 && (
                    <div className="banca-img-empty-hint">Chưa có ảnh nào. Bấm vào ô tròn hoặc nút "Cài đặt ảnh" để upload.</div>
                  )}
                  {/* 50% bottom — empty space theo yêu cầu user */}
                  <div className="banca-imgs-bottom-empty" />
                </div>
              )}

              {/* Đã gỡ chức năng đăng ký mục tiêu. */}

              {/* Desktop Split Layout: 2 cột — TRÁI (3fr): 5 nút nav + công ty + biểu đồ | PHẢI (1fr): 4 phòng dọc (bằng nhau, fill height) */}
              <div className="desktop-split">
                <div className="split-left" id="split-company" />
                <div className="split-center" id="split-chart">
                  {/* Navigation Grid — 6 nút đều nhau trên desktop */}
                  <nav className="nav-grid dsk-nav" aria-label="Điều hướng">
                    <button className="nav-btn nav-detail" onClick={() => { setDetailAdFilter('all'); setDetailAdDropdownOpen(false); setView('detail'); window.scrollTo({ top: 0, behavior: 'auto' }); }}>
                      <span className="nav-icon"><BarChart3 size={14} /></span> Chi tiết nhóm
                    </button>
                    <button type="button" className="nav-btn nav-policy" onClick={() => openKpiSheet('cskk-2026')}>
                      <span className="nav-icon"><BookOpen size={14} /></span> Chính sách khuyến khích
                    </button>
                    <button type="button" className="nav-btn nav-target-reg" onClick={() => { setView('tamthu-detail'); window.scrollTo({ top: 0, behavior: 'auto' }); }} style={{ background: 'linear-gradient(135deg,#0e6988,#0a405f)', color: '#fff' }}>
                      <span className="nav-icon"><Clipboard size={14} /></span> Chi Tiết Tạm Thu
                    </button>
                    <button type="button" className="nav-btn nav-policy" onClick={() => openKpiSheet('report')}>
                      <span className="nav-icon"><CalendarDays size={14} /></span> Chính sách 2026
                    </button>
                    <button type="button" className="nav-btn nav-clb" onClick={() => openKpiSheet('clb-saoviet')}>
                      <span className="nav-icon"><Star size={14} /></span> CLB Sao Việt
                    </button>
                    <button type="button" className="nav-btn nav-race" onClick={() => openKpiSheet('saoviet')}>
                      <span className="nav-icon"><Flag size={14} /></span> Thi đua
                    </button>
                    <button type="button" className="region-divider-title nav-desktop-secondary nav-region-progress" onClick={requestKhuVucToggle} aria-expanded={!khuVucCollapsed} aria-controls="kpi-region-desktop">
                      <span className="region-chevron" aria-hidden="true" /> TIẾN ĐỘ KHU VỰC
                    </button>
                    <button type="button" className="cskk-region-btn nav-desktop-secondary nav-frame-plan" onClick={(event) => { event.stopPropagation(); setView('calendar'); window.scrollTo({ top: 0, behavior: 'auto' }); }} aria-label="Mở Kế hoạch khung">
                      <CalendarDays size={14} /> KẾ HOẠCH KHUNG
                    </button>
                  </nav>
                  {/* Company strip (đã bỏ nền tổng, các ô tách biệt) */}
                  <div className="dsk-company">
                    <div className="dsk-cty-top">
                      <div className="dsk-cty-left">
                        <div className="dsk-cty-main-head"><Trophy size={13} style={{ color: '#fff' }} /><span className="dsk-cty-main-label">Công Ty</span></div>
                        <div className="dsk-cty-main-body">
                          <div className="dsk-cty-pct"><AnimPct value={pct} /></div>
                          {dashboard.total.kh > 0 && <div className="dsk-cty-prog-wrap"><div className="dsk-cty-prog"><div className="dsk-cty-prog-fill" style={{ width: `${cp}%` }} /></div></div>}
                          <div className="dsk-cty-afyp">{fmt(dashboard.total.afyp)}<span style={{ fontSize: '0.4em', fontWeight: 600, color: '#8ab8e0', marginLeft: 3 }}>đ</span></div>
                          {dashboard.total.kh > 0 && <div className="dsk-cty-kh">/ KH: {fmt(Math.round(dashboard.total.kh))}đ</div>}
                        </div>
                      </div>
                      <div className="dsk-cty-right">
                        <div className="dsk-cty-tier">
                          <div className="dsk-cty-kpi hd"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">LƯỢT HĐ</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val"><AnimNum value={dashboard.total.lhd} /></div></div></div>
                          <div className="dsk-cty-kpi td"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">TUYỂN DỤNG</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val"><AnimNum value={dashboard.total.td} /></div></div></div>
                          <div className="dsk-cty-kpi chuan"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">LƯỢT HĐ CHUẨN</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val"><AnimNum value={dashboard.total.hdChuan} /></div></div></div>
                          <div className="dsk-cty-kpi ip"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">TỶ TRỌNG IP</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val">{Math.round(dashboard.total.tyTrong)}</div></div></div>
                        </div>
                        <div className="dsk-cty-tier">
                          <div className="dsk-cty-kpi ns"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">NĂNG SUẤT</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val">{dashboard.total.nangSuat.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div></div></div>
                          <div className="dsk-cty-kpi dl"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">ĐỘ LỚN HĐ <span className="dsk-cty-kpi-sub">(TRĐ)</span></span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val">{(dashboard.total.doLonHD / 1000000).toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</div></div></div>
                          <div className="dsk-cty-kpi sl"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">SỐ LƯỢNG HĐ</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val"><AnimNum value={dashboard.total.slHD} /></div></div></div>
                          <div className="dsk-cty-kpi tbtn"><div className="dsk-cty-kpi-head"><span className="dsk-cty-kpi-label">SL TVV HĐ</span></div><div className="dsk-cty-kpi-body"><div className="dsk-cty-kpi-val">{activeTvvCount}</div></div></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Biểu đồ AFYP — nằm dưới company strip ở cột trái */}
                  <div className="afyp-chart-wrap">
                    <div className="afyp-chart-title"><BarChart3 size={14} style={{ color: '#38bdf8' }} /> Biến động AFYP theo tháng</div>
                    <div className="afyp-chart-summary">
                      <div className="sum-item"><div className="sum-label">Tổng AFYP (T1-T{CUR_MONTH})</div><div className="sum-val">{fmtBig(chartData.slice(0, parseInt(CUR_MONTH)).reduce((s,d) => s+d.afyp, 0))}</div></div>
                      <div className="sum-item"><div className="sum-label">Tháng cao nhất</div><div className="sum-val">{fmtBig(Math.max(...chartData.map(d => d.afyp)))}</div></div>
                      <div className="sum-item"><div className="sum-label">TB/tháng</div><div className="sum-val">{fmtBig(chartData.slice(0, Math.min(12, parseInt(CUR_MONTH, 10) || 1)).reduce((s,d) => s+d.afyp, 0) / Math.min(12, parseInt(CUR_MONTH, 10) || 1))}</div></div>
                    </div>
                    <div className="afyp-chart" dangerouslySetInnerHTML={{ __html: renderChart() || '' }} />
                    <div className="chart-legend">
                      <div className="legend-item"><div className="legend-dot" style={{ background: 'linear-gradient(180deg,#38bdf8,#0284c7)' }} />AFYP Thực hiện</div>
                      <div className="legend-item"><div className="legend-dot" style={{ background: 'linear-gradient(180deg,#4ade80,#16a34a)' }} />Đạt KH</div>
                      <div className="legend-item"><div className="legend-dot" style={{ background: '#f59e0b', borderRadius: '50%' }} />Kế hoạch</div>
                      <div className="legend-item"><div className="legend-dot" style={{ background: '#38bdf8', borderRadius: '50%' }} />Xu hướng</div>
                    </div>
                  </div>
                {/* Desktop: biểu đồ và vinh danh hiển thị song song */}
                {renderKpiInformation('desktop-only')}
                {renderDailyNews('desktop-only')}
                <div className="desktop-honour-layout">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Banca images section (admin only) — desktop */}
                    {(
                      <div className={`banca-imgs-section${Object.keys(publishedHonourImages).length === 0 ? ' is-empty' : ''}`}>
                        <div className="banca-imgs-header">
                          <div className="banca-imgs-title">✦ Vinh Danh Ngôi Sao</div>
                          <button
                            onClick={() => setBancaImgAdminOpen(true)}
                            style={{
                              display: adminAuthed ? undefined : 'none', padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(255,215,107,.30)',
                              background: 'rgba(255,215,107,.10)', color: '#ffd76b', fontSize: 10, fontWeight: 700,
                              cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '.05em',
                            }}
                          >
                            ⚙ Cài đặt ảnh
                          </button>
                        </div>
                        <div className="banca-imgs-wall">
                          {[
  { id: 'platinum', label: 'Sao Việt Bạch Kim', indices: honourOrder.slice(0, HONOUR_PLATINUM_COUNT) },
  { id: 'gold', label: 'Sao Việt Hạng Vàng', indices: honourOrder.slice(HONOUR_PLATINUM_COUNT) },
].map(({ id, label, indices }) => {
  const rows = getVisibleHonourRows(indices, id as 'platinum' | 'gold', adminAuthed, publishedHonourImages);
  if (rows.length === 0) return null;
  return (
    <section className={`honour-tier ${id}`} key={id}>
      <div className="honour-tier-title">{label}</div>
      <div className={`honour-image-grid${id === 'gold' ? ' honour-gold-pyramid' : ''}`}>
        {rows.map((row, rowIndex) => (
          <div className={id === 'gold' ? `honour-gold-row honour-gold-row-${row.length}` : 'honour-platinum-row'} key={`${id}-row-${rowIndex}`}>
          {row.map((i) => {
          const idx = String(i + 1).padStart(2, '0');
          const key = `kpi-banca-img-${idx}`;
          const url = publishedHonourImages[key];
          const isUploading = bancaImgUploading === key;
          return (
            <div
              key={key}
              className={`banca-img-cell${isUploading ? ' is-uploading' : ''}`}
              onClick={() => {
                if (!adminAuthed || isUploading) return;
                if (url && !confirm('Thay ảnh này?')) return;
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/*';
                input.onchange = (e: any) => {
                  const file = e.target.files?.[0];
                  if (file) uploadBancaImage(key, file);
                };
                input.click();
              }}
              title={adminAuthed ? (url ? 'Click để thay ảnh' : 'Click để upload ảnh') : undefined}
            >
              {url ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`${id === 'platinum' ? 'Bạch Kim' : 'Vàng'} ${idx}`} />
                  {adminAuthed && <button className="banca-img-del" onClick={(e) => { e.stopPropagation(); deleteBancaImage(key); }} title="Xóa ảnh">×</button>}
                </>
              ) : (
                <span className="banca-img-placeholder">+{idx}</span>
              )}
            </div>
          );
          })}
          </div>
        ))}
      </div>
    </section>
  );
})}
                        </div>
                        {adminAuthed && Object.keys(publishedHonourImages).length === 0 && (
                          <div className="banca-img-empty-hint">Chưa có ảnh nào. Bấm vào ô tròn hoặc nút "Cài đặt ảnh" để upload.</div>
                        )}
                        <div className="honour-divider" aria-hidden="true" />
                      </div>
                    )}
                    {/* Đã gỡ chức năng đăng ký mục tiêu. */}
                  </div>
                </div>
                </div>
                {/* Desktop: only split-right (cards) is collapsible.
                    Banca images + target reg button stay visible below. */}
                <div className={`khuvuc-region${khuVucCollapsed ? ' collapsed' : ''}`} style={{ gridColumn: '2 / 3' }} id="kpi-region-desktop">
                <div className="split-right" id="split-depts">
                    {dashboard.phongs.map((phong, pi) => {
                      const pPct = phong.kh ? (phong.afyp / phong.kh * 100) : 0;
                      const pCp = Math.min(pPct, 100);
                      const progStart = progressColor(Math.max(pPct - 24, 0));
                      const progEnd = progressColor(pPct);
                      const afypTrd = Math.round(phong.afyp / 1000000);
                      const khTrd = Math.round(phong.kh / 1000000);
                      const isBanca = !!phong.noAds;

                      return (
                        <div className="dept-section" key={pi}>
                          {isBanca && <div className="banca-separator" aria-hidden="true" />}
                          {/* Mobile Phong Card - HIDDEN, replaced by rg-card */}
                          {false && (
                          <div className={`kpi-card kpi-phong ${phong.noAds ? 'banca ' : ''}anim-in${glowCls(pPct)}`} style={{ animationDelay: `${pi * 60}ms` }}>
                            <div className="phong-inner">
                              {/* Main Indicator Card */}
                              <div className="phong-main-card">
                                <div className="phong-main-head">
                                  <span className="phong-main-name"><Clipboard size={13} style={{ color: '#fff' }} />{phong.ten}</span>
                                  {!phong.noAds && <span className="phong-main-pct"><AnimPct value={pPct} /></span>}
                                </div>
                                <div className="phong-main-body">
                                  <div className="phong-main-afyp-row">
                                    <span className="phong-main-afyp"><AnimNum value={phong.afyp} /></span>
                                    {!phong.noAds && <span className="phong-main-kh">/{fmt(phong.kh)}đ</span>}
                                  </div>
                                  {!phong.noAds && <div className="phong-main-prog"><div className="phong-main-prog-fill" style={{ width: `${pCp}%` }} /></div>}
                                </div>
                              </div>
                              {/* Sub Indicators Grid */}
                              <div className="phong-sub-grid">
                                <div className="phong-sub hd"><div className="phong-sub-head"><div className="phong-sub-label">LƯỢT HĐ</div></div><div className="phong-sub-body"><div className="phong-sub-val"><AnimNum value={phong.lhd} /></div></div></div>
                                <div className="phong-sub td"><div className="phong-sub-head"><div className="phong-sub-label">TUYỂN DỤNG</div></div><div className="phong-sub-body"><div className="phong-sub-val"><AnimNum value={phong.td} /></div></div></div>
                                <div className="phong-sub chuan"><div className="phong-sub-head"><div className="phong-sub-label">LƯỢT HĐ CHUẨN</div></div><div className="phong-sub-body"><div className="phong-sub-val"><AnimNum value={phong.hdChuan} /></div></div></div>
                                {!phong.noAds && <div className="phong-sub ip"><div className="phong-sub-head"><div className="phong-sub-label">TỶ TRỌNG IP</div></div><div className="phong-sub-body"><div className="phong-sub-val">{Math.round(phong.tyTrong)}</div></div></div>}
                              </div>
                            </div>
                          </div>
                          )}

                          {/* Desktop Phong Card - Redesign as lighter floating card */}
                          <div
                            className={`rg-card ${phong.noAds ? 'is-banca ' : ''}anim-in${glowCls(pPct)}${isBanca ? ' is-clickable' : ''}`}
                            style={{ animationDelay: `${pi * 60}ms` }}
                            onClick={isBanca ? () => setBancaPopupOpen(true) : undefined}
                          >
                            {/* Header: tên phòng + %KH trên góc phải (như cũ) */}
                            <div className="rg-head">
                              <div className="rg-head-left">
                                <Clipboard size={15} style={{ color: '#fff', flexShrink: 0 }} />
                                <span className="rg-head-name">{phong.ten}</span>
                              </div>
                              {!phong.noAds && phong.kh > 0 && <span className="rg-head-pct"><AnimPct value={pPct} /></span>}
                              {isBanca && <span className="rg-head-hint">Xem chi tiết TVV →</span>}
                            </div>
                            {/* AFYP row: AFYP + KH inline (1 bên, như cũ) — đơn vị đ */}
                            {(phong.afyp > 0 || phong.noAds) && (
                              <div className="rg-afyp-row">
                                <span className="rg-afyp"><AnimNum value={phong.afyp} /><span className="rg-afyp-unit">đ</span></span>
                                {phong.noAds ? (
                                  <span className="rg-banca-tvv-count">SL TVV: {phong.tvvCount ?? 0}</span>
                                ) : (
                                  khTrd > 0 && <span className="rg-kh">KH: {fmt(phong.kh)} đ</span>
                                )}
                              </div>
                            )}
                            {/* Progress bar (no % overlay — như cũ) */}
                            {!phong.noAds && phong.kh > 0 && (
                              <div className="rg-prog"><div className="rg-prog-fill" style={{ width: `${pCp}%`, background: `linear-gradient(90deg,${progStart},${progEnd})` }} /></div>
                            )}
                            {/* Summary 4 stats: Lượt HĐ / Tuyển dụng / HĐ chuẩn / Tỷ trọng IP (BỎ AFYP) */}
                            <div className={`rg-summary${phong.noAds ? ' rg-summary-banca' : ''}`}>
                              <div className="rg-sum-cell">
                                <div className="rg-sum-label">Lượt</div>
                                <div className="rg-sum-val hd"><AnimNum value={phong.lhd} /></div>
                              </div>
                              {!phong.noAds && (
                              <div className="rg-sum-cell">
                                <div className="rg-sum-label">Tuyển dụng</div>
                                <div className="rg-sum-val td"><AnimNum value={phong.td} /></div>
                              </div>
                              )}
                              <div className="rg-sum-cell">
                                <div className="rg-sum-label">HĐ chuẩn</div>
                                <div className="rg-sum-val chuan"><AnimNum value={phong.hdChuan} /></div>
                              </div>
                              {!phong.noAds && (
                              <div className="rg-sum-cell">
                                <div className="rg-sum-label">Tỷ trọng IP</div>
                                <div className="rg-sum-val ip">{fmtTyTrong(phong.tyTrong)}</div>
                              </div>
                              )}
                              <div className="rg-sum-cell">
                                <div className="rg-sum-label">SL TVV HĐ</div>
                                <div className="rg-sum-val active-tvv"><AnimNum value={phong.activeTvv} /></div>
                              </div>
                            </div>
                            {/* Thin separator */}
                            <div className="rg-divider" />
                            {/* AD Table */}
                            {!phong.noAds && phong.ads.length > 0 && (
                              <div className="rg-ad-wrap">
                                <table className="rg-ad-table">
                                  <thead>
                                    <tr>
                                      <th>AD</th>
                                      <th>AFYP</th>
                                      <th>LƯỢT</th>
                                      <th>TD</th>
                                      <th>HĐC</th>
                                      <th>IP%</th>
                                      <th>SL TVV HĐ</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {phong.ads.map((ad, ai) => {
                                      const aPct = ad.kh ? (ad.afyp / ad.kh * 100) : 0;
                                      const aCp = Math.min(aPct, 100);
                                      const aPctCls = pctClass(aPct);
                                      const aGlow = aPct >= 100 ? 'rg-ad-glow anim-in' : 'anim-in';
                                      const adStructForPopup = adStructList.find(a => a.tenAD === ad.managerKey);
                                      const adAvatarId = adStructForPopup?.maAD || ad.managerKey;
                                      const adAvatarUrl = adAvatars[adAvatarId];
                                      const adAvatarIsUploading = adAvatarUploading === adAvatarId;
                                      const canOpenPopup = !!adStructForPopup;
                                      const openAdPopup = (e: React.MouseEvent) => {
                                        if (!adStructForPopup) return;
                                        const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
                                        const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
                                        setAdPopupNhom(null);
                                        setAdPopup({
                                          maAD: adStructForPopup.maAD,
                                          tenAD: ad.ten,
                                          originX: e.clientX - vw / 2,
                                          originY: e.clientY - vh / 2,
                                        });
                                      };
                                      return (
                                        <tr
                                          key={ai}
                                          className={`rg-ad-data-row ${aGlow}${canOpenPopup ? ' rg-ad-row-clickable' : ''}`}
                                          style={{ background: `linear-gradient(90deg, ${progressTint(aPct)} 0%, ${progressTint(aPct)} ${aCp}%, transparent ${aCp}%, transparent 100%)`, animationDelay: `${(pi * 60) + (ai * 30)}ms` }}
                                          onClick={openAdPopup}
                                        >
                                          <td>
                                            <div className="rg-ad-main-cell">
                                              <span className="rg-ad-avatar" aria-hidden={!kpiAdminAuthed}>
                                                {adAvatarUrl ? (
                                                  // eslint-disable-next-line @next/next/no-img-element
                                                  <img src={adAvatarUrl} alt="" />
                                                ) : (
                                                  <span className="rg-ad-avatar-ph">{grpAvatarInitials(ad.ten)}</span>
                                                )}
                                                {adAvatarIsUploading && <span className="rg-ad-avatar-updating" />}
                                                {kpiAdminAuthed && (
                                                  <span className="rg-ad-avatar-admin">
                                                    <button
                                                      type="button"
                                                      className="rg-ad-avatar-edit"
                                                      title="Cài ảnh đại diện AD"
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        adAvatarTargetRef.current = adAvatarId;
                                                        adAvatarFileRef.current?.click();
                                                      }}
                                                    >
                                                      <Settings size={10} />
                                                    </button>
                                                    {adAvatarUrl && (
                                                      <button
                                                        type="button"
                                                        className="rg-ad-avatar-edit rg-ad-avatar-del"
                                                        title="Xóa ảnh đại diện AD"
                                                        onClick={(e) => { e.stopPropagation(); void deleteAdAvatar(adAvatarId); }}
                                                      >
                                                        <X size={10} />
                                                      </button>
                                                    )}
                                                  </span>
                                                )}
                                              </span>
                                              {kpiAdminAuthed && (
                                                <button
                                                  type="button"
                                                  className="rg-ad-avatar-upload-label"
                                                  title={adAvatarUrl ? 'Đổi ảnh đại diện AD' : 'Thêm ảnh đại diện AD'}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    adAvatarTargetRef.current = adAvatarId;
                                                    adAvatarFileRef.current?.click();
                                                  }}
                                                >
                                                  {adAvatarUrl ? 'Đổi ảnh' : '+ Ảnh AD'}
                                                </button>
                                              )}
                                              <span className="rg-ad-name-content">
                                                <span className="rg-ad-name-line">
                                                  <span className="rg-ad-name">{ad.ten}</span>
                                                  <span className={`rg-ad-name-pct ${aPctCls}`}>({Math.round(aPct)}%)</span>
                                                </span>
                                              </span>
                                            </div>
                                          </td>
                                          <td><div className="rg-ad-afyp-cell"><span className="rg-ad-afyp">{fmt(ad.afyp)}<span className="rg-ad-afyp-unit">đ</span></span>{ad.kh > 0 && <span className="rg-ad-afyp-plan">KH: {fmt(ad.kh)}đ</span>}</div></td>
                                          <td className="rg-ad-val lhd">{ad.lhd}</td>
                                          <td className="rg-ad-val td">{ad.td}</td>
                                          <td className="rg-ad-val hdc">{ad.hdChuan}</td>
                                          <td className="rg-ad-val ip">{Math.round(ad.tyTrong)}%</td>
                                          <td className="rg-ad-val active-tvv">{ad.activeTvv}</td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>

                        {/* AD Cards (Mobile) - HIDDEN, replaced by rg-ad-table inside rg-card */}
                          {!phong.noAds && false && (
                            <div className="ad-grid">
                              {phong.ads.map((ad, ai) => {
                                const aPct = ad.kh ? (ad.afyp / ad.kh * 100) : 0;
                                const aCp = Math.min(aPct, 100);
                                const aProgStart = progressColor(Math.max(aPct - 24, 0));
                                const aProgEnd = progressColor(aPct);
                                return (
                                  <div className={`kpi-ad anim-in${glowCls(aPct)}`} key={ai} style={{ animationDelay: `${(pi * 60) + (ai * 30)}ms` }}>
                                    <div className="ad-inner">
                                      <div className="ad-top">
                                        <div className="ad-left">
                                          <div className="ad-name-row"><span className="ad-name">{ad.ten}</span><span className="ad-pct">{Math.round(aPct)}%</span></div>
                                          <span className="ad-kh">KH: {fmt(ad.kh)}trđ</span>
                                        </div>
                                        <div className="ad-right">
                                          <div className="ad-stats">
                                            <div className="ad-stat afyp"><span className="ad-stat-label">AFYP</span><span className="ad-stat-val">{fmt(ad.afyp)}<span className="ad-stat-unit">đ</span></span></div>
                                            <div className="ad-stat lhd"><span className="ad-stat-label">LƯỢT HĐ</span><span className="ad-stat-val"><AnimNum value={ad.lhd} /></span></div>
                                            <div className="ad-stat td"><span className="ad-stat-label">TUYỂN DỤNG</span><span className="ad-stat-val"><AnimNum value={ad.td} /></span></div>
                                            <div className="ad-stat chuan"><span className="ad-stat-label">LƯỢT HĐ CHUẨN</span><span className="ad-stat-val"><AnimNum value={ad.hdChuan} /></span></div>
                                            <div className="ad-stat ip"><span className="ad-stat-label">TỶ TRỌNG IP</span><span className="ad-stat-val">{fmtTyTrong(ad.tyTrong)}</span></div>
                                          </div>
                                          <div className="ad-progress"><div className="ad-progress-fill" style={{ width: `${aCp}%`, background: `linear-gradient(90deg,${aProgStart},${aProgEnd})` }} /></div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* AD Table (Desktop) - HIDDEN, replaced by rg-ad-table inside rg-card */}
                          {!phong.noAds && false && (
                            <div className="dsk-ad-wrap">
                              <table className="dsk-ad-table">
                                <thead><tr><th>AD</th><th>% KH</th><th>AFYP</th><th>KH</th><th>LƯỢT HĐ</th><th>TUYỂN DỤNG</th><th>LƯỢT HĐ CHUẨN</th><th>TỶ TRỌNG IP</th><th></th></tr></thead>
                                <tbody>
                                  {phong.ads.map((ad, ai) => {
                                    const aPct = ad.kh ? (ad.afyp / ad.kh * 100) : 0;
                                    const aCp = Math.min(aPct, 100);
                                    const aPctCls = pctClass(aPct);
                                    const aProgStart = progressColor(Math.max(aPct - 24, 0));
                                    const aProgEnd = progressColor(aPct);
                                    const khTrd = Math.round(ad.kh / 1000000);
                                    return (
                                      <tr key={ai} className="anim-in" style={{ animationDelay: `${(pi * 60) + (ai * 30)}ms` }}>
                                        <td><span className="dsk-ad-name">{ad.ten}</span></td>
                                        <td><span className={`dsk-ad-pct ${aPctCls}`}>{Math.round(aPct)}%</span></td>
                                        <td>{fmt(ad.afyp)}</td>
                                        <td className="dsk-ad-kh-cell">{khTrd ? `${khTrd}trđ` : '--'}</td>
                                        <td>{ad.lhd}</td>
                                        <td>{ad.td}</td>
                                        <td>{ad.hdChuan}</td>
                                        <td>{fmtTyTrong(ad.tyTrong)}</td>
                                        <td><span className="dsk-ad-mini-prog"><span className="dsk-ad-mini-prog-fill" style={{ width: `${aCp}%`, background: `linear-gradient(90deg,${aProgStart},${aProgEnd})` }} /></span></td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>{/* end split-right */}
                </div>{/* end khuvuc-region desktop — only split-right cards */}


              </div>{/* end desktop-split */}
            </>
          )}
        </section>

        {/* ===== DETAIL VIEW ===== */}
        <section className={`view ${view === 'detail' ? 'active' : ''}`} id="view-detail" role="region">
          <div className="detail-shell">
            <div className="sub-header">
              <BackButton onClick={() => setView('main')} size={20} title="Quay lại" />
              <span className="sub-title">Chi Tiết Ban Nhóm</span>
              <div style={{ width: 32 }} />
            </div>
            <div className="sub-line-wrap"><div className="sub-line" /></div>
            <div className="detail-hero" style={{ textAlign: 'center', marginTop: 6 }}>
              <div className="detail-meta">AFYP — {detailMonth === 'Y' ? `Năm ${CUR_YEAR}` : detailMonth === 'H1' ? `6T đầu ${CUR_YEAR}` : detailMonth.startsWith('Q') ? `${detailMonth} ${CUR_YEAR}` : `T${parseInt(detailMonth)}/${CUR_YEAR}`}</div>
            </div>
            <div className="month-grid">
              {MONTHS.map(m => (
                <button key={m} className={`month-cell ${detailMonth === m ? 'on' : ''}`} onClick={() => setDetailMonth(m)}>
                  <span className="mc-label">T{parseInt(m)}</span>
                </button>
              ))}
              <button className={`month-cell ${detailMonth === 'H1' ? 'on' : ''}`} onClick={() => setDetailMonth('H1')} style={{ fontSize: 8, fontWeight: 800, background: detailMonth === 'H1' ? '' : '#0a3434', borderColor: detailMonth === 'H1' ? '' : '#008080', color: detailMonth === 'H1' ? '' : '#b9ffff' }}>6T</button>
              {['Q1','Q2','Q3','Q4','Y'].map(f => (
                <button key={f} className={`month-cell ${detailMonth === f ? 'on' : ''}`} onClick={() => setDetailMonth(f)} style={{ fontSize: 8, fontWeight: 800, background: detailMonth === f ? '' : '#251e47', borderColor: detailMonth === f ? '' : '#3b2b63', color: detailMonth === f ? '' : '#c4b8f0' }}>
                  {f === 'Y' ? 'Năm' : f}
                </button>
              ))}
            </div>

            {!standalone && adminAuthed && (
              <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0 16px' }}>
                <button type="button" onClick={exportGroupDetailExcel}
                  disabled={detailExporting || loading || filteredDetailData.length === 0}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderRadius: 10, border: '1px solid #2bbfa5', background: '#0e554d', color: '#eafff8', fontSize: 13, fontWeight: 800, cursor: detailExporting ? 'wait' : 'pointer', opacity: detailExporting || loading || filteredDetailData.length === 0 ? 0.5 : 1 }}>
                  <Download size={16} />{detailExporting ? 'Đang tải Excel…' : 'Tải Excel'}
                </button>
              </div>
            )}

            {/* Top 3 Podium */}
            {top3Items.length > 0 && (
              <div className="top3-section">
                <div className="top3-grid">
                  {top3Order.map((item, i) => {
                    if (!item) return <div key={i} />;
                    const isF = i === 1;
                    return (
                      <div className={`top3-card ${isF ? 'top3-first ' : ''}${cls3[i]}`} key={i} style={{ animationDelay: `${i * 80}ms` }}>
                        {isF && <div className="top3-crown">{crowns[i]}</div>}
                        {/* Ảnh tròn nhóm thay cho số hạng — khung vàng/bạc/đồng phân biệt hạng (yêu cầu 21/11/2026) */}
                        <div className="top3-rank" aria-label={`Vị trí ${i === 1 ? 1 : i === 0 ? 2 : 3}`}>
                          <span className={`top3-avatar-frame rank-${i === 1 ? '1' : i === 0 ? '2' : '3'}`}>
                            {groupAvatars[item.maBanNhom]
                              ? // eslint-disable-next-line @next/next/no-img-element
                                <img src={groupAvatars[item.maBanNhom]} alt="" />
                              : <span className="top3-avatar-ph">{grpAvatarInitials(item.name)}</span>}
                          </span>
                        </div>
                        <div className="top3-name">{item.name}</div>
                        <div className="top3-val"><AnimNum value={item.afyp} />trđ</div>
                        <div className="top3-bar" />
                        <div className="top3-pct">{item.pct.toFixed(1)}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Thin separator between top3 and group list */}
            <div className="detail-divider" />

            {/* AD Filter — slim dropdown */}
            {detailAdList.length > 0 && (
              <div className={`detail-ad-filter-wrap ${detailAdDropdownOpen ? 'open' : ''}`}>
                <button type="button" className="detail-ad-filter-btn" onClick={() => setDetailAdDropdownOpen(!detailAdDropdownOpen)}>
                  <span className="detail-ad-filter-label">
                    {detailAdFilter === 'all' ? 'Tất cả AD' : (detailAdList.find(a => a.maAD === detailAdFilter)?.tenAD || 'AD')}
                  </span>
                  <span className="detail-ad-filter-caret">▾</span>
                </button>
                {detailAdDropdownOpen && (
                  <>
                    <div className="detail-ad-filter-overlay" onClick={() => setDetailAdDropdownOpen(false)} />
                    <div className="detail-ad-filter-popup" role="listbox">
                      <button className={`detail-ad-filter-opt ${detailAdFilter === 'all' ? 'on' : ''}`} onClick={() => { setDetailAdFilter('all'); setDetailAdDropdownOpen(false); }}>Tất cả AD</button>
                      {detailAdList.map(ad => (
                        <button key={ad.maAD} className={`detail-ad-filter-opt ${detailAdFilter === ad.maAD ? 'on' : ''}`} onClick={() => { setDetailAdFilter(ad.maAD); setDetailAdDropdownOpen(false); }}>
                          {ad.tenAD}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Group List — flat (no Phong/AD hierarchy), filtered by AD */}
            <div className="detail-list-wrap detail-list-flat">
              {filteredDetailData.length === 0 && <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--muted)', fontStyle: 'italic', fontSize: 13 }}>Chưa có dữ liệu nhóm</div>}
              {filteredDetailData.map((item, idx) => {
                const fill = Math.min(item.pct, 100);
                const pc = item.pct >= 90 ? '#7de8c8' : item.pct >= 70 ? '#8fd0ff' : '#7a9bbf';
                return (
                  <div className="dt-bn-flat" key={item.maBanNhom}>
                    <button
                      type="button"
                      className="grp-item grp-item-flat"
                      style={{ animationDelay: `${idx * 30}ms` }}
                      onClick={(event) => {
                        const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
                        const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
                        setAdPopupNhom(item.maBanNhom);
                        setAdPopupGroupOnly(true);
                        setAdPopup({ maAD: item.maAD, tenAD: item.tenAD, originX: event.clientX - vw / 2, originY: event.clientY - vh / 2 });
                      }}
                      aria-label={`Xem chi tiết nhóm ${item.name}`}
                    >
                      <div className="grp-fill" style={{ width: `${fill}%` }} />
                      {/* Ảnh đại diện nhóm (trái) — nội dung thẻ đẩy sang phải (yêu cầu 19/11/2026).
                          Nút cài/xóa chỉ hiện khi đã mở khóa quản trị KPI (icon khóa trên trang chính). */}
                      <span className="grp-avatar" aria-hidden={!kpiAdminAuthed}>
                        {groupAvatars[item.maBanNhom] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={groupAvatars[item.maBanNhom]} alt="" />
                        ) : (
                          <span className="grp-avatar-ph">{grpAvatarInitials(item.name)}</span>
                        )}
                        {grpAvatarUploading === item.maBanNhom && <span className="grp-avatar-updating" />}
                        {kpiAdminAuthed && (
                          <span className="grp-avatar-admin">
                            <button
                              type="button"
                              className="grp-avatar-edit"
                              title="Cài ảnh đại diện nhóm"
                              onClick={(e) => { e.stopPropagation(); grpAvatarTargetRef.current = item.maBanNhom; grpAvatarFileRef.current?.click(); }}
                            >
                              <Settings size={11} />
                            </button>
                            {groupAvatars[item.maBanNhom] && (
                              <button
                                type="button"
                                className="grp-avatar-edit grp-avatar-del"
                                title="Xóa ảnh đại diện nhóm"
                                onClick={(e) => { e.stopPropagation(); void deleteGroupAvatar(item.maBanNhom); }}
                              >
                                <X size={11} />
                              </button>
                            )}
                          </span>
                        )}
                      </span>
                      <span className="grp-item-body">
                        {/* Single-line header: Nhóm ... - TN ... - TLHT ... */}
                        <div className="grp-head-line">
                          <span className="grp-name">Nhóm {item.name}</span>
                          {item.tnName && <span className="grp-tn-inline"> - TN: {item.tnName}</span>}
                          <span className="grp-pct" style={{ color: pc }}><AnimPct value={item.pct} dec={1} /></span>
                        </div>
                        {/* Body: TH/KH + progress bar */}
                        <div className="grp-bot-row">
                          <span className="grp-stats-inline">
                            <span className="grp-stat-main">TH: <AnimNum value={item.afyp} />trđ</span>
                            <span className="grp-stat-kh">/ KH: {fmt(item.kh)}trđ</span>
                          </span>
                        </div>
                        <div className="grp-prog-row"><div className="grp-prog"><div className="grp-prog-fill" style={{ width: `${fill}%` }} /></div></div>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ===== CALENDAR VIEW ===== */}
        <section className={`view ${view === 'calendar' ? 'active' : ''}`} id="view-calendar" role="region">
          <div className="sub-header">
            <BackButton onClick={() => setView('main')} size={20} title="Quay lại" />
            <span className="sub-title">Kế Hoạch Khung</span>
            {/* Nút "Nhập kế hoạch khung" — luôn hiện, có label rõ ràng.
                - Chưa calAuthed → mở popup calPwd (mật khẩu lịch)
                - Đã calAuthed → mở form tạo kế hoạch mới */}
            <button
              type="button"
              onClick={() => {
                if (calAuthed) {
                  openCalEditForNew();
                } else {
                  openCalPwd();
                }
              }}
              title="Nhập kế hoạch khung mới"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '6px 10px', borderRadius: 8,
                background: calAuthed ? '#0d4d4d' : '#3a3f48',
                color: calAuthed ? '#f3ffff' : '#c0c8d0',
                border: `1px solid ${calAuthed ? '#008080' : '#5a6068'}`,
                fontSize: 11, fontWeight: 800, cursor: 'pointer',
                transition: 'all .2s',
              }}
            >
              <Settings size={14} />
              <Plus size={18} />
            </button>
          </div>
          <div className="sub-line-wrap"><div className="sub-line" /></div>
          {/* Bộ chọn năm Kế hoạch khung: 2026 giữ nguyên như hiện tại, 2027 để xem/lập kế hoạch năm tới */}
          <div className="cal-filter" aria-label="Chọn năm kế hoạch khung">
            {CAL_YEARS.map(y => (
              <button
                key={y}
                type="button"
                className={`cal-fbtn ${calYear === y ? 'on' : ''}`}
                onClick={() => {
                  selectYear(y);
                }}
                title={`Xem kế hoạch khung năm ${y}`}
              >
                {y}
              </button>
            ))}
          </div>
          <div className="cal-filter">
            {MONTHS.map(m => (
              <button key={m} className={`cal-fbtn ${calMonth === m ? 'on' : ''}`} onClick={() => setCalMonth(m)}>T{parseInt(m)}</button>
            ))}
          </div>
          <div className="cal-scope-filter" aria-label="Chọn phòng kế hoạch">
            {CAL_PLAN_SCOPES.map(scope => (
              <button
                key={scope}
                type="button"
                className={`cal-scope-btn ${calScope === scope ? 'on' : ''}`}
                onClick={() => {
                  setCalScope(scope);
                  setCalAuthed(calAuthScope === '*' || calAuthScope === scope);
                }}
              >
                {scope}
              </button>
            ))}
          </div>
          <div className="cal-wrap">
            <div className="cal-head">
              <span>Ngày</span>
              <span>Nội dung kế hoạch</span>
              <span>Phụ trách</span>
            </div>
            <div>
              {calendarRows.map(row => {
                const rowCls = ['cal-row'];
                if (row.isToday) rowCls.push('is-today');
                if (row.isWeekend) rowCls.push('is-weekend');
                if (row.isSunday) rowCls.push('is-sunday');
                return (
                  <div className={rowCls.join(' ')} key={row.day} style={{ animationDelay: `${(row.day - 1) * 22}ms` }}>
                    <div className="cal-day">
                      <span className="cal-day-num">{row.day}</span>
                      <span className="cal-day-week">{WEEKDAY_NAMES[row.weekday]}</span>
                    </div>
                    <div className="cal-text">
                      {row.events.length > 0
                        ? row.events.map((e, ei) => (
                          <span key={ei} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span
                              className={`cal-line editable${calAuthed ? ' authed' : ' locked'}`}
                              onClick={() => openCalEditFor(e)}
                              title={calAuthed ? 'Bấm để sửa' : 'Bấm để mở khóa (cần mật khẩu)'}
                            >
                              {e.title}
                            </span>
                            {adminAuthed && <button
                              type="button"
                              onClick={() => void toggleDailyNewsCalendarEvent(e.id)}
                              title={dailyNewsMarkedEventIds.includes(e.id) ? 'Bỏ đánh dấu Tin nhanh' : 'Đánh dấu đưa vào Tin nhanh'}
                              aria-label={dailyNewsMarkedEventIds.includes(e.id) ? 'Bỏ đánh dấu Tin nhanh' : 'Đánh dấu đưa vào Tin nhanh'}
                              style={{ border: 0, background: 'transparent', color: dailyNewsMarkedEventIds.includes(e.id) ? '#facc15' : '#94a3b8', cursor: 'pointer', padding: '0 2px', fontSize: 13, lineHeight: 1 }}
                            >★</button>}
                          </span>
                        ))
                        : <span className="cal-empty" />}
                    </div>
                    <div className="cal-owner">
                      {row.events.map((e, ei) => {
                        // Company aggregate shows room level only; room views show staff detail only.
                        const ownerList = getDisplayOwnersForScope(e, calScope);
                        if (ownerList.length === 0) {
                          return (
                            <span
                              className="cal-owner-tag"
                              key={ei}
                              style={{ color: '#fff', background: '#94a3b8' }}
                              title=""
                            >
                              —
                            </span>
                          );
                        }
                        return ownerList.map((o, oi) => (
                          <span
                            className="cal-owner-tag"
                            key={`${ei}-${oi}`}
                            style={{ color: '#fff', background: getOwnerColor(o) }}
                            title={o}
                          >
                            {o}
                          </span>
                        ));
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ===== CALENDAR PASSWORD POPUP ===== */}
        {calPwdOpen && (
          <div className="cal-modal-overlay" onClick={() => setCalPwdOpen(false)}>
            <div className="cal-modal cal-modal-pwd" onClick={e => e.stopPropagation()}>
              <div className="cal-modal-head">
                <span>Xác thực quản trị</span>
                <button className="cal-modal-x" onClick={() => setCalPwdOpen(false)}>×</button>
              </div>
              <div className="cal-modal-body">
                <p className="cal-modal-hint">Nhập mật khẩu của <strong>{calScope}</strong> để nhập/sửa kế hoạch:</p>
                <input
                  type="password"
                  className={`cal-pwd-input${calPwdError ? ' err' : ''}`}
                  value={calPwdInput}
                  autoFocus
                  onChange={e => { setCalPwdInput(e.target.value); setCalPwdError(false); }}
                  onKeyDown={e => { if (e.key === 'Enter') submitCalPwd(); }}
                  placeholder="••••••"
                />
                {calPwdError && <span className="cal-pwd-err">Mật khẩu không đúng</span>}
                <button className="cal-modal-save" onClick={submitCalPwd}>Xác nhận</button>
              </div>
            </div>
          </div>
        )}

        {/* ===== CALENDAR EDIT POPUP ===== */}
        {calEditOpen && (
          <div className="cal-modal-overlay" onClick={() => !calEditSaving && setCalEditOpen(false)}>
            <div className="cal-modal cal-modal-edit" onClick={e => e.stopPropagation()}>
              <div className="cal-modal-head">
                <span>{calEditForm.id ? 'Sửa kế hoạch' : 'Thêm kế hoạch mới'}</span>
                <button className="cal-modal-x" onClick={() => !calEditSaving && setCalEditOpen(false)}>×</button>
              </div>
              <div className="cal-modal-body">
                <label className="cal-field">
                  <span className="cal-field-label">Ngày tháng năm</span>
                  <CalDatePicker
                    value={calEditForm.date}
                    onChange={(v) => setCalEditForm(s => ({ ...s, date: v }))}
                  />
                </label>
                <label className="cal-field">
                  <span className="cal-field-label">Nội dung công việc</span>
                  <textarea
                    className="cal-field-textarea"
                    rows={4}
                    value={calEditForm.title}
                    autoFocus
                    placeholder="Nhập nội dung kế hoạch..."
                    onChange={e => setCalEditForm(s => ({ ...s, title: e.target.value }))}
                  />
                </label>
                <div className="cal-field">
                  <span className="cal-field-label">Phụ trách (có thể chọn nhiều)</span>
                  <div className="cal-owner-grid">
                    {getCalOwnerOptions(calScope).map(o => {
                      const selected = calEditForm.owners.includes(o);
                      return (
                        <button
                          key={o}
                          type="button"
                          className={`cal-owner-opt${selected ? ' on' : ''}`}
                          style={selected ? { background: getOwnerColor(o), borderColor: getOwnerColor(o) } : {}}
                          // Multi-select toggle: click to add, click again to remove
                          onClick={() => setCalEditForm(s => ({
                            ...s,
                            owners: selected
                              ? s.owners.filter(x => x !== o)
                              : [...s.owners, o],
                          }))}
                        >
                          {o}
                        </button>
                      );
                    })}
                  </div>
                  {/* Custom "Khác" input — type text and press Enter to add as new owner tag */}
                  <input
                    type="text"
                    className="cal-field-input cal-owner-custom"
                    placeholder="Nhập đối tượng khác rồi nhấn Enter để thêm..."
                    value={calEditForm.ownerCustom}
                    onChange={e => setCalEditForm(s => ({ ...s, ownerCustom: e.target.value }))}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const v = calEditForm.ownerCustom.trim();
                        if (v && !calEditForm.owners.includes(v)) {
                          setCalEditForm(s => ({ ...s, owners: [...s.owners, v], ownerCustom: '' }));
                        }
                      }
                    }}
                  />
                  {/* Show selected owners as removable chips */}
                  {calEditForm.owners.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                      {calEditForm.owners.map(o => (
                        <span
                          key={o}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            padding: '3px 6px', borderRadius: 4,
                            background: getOwnerColor(o), color: '#fff',
                            fontSize: 10, fontWeight: 800, lineHeight: 1.2,
                          }}
                        >
                          {o}
                          <button
                            type="button"
                            onClick={() => setCalEditForm(s => ({ ...s, owners: s.owners.filter(x => x !== o) }))}
                            style={{
                              background: 'rgba(255,255,255,0.25)', border: 'none', color: '#fff',
                              cursor: 'pointer', padding: '0 4px', borderRadius: 3,
                              fontSize: 11, lineHeight: 1, fontWeight: 900,
                            }}
                            title="Xóa"
                          >×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {calEditError && <div className="cal-edit-err">{calEditError}</div>}
                <div className="cal-modal-actions">
                  {calEditForm.id && (
                    <button className="cal-modal-del" disabled={calEditSaving} onClick={deleteCalEdit}>Xóa</button>
                  )}
                  <button className="cal-modal-save" disabled={calEditSaving} onClick={saveCalEdit}>
                    {calEditSaving ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===== AD DETAIL POPUP ===== */}
      {adPopupData && (
        <div className="adp-overlay" onClick={() => { setAdPopup(null); setAdPopupGroupOnly(false); }}>
          <div
            className="adp-modal is-member-detail"
            onClick={e => e.stopPropagation()}
          >
            {/* Slim header: AD name + close */}
            <div className="adp-header">
              <span className="adp-header-name">{adPopupGroupOnly ? `Chi tiết nhóm — ${adPopupData.selectedBN.tenBanNhom}` : adPopupData.ad.tenAD}</span>
              <button className="adp-close" onClick={() => { setAdPopup(null); setAdPopupGroupOnly(false); }} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>

            <div className="adp-body">
              {/* TOP 1/3: DS nhóm + Thông tin nhóm */}
              <div className="adp-top">
                <div className="adp-top-grid" style={adPopupGroupOnly ? { gridTemplateColumns: '1fr' } : undefined}>
                  {!adPopupGroupOnly && <div className="adp-block">
                    <div className="adp-section-label">Danh sách nhóm</div>
                    <div className="adp-nhom-buttons">
                      {adPopupData.bannhoms.map(bn => {
                        const isOn = bn.maBanNhom === adPopupData.selectedBN.maBanNhom;
                        return (
                          <button
                            key={bn.maBanNhom}
                            className={`adp-nhom-btn${isOn ? ' on' : ''}`}
                            onClick={() => setAdPopupNhom(bn.maBanNhom)}
                          >
                            {bn.tenBanNhom}
                          </button>
                        );
                      })}
                    </div>
                  </div>}

                  <div className="adp-block">
                    <div className="adp-section-label">Thông tin nhóm: <span className="adp-section-name">{adPopupData.selectedBN.tenBanNhom}</span> <span style={{ color: '#7dd3fc', fontSize: 10, fontWeight: 700 }}>({adPopupData.periodLabel})</span></div>
                    <div className="adp-info-grid">
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Kế hoạch AFYP">KH AFYP</span>
                        <span className="adp-info-val">{(adPopupData.groupInfo.periodKh / 1000000).toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Thực hiện">THỰC HIỆN</span>
                        <span className="adp-info-val">{(adPopupData.groupInfo.afyp / 1000000).toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Tỷ lệ hoàn thành">TLHT %</span>
                        <span className="adp-info-val">{adPopupData.groupInfo.tlht.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Lượt hợp đồng">LƯỢT HĐ</span>
                        <span className="adp-info-val">{adPopupData.groupInfo.lhd}</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Lượt hợp đồng chuẩn">LƯỢT HĐC</span>
                        <span className="adp-info-val">{adPopupData.groupInfo.hdChuan}</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Tuyển dụng">TD</span>
                        <span className="adp-info-val">{adPopupData.groupInfo.td}</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Năng suất">NS</span>
                        <span className="adp-info-val">{adPopupData.groupInfo.nangSuat.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="adp-info-row">
                        <span className="adp-info-key" title="Độ lớn hợp đồng">ĐLHĐ</span>
                        <span className="adp-info-val">{(adPopupData.groupInfo.doLonHD / 1000000).toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</span>
                      </div>
                      <div className="adp-info-row adp-info-row-tvv">
                        <span className="adp-info-key">TỔNG SỐ TVV</span>
                        <span className="adp-info-val">
                          {adPopupData.groupInfo.totalTvv}
                          <span className="adp-info-sub"> (TVVm: {adPopupData.groupInfo.tvvMoi} · TTN: {adPopupData.groupInfo.tvvTtn} · còn lại: {adPopupData.groupInfo.tvvConLai})</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM 2/3: Bảng chi tiết TVV */}
              <div className="adp-bottom">
                <div className="adp-section-label">Thông tin chi tiết</div>
                <div className="adp-table-wrap">
                  <table className="adp-table">
                    <thead>
                      <tr>
                        <th rowSpan={2} className="adp-th-stt">STT</th>
                        <th rowSpan={2} className="adp-th-code">Mã số</th>
                        <th rowSpan={2} className="adp-th-name">Họ tên TVV</th>
                        <th rowSpan={2} className="adp-th-pos">CV</th>
                        <th colSpan={adPopupData.months37.length} className="adp-th-ip">
                          <span className="adp-th-ip-label">IP</span>
                          <span className="adp-th-ip-unit">(Triệu đồng)</span>
                        </th>
                      </tr>
                      <tr>
                        {adPopupData.months37.map(m => (
                          <th key={m} className="adp-th-month">{m}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {adPopupData.tvvTable.length === 0 && (
                        <tr><td colSpan={4 + adPopupData.months37.length} className="adp-empty">Chưa có TVV trong nhóm</td></tr>
                      )}
                      {adPopupData.tvvTable.map(row => (
                        <tr key={row.agentCode}>
                          <td className="adp-td-stt">{row.stt}</td>
                          <td className="adp-td-code">{row.agentCode}</td>
                          <td className="adp-td-name">{row.agentName}</td>
                          <td className="adp-td-pos">{row.chucVu}</td>
                          {adPopupData.months37.map(m => {
                            const v = row.ipByMonth[m];
                            const vM = Math.round(v / 1000000);
                            return (
                              <td key={m} className={`adp-td-ip${v > 0 ? ' has' : ''}`}>
                                {v > 0 ? vM.toLocaleString('vi-VN') : '–'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL ĐĂNG NHẬP QUẢN TRỊ KPI + FILE INPUT ẢNH NHÓM ===== */}
      {kpiAdminPromptOpen && (
        <div className="region-lock-modal" role="dialog" aria-modal="true" aria-labelledby="kpi-admin-lock-title" onMouseDown={() => setKpiAdminPromptOpen(false)}>
          <div className="region-lock-card" onMouseDown={(event) => event.stopPropagation()}>
            <div className="region-lock-icon"><LockKeyhole size={20} /></div>
            <div className="region-lock-title" id="kpi-admin-lock-title">Quản trị KPI</div>
            <div className="region-lock-note">Nhập mã quản trị để cài đặt ảnh đại diện nhóm.</div>
            <input
              className="region-lock-input"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={kpiAdminPass}
              onChange={(event) => { setKpiAdminPass(event.target.value); setKpiAdminError(false); }}
              onKeyDown={(event) => { if (event.key === 'Enter') unlockKpiAdmin(); }}
              aria-label="Mã quản trị KPI"
            />
            <div className="region-lock-error">{kpiAdminError ? 'Mã quản trị chưa đúng. Vui lòng thử lại.' : ''}</div>
            <div className="region-lock-actions">
              <button type="button" className="region-lock-cancel" onClick={() => setKpiAdminPromptOpen(false)}>Hủy</button>
              <button type="button" className="region-lock-submit" onClick={unlockKpiAdmin}>Mở quản trị</button>
            </div>
          </div>
        </div>
      )}
      <input
        ref={grpAvatarFileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          const target = grpAvatarTargetRef.current;
          event.target.value = '';
          if (file && target) void uploadGroupAvatar(target, file);
        }}
      />
      <input
        ref={adAvatarFileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          const target = adAvatarTargetRef.current;
          event.target.value = '';
          if (file && target) void uploadAdAvatar(target, file);
        }}
      />

      {regionLockOpen && (
        <div className="region-lock-modal" role="dialog" aria-modal="true" aria-labelledby="region-lock-title" onMouseDown={() => setRegionLockOpen(false)}>
          <div className="region-lock-card" onMouseDown={(event) => event.stopPropagation()}>
            <div className="region-lock-icon"><LockKeyhole size={20} /></div>
            <div className="region-lock-title" id="region-lock-title">Mở tiến độ khu vực</div>
            <div className="region-lock-note">Nhập mã khóa để xem số liệu chi tiết.</div>
            <input
              className="region-lock-input"
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={regionLockCode}
              onChange={(event) => { setRegionLockCode(event.target.value.replace(/\D/g, '')); setRegionLockError(false); }}
              onKeyDown={(event) => { if (event.key === 'Enter') unlockKhuVuc(); }}
              aria-label="Mã khóa tiến độ khu vực"
            />
            <div className="region-lock-error">{regionLockError ? 'Mã khóa chưa đúng. Vui lòng thử lại.' : ''}</div>
            <div className="region-lock-actions">
              <button type="button" className="region-lock-cancel" onClick={() => setRegionLockOpen(false)}>Hủy</button>
              <button type="button" className="region-lock-submit" onClick={unlockKhuVuc}>Mở xem</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== CHI TIẾT TẠM THU THÁNG HIỆN TẠI ===== */}
      <section className={`view ${view === 'tamthu-detail' ? 'active' : ''}`} id="view-tamthu-detail" role="region">
        <div className="tamthu-detail-shell">
          <div className="sub-header">
            <BackButton onClick={() => setView('main')} size={20} title="Quay lại" />
            <span className="sub-title tamthu-detail-title">
              <span>{tamthuIsCarryover ? `HỢP ĐỒNG HL THÁNG T${carryoverMonthNumber} PH SANG T${Number(CUR_MONTH)}` : tamthuIsCurrentMonth ? 'CHI TIẾT TẠM THU' : 'CHI TIẾT PHÁT HÀNH'}</span>
              <em>{tamthuIsCarryover ? 'Chưa được ghi nhận trên KPI' : `Tháng ${Number(tamthuMonthKey.slice(5))}/${tamthuMonthKey.slice(0, 4)}`}</em>
            </span>
          </div>
          <div className="sub-line-wrap"><div className="sub-line" /></div>
          <div className="tamthu-detail-card">
            <div className="tamthu-detail-toolbar">
              <div className="tamthu-detail-summary">
                <strong>{tamthuContracts.length}</strong> hợp đồng &nbsp;•&nbsp; AFYP: <strong>{fmt(tamthuAfypTotal)}đ</strong>
              </div>
              <div className="tamthu-detail-filters">
                <div className="tamthu-month-popup">
                  <button type="button" className={`tamthu-month-trigger ${tamthuIsCurrentMonth ? 'is-current' : ''}`} onClick={() => setTamthuMonthPopupOpen((open) => !open)} aria-haspopup="listbox" aria-expanded={tamthuMonthPopupOpen}>{tamthuIsCarryover ? `HĐ tồn tháng ${carryoverMonthNumber}` : tamthuIsCurrentMonth ? `TT ${Number(CUR_MONTH)}` : `PH ${Number(tamthuMonthKey.slice(5))}`} <span>▾</span></button>
                  {tamthuMonthPopupOpen && <div className="tamthu-month-menu" role="listbox">
                    <button type="button" onClick={() => { setTamthuMonthKey('carryover'); setTamthuMonthPopupOpen(false); setTamthuNhomFilter(''); setTamthuNameFilter(''); }}>HĐ tồn tháng {carryoverMonthNumber}</button>
                    {Array.from({ length: selectedMonthNumber }, (_, index) => index + 1).map((month) => { const monthKey = `${calYear}-${String(month).padStart(2, '0')}`; return <button type="button" key={monthKey} className={monthKey === currentMonthKey ? 'is-current' : ''} onClick={() => { setTamthuMonthKey(monthKey); setTamthuMonthPopupOpen(false); setTamthuNhomFilter(''); setTamthuNameFilter(''); }}>{monthKey === currentMonthKey ? `TT ${month}` : `PH ${month}`}</button>; })}
                  </div>}
                </div>
                <select value={tamthuNhomFilter} onChange={(event) => setTamthuNhomFilter(event.target.value)} aria-label="Lọc theo nhóm">
                  <option value="">Tất cả nhóm</option>
                  {tamthuNhomOptions.map((nhom) => <option key={nhom} value={nhom}>{nhom}</option>)}
                </select>
                <input
                  value={tamthuNameFilter}
                  onChange={(event) => setTamthuNameFilter(event.target.value)}
                  placeholder="Tìm tên hoặc mã TVV"
                  aria-label="Tìm tên hoặc mã TVV"
                />
              </div>
            </div>
            <div className="tamthu-table-wrap">
              {tamthuDetailLoading ? (
                <div className="tamthu-empty">Đang tải bảng chi tiết từ Sheet2...</div>
              ) : tamthuContracts.length === 0 ? (
                <div className="tamthu-empty">Chưa có dữ liệu Sheet2 phù hợp. Vui lòng chờ Data Hub đồng bộ.</div>
              ) : (
                <table className="tamthu-table">
                  <colgroup>
                    <col style={{ width: '42px' }} />
                    <col style={{ width: '108px' }} />
                    <col style={{ width: '92px' }} />
                    <col style={{ width: '148px' }} />
                    <col style={{ width: '74px' }} />
                    <col style={{ width: '74px' }} />
                    <col style={{ width: '82px' }} />
                    <col style={{ width: '92px' }} />
                    <col style={{ width: '132px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>STT</th><th>NHÓM</th><th>MÃ SỐ</th><th>TVV</th>
                      <th>NGÀY HL</th><th>NGÀY PH</th><th className="num">IP + PĐT</th><th className="num">AFYP</th><th>TÌNH TRẠNG HỢP ĐỒNG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tamthuSortedContracts.map((contract, index) => (
                      <tr key={`${contract.rowNo}-${contract.agentCode}-${index}`}>
                        <td className="stt">{index + 1}</td>
                        <td className="text-left" title={contract.resolvedNhom}>{contract.resolvedNhom}</td>
                        <td className="code">{contract.agentCode || '—'}</td>
                        <td className="text-left" title={contract.agentName || ''}>{contract.agentName || '—'}</td>
                        <td className={`date ${contract.effectiveDate ? '' : 'muted'}`}>{contract.effectiveDate || '—'}</td>
                        <td className={`date ${contract.issueDate ? '' : 'muted'}`}>{contract.issueDate || '—'}</td>
                        <td className="num">{fmt(num(contract.pdt))}</td>
                        <td className="num">{fmt(num(contract.afyp))}</td>
                        <td className={`text-left ${contract.contractStatus ? '' : 'muted'}`} title={contract.contractStatus || ''}>{contract.contractStatus || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ===== TARGET REGISTRATION LIST VIEW ===== */}
      <section className={`view ${view === 'target-reg-list' ? 'active' : ''}`} id="view-target-reg-list" role="region">
        <div className="tgr-list-shell">
          <div className="tgr-list-heading">
            <BackButton onClick={() => setView('main')} size={20} title="Quay lại" />
            <div className="tgr-list-heading-copy">
              <div className="tgr-list-heading-top">Danh sách</div>
              <div className="tgr-list-heading-bottom">
                {`Đăng ký mục tiêu tháng ${ACTIVE_TARGET_MONTH_LABEL}`}
              </div>
            </div>
            {/* Export Excel button — admin only */}
            {adminAuthed && targetRegList.length > 0 && (
              <button
                onClick={exportTargetRegExcel}
                style={{
                  height: 32, padding: '0 12px', borderRadius: 6, border: '1px solid rgba(108,199,138,.30)',
                  background: 'rgba(108,199,138,.10)', color: '#6cc78a', fontSize: 10, fontWeight: 700,
                  cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                  textTransform: 'uppercase', letterSpacing: '.04em',
                }}
                title="Tải file Excel danh sách đăng ký"
              >
                ⬇ Excel
              </button>
            )}
            {!adminAuthed && <div className="tgr-list-heading-spacer" />}
          </div>
          <div className="sub-line-wrap"><div className="sub-line" /></div>
          <div className="tgr-list-table-wrap">
            <div className="tgr-list-table-meta">
              <span>Tổng số đăng ký: {targetRegList.length}{adminAuthed && ' — admin có quyền chỉnh sửa'}</span>
              <em>Đơn vị tính: Triệu đồng</em>
            </div>
            {targetRegLoading ? (
              <div className="tgr-list-empty">Đang tải...</div>
            ) : targetRegList.length === 0 ? (
              <div className="tgr-list-empty">Chưa có đăng ký nào trong tháng này.</div>
            ) : (
              <table className="tgr-list-table">
                <thead>
                  <tr>
                    <th className="tgr-col-stt">STT</th>
                    <th className="tgr-col-nhom">NHÓM</th>
                    <th className="tgr-col-name">HỌ TÊN</th>
                    <th className="tgr-col-cv">CV</th>
                    <th className="tgr-col-afyp">AFYP</th>
                    <th className="tgr-col-luot">LƯỢT</th>
                    <th className="tgr-col-note">GHI CHÚ</th>
                    {adminAuthed && <th style={{ textAlign: 'right' }}></th>}
                  </tr>
                </thead>
                <tbody>
                  {targetRegList.map((reg, idx) => {
                    const isEditing = targetRegEditId === reg.id;
                    if (isEditing && targetRegEditForm) {
                      return (
                        <tr key={reg.id}>
                          <td className="tgr-col-stt">{idx + 1}</td>
                          <td className="tgr-col-nhom">
                            <input
                              className="tgr-field-input"
                              style={{ height: 30, padding: '0 8px', fontSize: 11 }}
                              value={targetRegEditForm.nhom || ''}
                              onChange={(e) => setTargetRegEditForm((p: any) => ({ ...p, nhom: e.target.value }))}
                            />
                          </td>
                          <td className="tgr-col-name">
                            <input
                              className="tgr-field-input"
                              style={{ height: 30, padding: '0 8px', fontSize: 11 }}
                              value={targetRegEditForm.agentName || ''}
                              onChange={(e) => setTargetRegEditForm((p: any) => ({ ...p, agentName: e.target.value }))}
                            />
                          </td>
                          <td className="tgr-col-cv">
                            <input
                              className="tgr-field-input"
                              style={{ height: 30, padding: '0 8px', fontSize: 11 }}
                              value={targetRegEditForm.position || ''}
                              onChange={(e) => setTargetRegEditForm((p: any) => ({ ...p, position: e.target.value }))}
                            />
                          </td>
                          <td className="tgr-col-afyp">
                            <input
                              className="tgr-field-input"
                              style={{ height: 30, padding: '0 8px', fontSize: 11, width: 80, textAlign: 'center' }}
                              value={targetRegEditForm.afypTrieu || ''}
                              onChange={(e) => setTargetRegEditForm((p: any) => ({ ...p, afypTrieu: e.target.value }))}
                            />
                          </td>
                          <td className="tgr-col-luot">
                            <input
                              className="tgr-field-input"
                              style={{ height: 30, padding: '0 8px', fontSize: 11, width: 60, textAlign: 'center' }}
                              value={targetRegEditForm.luotHD || ''}
                              onChange={(e) => setTargetRegEditForm((p: any) => ({ ...p, luotHD: e.target.value }))}
                            />
                          </td>
                          <td className="tgr-col-note">
                            <input
                              className="tgr-field-input"
                              style={{ height: 30, padding: '0 8px', fontSize: 11 }}
                              value={targetRegEditForm.note || ''}
                              onChange={(e) => setTargetRegEditForm((p: any) => ({ ...p, note: e.target.value }))}
                            />
                          </td>
                          <td>
                            <div className="tgr-list-actions">
                              <button className="tgr-list-action-btn edit" onClick={saveTargetRegEdit} disabled={targetRegSaving}>
                                {targetRegSaving ? '...' : 'Lưu'}
                              </button>
                              <button className="tgr-list-action-btn del" onClick={() => { setTargetRegEditId(null); setTargetRegEditForm(null); }}>
                                Hủy
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={reg.id}>
                        <td className="tgr-col-stt">{idx + 1}</td>
                        <td className="tgr-col-nhom" title={reg.nhom || ''}>
                          {(reg.nhom || '—').replace(/^\s*nhóm\s+/i, '') || '—'}
                        </td>
                        <td className="tgr-col-name">{reg.agentName || '—'}</td>
                        <td className="tgr-col-cv">{(reg.position || '—').replace(/trưởng nhóm/gi, 'TN')}</td>
                        <td className="tgr-col-afyp" style={{ fontWeight: 800, color: '#0a704a' }}>
                          {(num(reg.afypTarget) / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
                        </td>
                        <td className="tgr-col-luot" style={{ fontWeight: 800 }}>{reg.luotHDTarget || 0}</td>
                        <td className="tgr-col-note" style={{ fontSize: 10, color: '#527267' }}>{reg.note || ''}</td>
                        {adminAuthed && (
                          <td>
                            <div className="tgr-list-actions">
                              <button
                                className="tgr-list-action-btn edit"
                                onClick={() => {
                                  setTargetRegEditId(reg.id);
                                  setTargetRegEditForm({
                                    nhom: reg.nhom || '',
                                    agentCode: reg.agentCode || '',
                                    agentName: reg.agentName || '',
                                    position: reg.position || '',
                                    afypTrieu: String(reg.afypTarget / 1_000_000),
                                    luotHD: String(reg.luotHDTarget || 0),
                                    note: reg.note || '',
                                  });
                                }}
                              >
                                Sửa
                              </button>
                              <button className="tgr-list-action-btn del" onClick={() => deleteTargetReg(reg.id)}>
                                Xóa
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      {/* ===== TARGET REGISTRATION POPUP (Đăng ký mục tiêu tháng) ===== */}
      {targetRegOpen && (
        <div className={`tgr-modal${targetRegRole ? ' registration-view' : ''}`} onClick={closeTargetReg}>
          <div className={`tgr-modal-inner${targetRegRole ? ' registration' : ' role-picker'}`} onClick={(e) => e.stopPropagation()}>
            {!targetRegRole ? (
              <>
                <div className="tgr-brand">
                  <div className="tgr-brand-main">BAOVIET LIFE · SAO VIỆT</div>
                  <div className="tgr-brand-sub">BẢNG ĐĂNG KÝ MỤC TIÊU THÁNG {ACTIVE_TARGET_MONTH_LABEL}</div>
                </div>
                <div className="tgr-modal-title">Đăng Ký Mục Tiêu Tháng {ACTIVE_TARGET_MONTH_LABEL}</div>
                <div className="tgr-choice-grid">
                  <button
                    className="tgr-choice-btn"
                    onClick={() => {
                      setTargetRegRole('tn');
                      setTargetRegForm({ nhom: '', maNhom: '', agentCode: '', agentName: '', position: 'Trưởng nhóm', afypTrieu: '', luotHD: '', note: '' });
                    }}
                  >
                    <span className="tgr-choice-icon">👨‍💼</span>
                    <span>TRƯỞNG NHÓM</span>
                    <span className="tgr-choice-sub">Chọn Ban/Nhóm và chỉ tiêu</span>
                    <span className="tgr-choice-targets">
                      <span>• TN KTM: FYP 6,5 tỷ → 24 tỷ</span>
                      <span>• TN Tuyển dụng: FYP 500 triệu → 1,2 tỷ / 8 → 12 TVV</span>
                    </span>
                  </button>
                  <button
                    className="tgr-choice-btn"
                    onClick={() => {
                      setTargetRegRole('ttn');
                      setTargetRegForm({ nhom: '', maNhom: '', agentCode: '', agentName: '', position: 'Tiền trưởng nhóm', afypTrieu: '', luotHD: '', note: '' });
                    }}
                  >
                    <span className="tgr-choice-icon">📋</span>
                    <span>TVV</span>
                    <span className="tgr-choice-sub">Nhập thông tin và chọn chỉ tiêu</span>
                    <span className="tgr-choice-targets">
                      <span>• FYP 550 triệu - 01 vé Hạng Vàng</span>
                      <span>• FYP 900 triệu → 3 tỷ - Hạng Bạch Kim/Kim Cương</span>
                    </span>
                  </button>
                </div>
                <div className="tgr-actions" style={{ marginTop: 16 }}>
                  <button className="tgr-btn tgr-btn-cancel" onClick={closeTargetReg}>Hủy</button>
                </div>
              </>
            ) : (
              <>
                <div className="tgr-modal-title">
                  {targetRegRole === 'tn' ? 'Đăng Ký — Trưởng Nhóm' : 'Đăng Ký — Cá Nhân'}
                </div>
                <div className="tgr-form">
                  <div className="tgr-field">
                    <label className="tgr-field-label">Ban/Nhóm</label>
                    <div className="tgr-group-picker">
                      <button
                        type="button"
                        className={`tgr-group-picker-trigger${targetRegGroupPickerOpen ? ' open' : ''}`}
                        onClick={() => setTargetRegGroupPickerOpen((open) => !open)}
                        aria-expanded={targetRegGroupPickerOpen}
                      >
                        <span>{targetRegForm.nhom ? `${targetRegForm.nhom} (${targetRegForm.maNhom})` : '— Chọn ban/nhóm —'}</span>
                        <span className="tgr-group-picker-arrow">⌄</span>
                      </button>
                      {targetRegGroupPickerOpen && (
                        <div className="tgr-group-picker-menu" role="listbox" aria-label="Danh sách ban nhóm">
                          {(rawData?.leaders || []).map((l: LeaderInfo) => (
                            <button
                              type="button"
                              role="option"
                              aria-selected={targetRegForm.maNhom === l.maNhom}
                              className={`tgr-group-picker-option${targetRegForm.maNhom === l.maNhom ? ' selected' : ''}`}
                              key={l.id}
                              onClick={() => { selectTargetRegNhom(l.maNhom); setTargetRegGroupPickerOpen(false); }}
                            >
                              <span>{l.nhom}</span><span className="tgr-group-picker-code">{l.maNhom}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  {targetRegRole === 'tn' ? (
                    <>
                      <div className="tgr-field">
                        <label className="tgr-field-label">Họ tên Trưởng nhóm</label>
                        <input
                          className="tgr-field-input"
                          readOnly
                          value={targetRegForm.agentName || '(tự động khi chọn nhóm)'}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="tgr-field">
                        <label className="tgr-field-label">Họ tên</label>
                        <input
                          className="tgr-field-input"
                          value={targetRegForm.agentName}
                          onChange={(e) => setTargetRegForm((p) => ({ ...p, agentName: e.target.value }))}
                          placeholder="Nhập họ tên TVV"
                        />
                      </div>
                      <div className="tgr-field">
                        <label className="tgr-field-label">Mã số</label>
                        <input
                          className="tgr-field-input"
                          value={targetRegForm.agentCode}
                          onChange={(e) => setTargetRegForm((p) => ({ ...p, agentCode: e.target.value }))}
                          placeholder="Nhập mã số TVV"
                        />
                      </div>
                    </>
                  )}
                  {targetRegRole === 'tn' && (
                    <div className="tgr-track-switch" role="tablist" aria-label="Hướng chỉ tiêu trưởng nhóm">
                      <button type="button" className={targetRegLeaderTrack === 'ktm' ? 'active' : ''} onClick={() => { setTargetRegLeaderTrack('ktm'); setTargetRegSelectedTargets([]); }}>TN KTM</button>
                      <button type="button" className={targetRegLeaderTrack === 'tuyenDung' ? 'active' : ''} onClick={() => { setTargetRegLeaderTrack('tuyenDung'); setTargetRegSelectedTargets([]); }}>TN Tuyển dụng</button>
                    </div>
                  )}
                  <div className="tgr-target-panel">
                    <div className="tgr-target-panel-title">Bảng chỉ tiêu đăng ký</div>
                    <div className="tgr-check-grid">
                      {activeTargetRegTargets.map((target) => (
                        <label className={`tgr-check-card${targetRegSelectedTargets.includes(target.id) ? ' selected' : ''}`} key={target.id}>
                          <input
                            type="checkbox"
                            checked={targetRegSelectedTargets.includes(target.id)}
                            onChange={(e) => setTargetRegSelectedTargets((prev) => e.target.checked ? [...prev, target.id] : prev.filter((id) => id !== target.id))}
                          />
                          <span>{target.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="tgr-field">
                    <label className="tgr-field-label">Ghi chú (tùy chọn)</label>
                    <input
                      className="tgr-field-input"
                      value={targetRegForm.note}
                      onChange={(e) => setTargetRegForm((p) => ({ ...p, note: e.target.value }))}
                      placeholder=""
                    />
                  </div>
                  <div className="tgr-actions">
                    <button className="tgr-btn tgr-btn-cancel" onClick={() => setTargetRegRole(null)}>← Quay lại</button>
                    <button className="tgr-btn tgr-btn-confirm" onClick={submitTargetReg} disabled={targetRegSaving}>
                      {targetRegSaving ? 'Đang lưu...' : 'GỬI ĐĂNG KÝ'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===== QUẢN LÝ 33 Ô VINH DANH VÀ SẮP XẾP ===== */}
      {bancaImgAdminOpen && adminAuthed && (
        <div className="banca-admin-modal" onClick={() => setBancaImgAdminOpen(false)}>
          <div className="banca-admin-modal-inner" onClick={(e) => e.stopPropagation()}>
            <div className="banca-admin-modal-title">
              <span>★ Cài đặt {BANCA_IMG_COUNT} ô vinh danh</span>
              <button
                onClick={() => setBancaImgAdminOpen(false)}
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 18 }}
              >×</button>
            </div>
            <div style={{ fontSize: 11, color: '#8ab8e0', marginBottom: 12 }}>
              Chọn một ô để sửa ảnh/hồ sơ. Chọn vị trí đích và bấm “Đổi vị trí” để hoán đổi cả hai ô, kể cả giữa Bạch Kim và Vàng.
            </div>
            <div style={{ color: "#e6f0fd", fontSize: 11, margin: "0 0 10px" }}>Bạch Kim: ô 01–08 (2 hàng) · Hạng Vàng: ô 01–25 (5 hàng). Ô trống vẫn có thể nhận ảnh khi hoán đổi.</div>
            <div className="banca-imgs-grid" style={{ minHeight: 200 }}>
              {honourOrder.map((imageIndex, position) => {
                const idx = String(imageIndex + 1).padStart(2, '0');
                const key = `kpi-banca-img-${idx}`;
                const url = bancaImages[key];
                const isUploading = bancaImgUploading === key;
                return (
                  <div
                    key={key}
                    className={`banca-img-cell${isUploading ? ' is-uploading' : ''}`}
                    style={{ maxWidth: 90, outline: bancaAdminSelectedKey === key ? '2px solid #ffd76b' : undefined }}
                    onClick={() => {
                      if (!isUploading) {
                        setBancaAdminSelectedKey(key);
                        setBancaMoveTargetPosition('');
                      }
                    }}
                    title={`${position < HONOUR_PLATINUM_COUNT ? 'Bạch Kim' : 'Vàng'} · ô ${position < HONOUR_PLATINUM_COUNT ? position + 1 : position + 1 - HONOUR_PLATINUM_COUNT}`}
                  >
                    {url ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Banca ${idx}`} />
                        <button
                          className="banca-img-del"
                          onClick={(e) => { e.stopPropagation(); if (!adminAuthed) return; deleteBancaImage(key); }}
                          title="Xóa ảnh"
                        >×</button>
                      </>
                    ) : (
                      <span className="banca-img-placeholder">+{idx}</span>
                    )}
                    <span style={{ position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', zIndex: 5, fontSize: 8, fontWeight: 800, borderRadius: 4, whiteSpace: 'nowrap', padding: '1px 3px', color: position < HONOUR_PLATINUM_COUNT ? '#092a40' : '#452b00', background: position < HONOUR_PLATINUM_COUNT ? '#d3efff' : '#ffdd7a' }}>
                      {position < HONOUR_PLATINUM_COUNT ? 'BK' : 'V'}{String(position < HONOUR_PLATINUM_COUNT ? position + 1 : position + 1 - HONOUR_PLATINUM_COUNT).padStart(2, '0')}
                    </span>
                  </div>
                );
              })}
            </div>
            {bancaAdminSelectedKey && (() => {
              const selectedUrl = bancaImages[bancaAdminSelectedKey];
              const selectedIdx = bancaAdminSelectedKey.replace('kpi-banca-img-', '');
              const currentPosition = honourOrder.indexOf(Number(selectedIdx) - 1);
              const currentTier = currentPosition < HONOUR_PLATINUM_COUNT ? 'Bạch Kim' : 'Vàng';
              const currentTierPosition = currentPosition < HONOUR_PLATINUM_COUNT ? currentPosition + 1 : currentPosition + 1 - HONOUR_PLATINUM_COUNT;
              const profile = bancaProfiles[bancaAdminSelectedKey] || { name: '', title: '', note: '' };
              const chooseImage = () => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/*';
                input.onchange = (e: any) => {
                  const file = e.target.files?.[0];
                  if (file) uploadBancaImage(bancaAdminSelectedKey, file);
                };
                input.click();
              };
              return (
                <div className="banca-profile-editor">
                  <div className="banca-profile-editor-head">
                    <span>{currentTier} · ô {currentTierPosition} — mã ảnh #{selectedIdx}</span>
                    <button onClick={() => setBancaAdminSelectedKey(null)} aria-label="Đóng">×</button>
                  </div>
                  <div className="banca-profile-editor-grid">
                    <div className="banca-profile-preview">
                      {selectedUrl ? <img src={selectedUrl} alt={profile.name || `Vinh danh ${selectedIdx}`} /> : <span>Chưa có ảnh</span>}
                    </div>
                    <div className="banca-profile-fields">
                      <input value={profile.name} onChange={(e) => updateBancaProfile(bancaAdminSelectedKey, { name: e.target.value })} placeholder="Họ và tên" />
                      <input value={profile.title} onChange={(e) => updateBancaProfile(bancaAdminSelectedKey, { title: e.target.value })} placeholder="Danh hiệu / chức danh" />
                      <textarea value={profile.note} onChange={(e) => updateBancaProfile(bancaAdminSelectedKey, { note: e.target.value })} placeholder="Thông tin thêm (tùy chọn)" rows={3} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0' }}>
                        <select aria-label="Chọn ô đích" value={bancaMoveTargetPosition}
                          onChange={(e) => setBancaMoveTargetPosition(e.target.value)}
                          style={{ flex: '1 1 175px', minWidth: 0, padding: 8, borderRadius: 6, background: '#142f4b', color: '#fff', border: '1px solid #61819c' }}>
                          <option value="">Chuyển đến ô / hạng...</option>
                          {honourOrder.map((_, position) => (
                            <option key={position} value={position} disabled={position === currentPosition}>
                              {position < HONOUR_PLATINUM_COUNT ? 'Bạch Kim' : 'Hạng Vàng'} — ô {position < HONOUR_PLATINUM_COUNT ? position + 1 : position + 1 - HONOUR_PLATINUM_COUNT}
                            </option>
                          ))}
                        </select>
                        <button type="button" className="banca-profile-action save"
                          disabled={honourOrderSaving || bancaMoveTargetPosition === '' || Number(bancaMoveTargetPosition) === currentPosition}
                          onClick={() => void moveHonourSlot(currentPosition, Number(bancaMoveTargetPosition))}>
                          {honourOrderSaving ? 'Đang lưu...' : 'Đổi vị trí'}
                        </button>
                      </div>
                      <div className="banca-profile-actions">
                        <button className="banca-profile-action save" onClick={() => saveBancaProfile(bancaAdminSelectedKey)} disabled={bancaProfileSaving}>{bancaProfileSaving ? 'Đang lưu...' : bancaProfileSavedKey === bancaAdminSelectedKey ? 'Đã lưu ✓' : 'Lưu thông tin'}</button>
                        <button className="banca-profile-action" onClick={chooseImage}>{selectedUrl ? 'Thay ảnh' : 'Tải ảnh lên'}</button>
                        {selectedUrl && <button className="banca-profile-action danger" onClick={() => deleteBancaImage(bancaAdminSelectedKey)}>Xóa ảnh</button>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {bancaProfileOpenKey && bancaImages[bancaProfileOpenKey] && (() => {
        const profile = bancaProfiles[bancaProfileOpenKey] || { name: '', title: '', note: '' };
        return (
          <div className="honour-profile-modal" onClick={() => setBancaProfileOpenKey(null)}>
            <div className="honour-profile-card" onClick={(e) => e.stopPropagation()}>
              <button className="honour-profile-close" onClick={() => setBancaProfileOpenKey(null)} aria-label="Đóng">×</button>
              <img src={bancaImages[bancaProfileOpenKey]} alt={profile.name || 'Ngôi sao vinh danh'} />
              <div className="honour-profile-info">
                <div className="honour-profile-kicker">VINH DANH NGÔI SAO</div>
                <h3>{profile.name || 'Ngôi sao vinh danh'}</h3>
                {profile.title && <p className="honour-profile-title">{profile.title}</p>}
                {profile.note && <p className="honour-profile-note">{profile.note}</p>}
              </div>
            </div>
          </div>
        );
      })()}

      {targetRegistrationLockedNotice && (
        <div className="target-registration-lock-notice" role="alert" onClick={() => setTargetRegistrationLockedNotice(false)}>
          <div className="target-registration-lock-notice-card" onClick={(event) => event.stopPropagation()}>
            <div className="target-registration-lock-notice-icon"><LockKeyhole size={17} /></div>
            <p>Chức năng đăng ký mục tiêu đang tạm khóa bởi admin.</p>
          </div>
        </div>
      )}

      {/* ===== BANCA-PA DETAIL POPUP (no summary, only detail table) ===== */}
      {bancaPopupOpen && bancaPopupData && (
        <div className="adp-overlay" onClick={() => setBancaPopupOpen(false)}>
          <div
            className="adp-modal is-banca-modal"
            onClick={e => e.stopPropagation()}
          >
            {/* Slim header: title + close */}
            <div className="adp-header">
              <span className="adp-header-name">BANCA - PA — Chi tiết TVV (Tổng: {bancaPopupData.totalTvv})</span>
              <button className="adp-close" onClick={() => setBancaPopupOpen(false)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>

            <div className="adp-body">
              {/* Bảng chi tiết TVV — giống của AD nhưng không có phần tổng hợp ở trên */}
              <div className="adp-bottom">
                <div className="adp-section-label">Thông tin chi tiết</div>
                <div className="adp-table-wrap">
                  <table className="adp-table">
                    <thead>
                      <tr>
                        <th rowSpan={2} className="adp-th-stt">STT</th>
                        <th rowSpan={2} className="adp-th-code">Mã số</th>
                        <th rowSpan={2} className="adp-th-name">Họ tên TVV</th>
                        <th rowSpan={2} className="adp-th-pos">CV</th>
                        <th colSpan={bancaPopupData.months37.length} className="adp-th-ip">
                          <span className="adp-th-ip-label">IP</span>
                          <span className="adp-th-ip-unit">(Triệu đồng)</span>
                        </th>
                      </tr>
                      <tr>
                        {bancaPopupData.months37.map(m => (
                          <th key={m} className="adp-th-month">{m}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bancaPopupData.tvvTable.length === 0 && (
                        <tr><td colSpan={4 + bancaPopupData.months37.length} className="adp-empty">Chưa có TVV trong phòng Banca - PA</td></tr>
                      )}
                      {bancaPopupData.tvvTable.map(row => (
                        <tr key={row.agentCode}>
                          <td className="adp-td-stt">{row.stt}</td>
                          <td className="adp-td-code">{row.agentCode}</td>
                          <td className="adp-td-name">{row.agentName}</td>
                          <td className="adp-td-pos">{row.chucVu}</td>
                          {bancaPopupData.months37.map(m => {
                            const v = row.ipByMonth[m];
                            const vM = Math.round(v / 1000000);
                            return (
                              <td key={m} className={`adp-td-ip${v > 0 ? ' has' : ''}`}>
                                {v > 0 ? vM.toLocaleString('vi-VN') : '–'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== ADMIN LOGIN POPUP — đã chuyển sang giao diện chính ứng dụng (/src/app/page.tsx) ===== */}
    </div>
  );
}

/* ================= ROUTE /kpi (KPI0 — admin version) =================
   Đây là default export cho route /kpi. KPI0 dành cho admin, có đầy đủ
   nút back về main app và admin features. */
export default function KPIPage() {
  return <KPIDashboard standalone={false} />;
}

// Release marker: synchronized KPI navigation and contest participant source.
