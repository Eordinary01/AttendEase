import React, { useState } from 'react';
import {
  Smartphone,
  Laptop,
  Apple,
  Download,
  WifiOff,
  ShieldCheck,
  Camera,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Share,
  PlusSquare,
  Sparkles,
  Users,
  GraduationCap,
  BookOpen,
} from 'lucide-react';

export default function PWAInstallGuide() {
  const [activePlatform, setActivePlatform] = useState('android');
  const [activeRole, setActiveRole] = useState('student');

  return (
    <div className="min-h-screen bg-surface-subtle dark:bg-zinc-950 text-ink dark:text-zinc-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Header Hero */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Progressive Web App (PWA)
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink dark:text-white">
            Install AttendEase on Your Device
          </h1>
          <p className="text-base sm:text-lg text-ink-muted dark:text-zinc-400 max-w-2xl mx-auto">
            Get instant home-screen access, full offline capabilities, and high-speed attendance marking without app-store downloads.
          </p>
        </div>

        {/* Audience / Persona Switcher */}
        <div className="bg-surface dark:bg-zinc-900 border border-line dark:border-zinc-800 rounded-2xl p-6 shadow-xs">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted dark:text-zinc-400 mb-4 text-center">
            Designed for Your Role
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'student', label: 'Students', icon: GraduationCap, benefit: 'Offline schedule, admit cards & QR event entry' },
              { id: 'teacher', label: 'Faculty & Teachers', icon: BookOpen, benefit: 'Offline face attendance queue & auto-sync' },
              { id: 'parent', label: 'Parents', icon: Users, benefit: 'Instant alerts, attendance reports & fee receipts' },
            ].map((role) => {
              const Icon = role.icon;
              const isSelected = activeRole === role.id;
              return (
                <button
                  key={role.id}
                  onClick={() => setActiveRole(role.id)}
                  className={`p-4 rounded-xl text-left border transition ${
                    isSelected
                      ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-xs'
                      : 'border-line dark:border-zinc-800 hover:bg-surface-subtle dark:hover:bg-zinc-850'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-2">
                    <Icon className={`w-5 h-5 ${isSelected ? 'text-primary' : 'text-ink-muted'}`} />
                    <span className="font-bold text-sm">{role.label}</span>
                  </div>
                  <p className="text-xs text-ink-muted dark:text-zinc-400">{role.benefit}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Platform Installation Guide Tabs */}
        <div className="bg-surface dark:bg-zinc-900 border border-line dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-line dark:border-zinc-800 pb-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Download className="w-5 h-5 text-primary" /> Step-by-Step Installation
            </h2>
            <div className="flex items-center gap-1.5 p-1 bg-surface-subtle dark:bg-zinc-800 rounded-xl">
              <button
                onClick={() => setActivePlatform('android')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                  activePlatform === 'android' ? 'bg-primary text-white shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Smartphone className="w-4 h-4" /> Android
              </button>
              <button
                onClick={() => setActivePlatform('ios')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                  activePlatform === 'ios' ? 'bg-primary text-white shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Apple className="w-4 h-4" /> iOS / iPadOS
              </button>
              <button
                onClick={() => setActivePlatform('desktop')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                  activePlatform === 'desktop' ? 'bg-primary text-white shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Laptop className="w-4 h-4" /> Desktop
              </button>
            </div>
          </div>

          {/* Android Tab Content */}
          {activePlatform === 'android' && (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted dark:text-zinc-400">
                Works with <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or <strong>Samsung Internet</strong> on Android 8.0+.
              </p>
              <ol className="space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <div>
                    <p className="font-semibold">Open AttendEase in Chrome</p>
                    <p className="text-xs text-ink-muted">Navigate to your campus URL (e.g. <code>campus.attendease.app</code>).</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <div>
                    <p className="font-semibold">Tap the Installation Banner or Menu</p>
                    <p className="text-xs text-ink-muted">Tap <strong>"Install App"</strong> on the bottom prompt, or tap the three dots menu (⋮) in the top-right corner.</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">3</span>
                  <div>
                    <p className="font-semibold">Confirm "Add to Home screen" / "Install"</p>
                    <p className="text-xs text-ink-muted">The AttendEase icon will appear on your home screen and app drawer with standalone window display.</p>
                  </div>
                </li>
              </ol>
            </div>
          )}

          {/* iOS Tab Content */}
          {activePlatform === 'ios' && (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted dark:text-zinc-400">
                Apple requires installing PWAs through the native <strong>Safari</strong> browser on iOS 14.3+.
              </p>
              <ol className="space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <div>
                    <p className="font-semibold">Open in Apple Safari</p>
                    <p className="text-xs text-ink-muted">Open your campus AttendEase portal in Safari.</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <div>
                    <p className="font-semibold flex items-center gap-1.5">
                      Tap the Share Button <Share className="w-4 h-4 text-primary inline" />
                    </p>
                    <p className="text-xs text-ink-muted">Located in the bottom navigation bar of Safari.</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">3</span>
                  <div>
                    <p className="font-semibold flex items-center gap-1.5">
                      Select "Add to Home Screen" <PlusSquare className="w-4 h-4 text-primary inline" />
                    </p>
                    <p className="text-xs text-ink-muted">Scroll down in the share sheet, tap <strong>Add to Home Screen</strong>, and tap <strong>Add</strong> in the top-right corner.</p>
                  </div>
                </li>
              </ol>
            </div>
          )}

          {/* Desktop Tab Content */}
          {activePlatform === 'desktop' && (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted dark:text-zinc-400">
                Install as a lightweight native desktop app on <strong>Windows</strong>, <strong>macOS</strong>, or <strong>Linux</strong> using Chrome or Edge.
              </p>
              <ol className="space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <div>
                    <p className="font-semibold">Look for the Install Icon in the URL Address Bar</p>
                    <p className="text-xs text-ink-muted">Chrome / Edge displays an installation icon on the right side of the address bar.</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <div>
                    <p className="font-semibold">Click "Install AttendEase"</p>
                    <p className="text-xs text-ink-muted">The app launches in a dedicated, distraction-free sovereign window without browser tabs or URL clutter.</p>
                  </div>
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Offline Architecture & Security Transparency */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Offline Capabilities */}
          <div className="bg-surface dark:bg-zinc-900 border border-line dark:border-zinc-800 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 text-primary">
              <WifiOff className="w-5 h-5" />
              <h3 className="font-bold text-sm uppercase tracking-wider">Offline Capabilities</h3>
            </div>
            <ul className="space-y-2.5 text-xs text-ink-muted dark:text-zinc-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span><strong>App Shell Caching:</strong> Fast navigation and dashboard view even in dead-zones.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span><strong>IndexedDB Attendance Queue:</strong> Teachers can mark attendance offline; payloads queue locally and synchronize automatically once reconnected.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span><strong>Model Weight Caching:</strong> 128-D neural network model weights remain cached locally so camera face matching works in offline classrooms.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <span><strong>Network-Only:</strong> Financial fee payments, live SSE notifications, and password resets require active connectivity.</span>
              </li>
            </ul>
          </div>

          {/* Privacy & Zero-Photo Storage */}
          <div className="bg-surface dark:bg-zinc-900 border border-line dark:border-zinc-800 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 text-primary">
              <ShieldCheck className="w-5 h-5" />
              <h3 className="font-bold text-sm uppercase tracking-wider">Privacy & Security</h3>
            </div>
            <ul className="space-y-2.5 text-xs text-ink-muted dark:text-zinc-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span><strong>Zero Raw Photo Storage:</strong> Student photos are never stored. Only mathematical 128-D facial vector descriptors are kept.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span><strong>Zero-Leakage API Boundary:</strong> Service worker NEVER caches authenticated API responses, eliminating cross-tenant or cross-user data leakage.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span><strong>Instant Cache Purge:</strong> Logging out immediately purges local biometric descriptors and session caches.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Camera Troubleshooting */}
        <div className="bg-surface dark:bg-zinc-900 border border-line dark:border-zinc-800 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 text-ink dark:text-white">
            <Camera className="w-5 h-5 text-primary" />
            <h3 className="font-bold text-base">Camera & Biometric Attendance Troubleshooting</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-ink-muted dark:text-zinc-400">
            <div className="p-3 bg-surface-subtle dark:bg-zinc-800/50 rounded-xl space-y-1">
              <p className="font-semibold text-ink dark:text-zinc-200">1. Permission Blocked</p>
              <p>Tap the lock icon in the browser address bar, set Camera to <strong>"Allow"</strong>, and refresh the page.</p>
            </div>
            <div className="p-3 bg-surface-subtle dark:bg-zinc-800/50 rounded-xl space-y-1">
              <p className="font-semibold text-ink dark:text-zinc-200">2. Lighting & Glare</p>
              <p>Avoid strong backlights directly behind students. Ensure classroom overhead lighting illuminates the face evenly.</p>
            </div>
            <div className="p-3 bg-surface-subtle dark:bg-zinc-800/50 rounded-xl space-y-1">
              <p className="font-semibold text-ink dark:text-zinc-200">3. Camera In Use</p>
              <p>Ensure no other video app (Zoom, Google Meet, Camera app) is holding the webcam device lock.</p>
            </div>
          </div>
        </div>

        {/* Call-to-Action Footer */}
        <div className="text-center pt-4">
          <a
            href="/login"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary-hover text-white font-semibold text-sm rounded-xl shadow-md transition"
          >
            Go to Campus Login <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
}
