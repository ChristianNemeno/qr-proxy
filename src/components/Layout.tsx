import { LogOut, Plus, QrCode } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { User } from "../lib/api";

interface LayoutProps {
  user: User;
  onLogout: () => void;
  children: ReactNode;
}

export function Layout({ user, onLogout, children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 font-semibold text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <QrCode className="h-5 w-5" />
            </span>
            <span className="text-lg tracking-tight">QR Proxy</span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              to="/links/new"
              className="hidden items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-800 sm:inline-flex"
            >
              <Plus className="h-4 w-4" />
              New QR
            </Link>
            <div className="hidden text-right sm:block">
              <div className="text-xs font-medium text-slate-700">
                {user.name || user.email}
              </div>
              {user.name && (
                <div className="text-[11px] text-slate-400">{user.email}</div>
              )}
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
