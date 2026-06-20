import React from 'react';
import { ShieldCheck, Database, RefreshCw, Layers } from 'lucide-react';

interface HeaderProps {
  supabaseConnected: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export default function Header({ supabaseConnected, onRefresh, isRefreshing }: HeaderProps) {
  return (
    <header className="border-b border-gray-200 bg-white" id="app-header">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Brand/Logo */}
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 text-white">
              <Layers className="h-5 w-5" id="brand-logo" />
            </div>
            <div>
              <h1 className="font-sans text-lg font-semibold tracking-tight text-gray-900">Message Triage</h1>
              <p className="text-xs text-gray-500 font-mono">Logistics Ops Portal for Riya</p>
            </div>
          </div>

          {/* Status & Sync Controls */}
          <div className="flex items-center space-x-4">
            {/* Health Indicators */}
            <div className="flex items-center space-x-2 rounded-full bg-gray-50 px-3 py-1.5 text-xs text-gray-600 border border-gray-100">
              <Database className="h-3.5 w-3.5 text-gray-500" />
              <span className="font-medium">Data Layer:</span>
              {supabaseConnected ? (
                <span className="inline-flex items-center text-emerald-600 font-semibold">
                  <span className="mr-1 h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                  Supabase DB
                </span>
              ) : (
                <span className="inline-flex items-center text-amber-600 font-semibold">
                  <span className="mr-1 h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                  Local Engine (Demo)
                </span>
              )}
            </div>

            {/* Refresh Button */}
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center space-x-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-xs hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:ring-offset-2 disabled:opacity-50 transition-all cursor-pointer"
              id="refresh-feed-btn"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Sync Feed'}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
