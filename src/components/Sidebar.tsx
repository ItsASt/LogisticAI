import React from 'react';
import { History, Calendar, FileText, CheckCircle } from 'lucide-react';
import { Batch } from '../types.js';

interface SidebarProps {
  batches: Batch[];
  selectedBatchId: string | null;
  onSelectBatch: (id: string) => void;
}

export default function Sidebar({ batches, selectedBatchId, onSelectBatch }: SidebarProps) {
  // Format dates elegantly
  const formatBatchTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ' - ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch (e) {
      return isoString;
    }
  };

  return (
    <div className="bg-white border-r border-gray-200 h-full flex flex-col w-full md:w-80" id="historical-sidebar">
      <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center space-x-2">
        <History className="h-4 w-4 text-gray-500" />
        <span className="font-sans text-xs font-semibold tracking-wider uppercase text-gray-500">
          History & Batches ({batches.length})
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-gray-100 min-h-[180px] md:min-h-0" id="hist-list">
        {batches.length === 0 ? (
          <div className="p-8 text-center" id="empty-history-indicator">
            <Calendar className="h-8 w-8 text-gray-300 mx-auto mb-2" />
            <p className="text-xs text-gray-400 font-sans">No previous triage batches found yet.</p>
            <p className="text-[10px] text-gray-400 mt-1">Paste custom chats below to log your first batch.</p>
          </div>
        ) : (
          batches.map((batch) => {
            const isActive = selectedBatchId === batch.id;
            // Short glimpse from raw text
            const glimpseText = batch.raw_text.substring(0, 75).trim() + (batch.raw_text.length > 75 ? '...' : '');

            return (
              <button
                key={batch.id}
                onClick={() => onSelectBatch(batch.id)}
                className={`w-full text-left p-4 hover:bg-gray-55 transition-colors block focus:outline-none focus:bg-gray-50 cursor-pointer ${
                  isActive ? 'bg-gray-50 border-l-4 border-gray-900 pl-3' : 'border-l-4 border-transparent'
                }`}
                id={`batch-link-${batch.id}`}
              >
                <div className="flex justify-between items-start mb-1">
                  <div className="flex items-center space-x-1.5 text-xs text-gray-550 font-mono">
                    <Calendar className="h-3 w-3 text-gray-400" />
                    <span>{formatBatchTime(batch.created_at)}</span>
                  </div>
                  {isActive && (
                    <span className="inline-flex items-center rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-800">
                      Loaded
                    </span>
                  )}
                </div>
                <div className="flex items-start space-x-2">
                  <FileText className="h-3.5 w-3.5 text-gray-400 mt-0.5 shrink-0" />
                  <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed italic">
                    "{glimpseText}"
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
