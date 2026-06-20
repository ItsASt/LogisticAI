import React, { useState, useEffect } from 'react';
import Header from './components/Header.tsx';
import Sidebar from './components/Sidebar.tsx';
import SummaryCards from './components/SummaryCards.tsx';
import IncidentGroupCard from './components/IncidentGroupCard.tsx';
import { SAMPLE_BATCH } from './sampleData.ts';
import { Batch, IncidentGroup, UrgencyType, CategoryType } from './types.ts';
import { Layers, FileText, Send, Sparkles, RefreshCw, AlertCircle, Trash2 } from 'lucide-react';

export default function App() {
  // Main states
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [incidentGroups, setIncidentGroups] = useState<IncidentGroup[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);

  const [rawText, setRawText] = useState<string>('');
  const [isTriageLoading, setIsTriageLoading] = useState<boolean>(false);
  const [triageStep, setTriageStep] = useState<string>('');

  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [uiError, setUiError] = useState<string | null>(null);

  // Initialize and check status
  useEffect(() => {
    checkHealthAndFetch();
  }, []);

  const checkHealthAndFetch = async () => {
    setIsRefreshing(true);
    setUiError(null);
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const status = await res.json();
        setSupabaseConnected(!!status.supabaseConnected);
      }
    } catch (e) {
      console.warn('Health check unreachable, using offline mock detection modes:', e);
    }

    try {
      await fetchBatches();
    } catch (e: any) {
      setUiError(`Could not sync batch feed. Please verify the backend service is listening: ${e.message}`);
    } finally {
      setIsRefreshing(false);
    }
  };

  const fetchBatches = async (selectFirstId: string | null = null) => {
    const res = await fetch('/api/batches');
    if (!res.ok) {
      let errMsg = 'API server failed to deliver batch queue.';
      try {
        const txt = await res.text();
        if (txt && txt.length < 250) {
          errMsg = txt;
        } else {
          errMsg = `HTTP error ${res.status}: ${res.statusText}`;
        }
      } catch (_) {
        errMsg = `HTTP error ${res.status}: ${res.statusText}`;
      }
      throw new Error(errMsg);
    }
    const d: Batch[] = await res.json();
    setBatches(d);

    // Auto-select latest or first
    if (selectFirstId) {
      await loadBatchDetail(selectFirstId);
    } else if (d.length > 0 && !selectedBatchId) {
      await loadBatchDetail(d[0].id);
    }
  };

  const loadBatchDetail = async (id: string) => {
    setUiError(null);
    try {
      const res = await fetch(`/api/batches/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedBatchId(id);
        setSelectedBatch(data.batch);
        setIncidentGroups(data.incidentGroups || []);
      } else {
        let errMsg = 'Batch not found.';
        try {
          const err = await res.json();
          errMsg = err.error || errMsg;
        } catch (_) {
          try {
            const txt = await res.text();
            if (txt && txt.length < 250) {
              errMsg = txt;
            } else {
              errMsg = `HTTP error ${res.status}: ${res.statusText}`;
            }
          } catch (_) {
            errMsg = `HTTP error ${res.status}: ${res.statusText}`;
          }
        }
        throw new Error(errMsg);
      }
    } catch (e: any) {
      setUiError(`Failed to fetch custom batch details: ${e.message}`);
    }
  };

  // Submit new triage
  const handleTriageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawText.trim().length === 0) {
      setUiError('Please enter some text or load our loaded logistics sample telemetry.');
      return;
    }

    setUiError(null);
    setIsTriageLoading(true);

    // Staggered status indicators for immersive operational experience
    const loadingSteps = [
      'Booting Gemini 3.5 High-Speed Parser Engine...',
      'De-constructing mixed English and Hinglish language structures...',
      'Categorizing operational impacts (freezer temps, fuel costs, breakdowns)...',
      'Assessing priority matrices & applying safety classifier bias...',
      'Clustering conversation lines by unified Incident IDs...',
      'Formulating regional-dialect WhatsApp replies...',
      'Writing secure storage transactions...'
    ];

    let currentStepIdx = 0;
    setTriageStep(loadingSteps[0]);

    const interval = setInterval(() => {
      if (currentStepIdx < loadingSteps.length - 1) {
        currentStepIdx++;
        setTriageStep(loadingSteps[currentStepIdx]);
      }
    }, 1800);

    try {
      const response = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText })
      });

      clearInterval(interval);

      if (!response.ok) {
        let errMsg = 'Server rejected parsing proposal.';
        try {
          const errorData = await response.json();
          errMsg = errorData.error || errMsg;
        } catch (_) {
          try {
            const txt = await response.text();
            if (txt && txt.length < 250) {
              errMsg = txt;
            } else {
              errMsg = `HTTP error ${response.status}: ${response.statusText}`;
            }
          } catch (_) {
            errMsg = `HTTP error ${response.status}: ${response.statusText}`;
          }
        }
        throw new Error(errMsg);
      }

      const data = await response.json();
      setRawText('');
      // Reload batches and focus on the newly triaged batch
      await fetchBatches(data.batchId);
    } catch (err: any) {
      clearInterval(interval);
      setUiError(err.message || 'Failure occurred during triage parsing.');
    } finally {
      setIsTriageLoading(false);
      setTriageStep('');
    }
  };

  // Save changes back to database
  const handleSaveCorrection = async (messageId: string, urgency: UrgencyType | null, category: CategoryType | null) => {
    try {
      const response = await fetch('/api/corrections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, correctedUrgency: urgency, correctedCategory: category })
      });

      if (!response.ok) throw new Error('Correction storage failure');

      // Refresh page data from currently active batch
      if (selectedBatchId) {
        await loadBatchDetail(selectedBatchId);
      }
    } catch (e: any) {
      setUiError(`Failed to save manual classification override: ${e.message}`);
    }
  };

  const handleSaveDraftEdit = async (draftId: string, editedText: string) => {
    try {
      const response = await fetch('/api/drafts/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftId, editedText })
      });

      if (!response.ok) throw new Error('Draft updates failure');
      
      if (selectedBatchId) {
        await loadBatchDetail(selectedBatchId);
      }
    } catch (e: any) {
      setUiError(`Failed to save draft edits: ${e.message}`);
    }
  };

  const handleMarkCopyDraft = async (draftId: string) => {
    try {
      const response = await fetch('/api/drafts/copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftId })
      });

      if (!response.ok) throw new Error('Could not flag copied status on database');
      
      // Update local state gently to avoid triggering a hard network reload that disrupts Riya's screen position
      setIncidentGroups(prevGroups => {
        return prevGroups.map(group => {
          return {
            ...group,
            messages: group.messages.map(msg => {
              if (msg.draft && msg.draft.id === draftId) {
                return {
                  ...msg,
                  draft: {
                    ...msg.draft,
                    copied: true
                  }
                };
              }
              return msg;
            })
          };
        });
      });
    } catch (e) {
      console.warn('Failed to post copy analytics:', e);
    }
  };

  const loadSample = () => {
    setRawText(SAMPLE_BATCH);
    setUiError(null);
  };

  const clearInput = () => {
    setRawText('');
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col text-stone-900" id="main-portal-container">
      {/* Header */}
      <Header
        supabaseConnected={supabaseConnected}
        onRefresh={checkHealthAndFetch}
        isRefreshing={isRefreshing}
      />

      {/* Main Container Grid */}
      <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 gap-6">
        
        {/* Left Column: Historical Sidebar */}
        <div className="w-full md:w-80 shrink-0">
          <Sidebar
            batches={batches}
            selectedBatchId={selectedBatchId}
            onSelectBatch={loadBatchDetail}
          />
        </div>

        {/* Right Column: Workflow dashboard */}
        <div className="flex-1 flex flex-col min-w-0">
          
          {/* User notifications/errors banner */}
          {uiError && (
            <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-4 text-xs sm:text-sm text-red-800 flex items-start space-x-2" id="ui-event-alert">
              <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold block mb-0.5">Operation Notice:</span>
                <span>{uiError}</span>
              </div>
              <button onClick={() => setUiError(null)} className="text-red-400 hover:text-red-700 font-sans ml-2">×</button>
            </div>
          )}

          {/* Pasted Message Parser Form */}
          <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-xs mb-6" id="input-section">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex items-center space-x-2">
                <FileText className="h-4 w-4 text-gray-500" />
                <h2 className="font-sans font-bold text-gray-900 text-sm tracking-tight">Paste Raw Communications Log</h2>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={loadSample}
                  className="inline-flex items-center space-x-1 rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition-colors border border-amber-200 cursor-pointer"
                  id="load-sample-btn"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Load Sample Batch</span>
                </button>
                {rawText && (
                  <button
                    type="button"
                    onClick={clearInput}
                    className="inline-flex items-center space-x-1 rounded bg-stone-100 px-2 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-200 transition-colors border border-stone-200 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleTriageSubmit} className="space-y-4">
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste unread raw transcripts here (e.g. '[08:15 Amit]: Driver is stuck...', email chains, or customer tickets)..."
                disabled={isTriageLoading}
                className="w-full min-h-[140px] p-4 text-xs sm:text-sm font-mono tracking-normal leading-relaxed rounded-lg border border-gray-300 bg-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent placeholder-gray-400"
                id="raw-triage-textarea"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isTriageLoading || rawText.trim().length === 0}
                  className="inline-flex items-center space-x-2 rounded-lg bg-gray-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:ring-offset-2 disabled:opacity-50 transition-all cursor-pointer"
                  id="submit-triage-btn"
                >
                  {isTriageLoading ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>Processing Batch...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Analyze and Classify Messages</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Immersive Loading Step Indicator */}
            {isTriageLoading && (
              <div className="mt-4 p-4 border border-blue-105 bg-blue-50/20 rounded-lg animate-pulse" id="loading-stage-block">
                <div className="flex items-center space-x-3">
                  <div className="relative shrink-0">
                    <div className="h-6 w-6 rounded-full border-2 border-blue-600 border-t-transparent animate-spin"></div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-blue-900">Running AI Logistics Classification Engine</p>
                    <p className="text-[11px] text-blue-700 font-mono mt-0.5">{triageStep}</p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Triage Analytics View */}
          {selectedBatch ? (
            <div className="space-y-4" id="triage-output-dashboard">
              {/* Batch General Overview Card */}
              <div className="flex justify-between items-center bg-white border border-gray-200 p-4 rounded-xl shadow-2xs">
                <div>
                  <h3 className="text-xs font-semibold text-gray-400 font-sans tracking-wide uppercase">Active Dataset Context</h3>
                  <p className="text-xs text-gray-550 font-mono mt-0.5">
                    Batch UUID: {selectedBatch.id}
                  </p>
                </div>
                <div className="text-right text-xs text-gray-500 font-mono">
                  Timestamp: {new Date(selectedBatch.created_at).toLocaleString()}
                </div>
              </div>

              {/* Summary Stats cards */}
              <SummaryCards groups={incidentGroups} />

              <div className="flex items-center space-x-2 mb-2">
                <Layers className="h-4 w-4 text-gray-500" />
                <h3 className="font-sans font-bold text-gray-900 text-sm tracking-tight">Prioritized Incident Groups</h3>
              </div>

              {/* Incident Groups list sorted urgent first */}
              {incidentGroups.length === 0 ? (
                <div className="p-12 text-center bg-white border border-gray-200 rounded-xl" id="no-parsed-messages">
                  <p className="text-xs text-gray-500">No active operational messages resolved for this batch.</p>
                </div>
              ) : (
                incidentGroups.map((group) => (
                  <IncidentGroupCard
                    key={group.key}
                    group={group}
                    onSaveCorrection={handleSaveCorrection}
                    onSaveDraftEdit={handleSaveDraftEdit}
                    onMarkCopyDraft={handleMarkCopyDraft}
                  />
                ))
              )}
            </div>
          ) : (
            !isTriageLoading && (
              <div className="text-center p-12 bg-white border border-gray-200 rounded-xl" id="initial-blank-state">
                <FileText className="h-12 w-12 text-stone-300 mx-auto mb-3" />
                <h3 className="font-sans font-semibold text-stone-700 text-sm">No Active Triaged Batch</h3>
                <p className="text-xs text-stone-400 mt-1 max-w-sm mx-auto leading-relaxed">
                  To get started, click the <b>Load Sample Batch</b> button above or paste an existing WhatsApp export stream directly, then click analyze.
                </p>
              </div>
            )
          )}

        </div>

      </div>
    </div>
  );
}
