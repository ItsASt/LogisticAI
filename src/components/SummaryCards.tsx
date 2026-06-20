import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, FileText } from 'lucide-react';
import { IncidentGroup, UnifiedMessage } from '../types.js';

interface SummaryCardsProps {
  groups: IncidentGroup[];
}

export default function SummaryCards({ groups }: SummaryCardsProps) {
  // Count messages across all categories
  let urgentCount = 0;
  let reviewCount = 0;
  let routineCount = 0;
  let totalCount = 0;

  for (const group of groups) {
    for (const msg of group.messages) {
      totalCount++;
      // Check correction first, then original classification
      const effUrgency = msg.correction?.corrected_urgency || msg.classification.urgency;
      if (effUrgency === 'urgent') urgentCount++;
      else if (effUrgency === 'review') reviewCount++;
      else if (effUrgency === 'routine') routineCount++;
    }
  }

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 mb-6" id="summary-cards-container">
      {/* Total Card */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs" id="stat-card-total">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-500 font-sans tracking-wide uppercase">Parsed Messages</span>
          <div className="rounded-lg bg-gray-50 p-1.5 text-gray-500">
            <FileText className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-bold font-sans text-gray-900">{totalCount}</span>
          <span className="text-[10px] text-gray-400 font-mono">Current Batch</span>
        </div>
      </div>

      {/* Urgent Card */}
      <div className="rounded-xl border border-red-100 bg-red-50/20 p-4 shadow-xs" id="stat-card-urgent">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-red-700 font-sans tracking-wide uppercase">Urgent action</span>
          <div className="rounded-lg bg-red-50 p-1.5 text-red-600">
            <AlertCircle className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-bold font-sans text-red-700">{urgentCount}</span>
          <span className="rounded-md bg-red-100/50 px-1.5 py-0.5 text-[9px] font-semibold text-red-700">Immediate</span>
        </div>
      </div>

      {/* Review Card */}
      <div className="rounded-xl border border-amber-150 bg-amber-50/20 p-4 shadow-xs" id="stat-card-review">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-amber-700 font-sans tracking-wide uppercase">Operational review</span>
          <div className="rounded-lg bg-amber-50 p-1.5 text-amber-600">
            <AlertTriangle className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-bold font-sans text-amber-700">{reviewCount}</span>
          <span className="rounded-md bg-amber-100/50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700">Same Day</span>
        </div>
      </div>

      {/* Routine Card */}
      <div className="rounded-xl border border-teal-100 bg-teal-50/10 p-4 shadow-xs" id="stat-card-routine">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-teal-700 font-sans tracking-wide uppercase">Routine updates</span>
          <div className="rounded-lg bg-teal-50 p-1.5 text-teal-600">
            <CheckCircle className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-bold font-sans text-teal-700">{routineCount}</span>
          <span className="rounded-md bg-teal-100/50 px-1.5 py-0.5 text-[9px] font-semibold text-teal-700">FYI Only</span>
        </div>
      </div>
    </div>
  );
}
