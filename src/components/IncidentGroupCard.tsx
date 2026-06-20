import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, Copy, Check, Save, ShieldAlert, Tag, User } from 'lucide-react';
import { IncidentGroup, UnifiedMessage, UrgencyType, CategoryType } from '../types.ts';

interface IncidentGroupCardProps {
  key?: React.Key;
  group: IncidentGroup;
  onSaveCorrection: (messageId: string, urgency: UrgencyType | null, category: CategoryType | null) => Promise<void>;
  onSaveDraftEdit: (draftId: string, editedText: string) => Promise<void>;
  onMarkCopyDraft: (draftId: string) => Promise<void>;
}

export default function IncidentGroupCard({
  group,
  onSaveCorrection,
  onSaveDraftEdit,
  onMarkCopyDraft
}: IncidentGroupCardProps) {
  // Store local states for copies, drafts and active operations
  const [copiedDraftId, setCopiedDraftId] = useState<string | null>(null);
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [editingDrafts, setEditingDrafts] = useState<Record<string, string>>({});
  const [submittingCorrectionMsgId, setSubmittingCorrectionMsgId] = useState<string | null>(null);

  // Styling maps
  const urgencyStyles: Record<UrgencyType, { bg: string; text: string; border: string; icon: any }> = {
    urgent: {
      bg: 'bg-red-50',
      text: 'text-red-700',
      border: 'border-red-200',
      icon: AlertCircle
    },
    review: {
      bg: 'bg-amber-50',
      text: 'text-amber-805',
      border: 'border-amber-200',
      icon: AlertTriangle
    },
    routine: {
      bg: 'bg-teal-50',
      text: 'text-teal-700',
      border: 'border-teal-200',
      icon: CheckCircle
    }
  };

  const categoryLabels: Record<CategoryType, string> = {
    vehicle_issue: '🚚 Vehicle Issue',
    cold_chain: '❄️ Cold Chain Alert',
    delivery: '📦 Delivery Update',
    finance_ops: '💸 Finance & Tolling',
    general: '💬 Routine / General'
  };

  // Human friendly labels for group identifiers
  const cleanGroupKey = (key: string) => {
    return key
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const handleCopy = async (draftId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDraftId(draftId);
      await onMarkCopyDraft(draftId);
      setTimeout(() => {
        setCopiedDraftId(null);
      }, 2000);
    } catch (e) {
      console.error('Clipboard copy failed:', e);
    }
  };

  const handleDraftChange = (draftId: string, newVal: string) => {
    setEditingDrafts(prev => ({
      ...prev,
      [draftId]: newVal
    }));
  };

  const saveDraftChanges = async (draftId: string, msgId: string) => {
    const currentText = editingDrafts[draftId];
    if (currentText === undefined) return;
    setSavingDraftId(draftId);
    try {
      await onSaveDraftEdit(draftId, currentText);
      // Clean temporary editing cache to show saved confirmation
      const newEditMap = { ...editingDrafts };
      delete newEditMap[draftId];
      setEditingDrafts(newEditMap);
    } catch (e) {
      console.error('Failed to save edited draft:', e);
    } finally {
      setSavingDraftId(null);
    }
  };

  const triggerCorrection = async (messageId: string, changedUrgency: UrgencyType | null, changedCategory: CategoryType | null) => {
    setSubmittingCorrectionMsgId(messageId);
    try {
      await onSaveCorrection(messageId, changedUrgency, changedCategory);
    } catch (e) {
      console.error('Failed to submit correction:', e);
    } finally {
      setSubmittingCorrectionMsgId(null);
    }
  };

  const groupStyle = urgencyStyles[group.urgency];
  const GroupUrgencyIcon = groupStyle.icon;

  return (
    <div
      className={`rounded-xl border ${groupStyle.border} bg-white shadow-xs overflow-hidden transition-all mb-6`}
      id={`incident-group-${group.key}`}
    >
      {/* Group Header Badge Ribbon */}
      <div className={`px-4 py-3 border-b ${groupStyle.border} ${groupStyle.bg} flex flex-wrap items-center justify-between gap-y-2`}>
        <div className="flex items-center space-x-2.5">
          <GroupUrgencyIcon className={`h-5 w-5 ${groupStyle.text} shrink-0`} />
          <h3 className="font-sans font-bold text-gray-900 text-sm tracking-tight">
            Incident Group: {cleanGroupKey(group.key)}
          </h3>
        </div>

        <div className="flex items-center space-x-2">
          {/* Category Badge */}
          <span className="inline-flex items-center rounded-md bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700 select-none">
            {categoryLabels[group.category]}
          </span>
          {/* Urgency Badge */}
          <span className={`inline-flex items-center rounded-md ${groupStyle.bg} px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${groupStyle.text} border ${groupStyle.border} select-none`}>
            {group.urgency.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Grid: Messages on Left, Draft replies on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-gray-200">
        
        {/* Left Column: Original Messages */}
        <div className="p-4 sm:p-6 space-y-4 bg-gray-50/10">
          <h4 className="text-xs font-semibold text-gray-400 font-sans tracking-wide uppercase mb-3">Incoming Conversation Log</h4>
          
          {group.messages.map((msg, idx) => {
            const hasCorrection = !!msg.correction;
            const effectiveUrgency = msg.correction?.corrected_urgency || msg.classification.urgency;
            const effectiveCategory = msg.correction?.corrected_category || msg.classification.category;

            return (
              <div key={msg.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3 relative" id={`msg-wrapper-${msg.id}`}>
                {/* Meta Row */}
                <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                  <div className="flex items-center space-x-2 font-medium text-gray-800">
                    <User className="h-3.5 w-3.5 text-gray-400" />
                    <span className="font-semibold">{msg.sender}</span>
                  </div>
                  {msg.raw_timestamp && (
                    <span className="text-gray-400 font-mono text-[11px] bg-gray-50 px-2 py-0.5 rounded-sm">
                      {msg.raw_timestamp}
                    </span>
                  )}
                </div>

                {/* Main Message Textbox */}
                <div className="text-gray-800 text-xs sm:text-sm font-sans leading-relaxed whitespace-pre-wrap bg-gray-50/50 p-3 rounded-lg border border-gray-100 select-all italic">
                  "{msg.text}"
                </div>

                {/* AI Reasoning Insight */}
                <div className="flex items-start space-x-1.5 text-xs text-gray-500 bg-gray-50 px-2.5 py-2 rounded-md">
                  <span className="font-bold text-gray-700 shrink-0 select-none">AI Reason:</span>
                  <span>{msg.classification.reasoning}</span>
                </div>

                {/* Override Panel (Corrections) */}
                <div className="border-t border-gray-100 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center space-x-1 text-xs text-gray-500">
                    <ShieldAlert className="h-3.5 w-3.5 text-gray-400" />
                    <span>Correction Hub:</span>
                    {hasCorrection && (
                      <span className="text-emerald-600 font-medium ml-1">✓ Overridden</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {/* Urgency correction select toggler */}
                    <select
                      value={effectiveUrgency}
                      onChange={(e) => triggerCorrection(msg.id, e.target.value as UrgencyType, effectiveCategory)}
                      disabled={submittingCorrectionMsgId === msg.id}
                      className="px-2 py-1 rounded bg-white border border-gray-300 text-gray-700 font-medium focus:ring-1 focus:ring-gray-900 focus:outline-none cursor-pointer disabled:opacity-50"
                      id={`correct-urgency-${msg.id}`}
                    >
                      <option value="urgent">🔴 Urgent</option>
                      <option value="review">🟡 Review</option>
                      <option value="routine">🟢 Routine</option>
                    </select>

                    {/* Category correction select toggler */}
                    <select
                      value={effectiveCategory}
                      onChange={(e) => triggerCorrection(msg.id, effectiveUrgency, e.target.value as CategoryType)}
                      disabled={submittingCorrectionMsgId === msg.id}
                      className="px-2 py-1 rounded bg-white border border-gray-300 text-gray-700 font-medium focus:ring-1 focus:ring-gray-900 focus:outline-none cursor-pointer disabled:opacity-50"
                      id={`correct-category-${msg.id}`}
                    >
                      <option value="vehicle_issue">🚚 Vehicle Issue</option>
                      <option value="cold_chain">❄️ Cold Chain</option>
                      <option value="delivery">📦 Delivery</option>
                      <option value="finance_ops">💸 Finance Ops</option>
                      <option value="general">💬 General</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Column: AI Draft Actions */}
        <div className="p-4 sm:p-6 flex flex-col justify-between space-y-4">
          <div>
            <h4 className="text-xs font-semibold text-gray-400 font-sans tracking-wide uppercase mb-3">
              Action Center & Draft Replies
            </h4>

            {group.messages.filter(m => m.draft).length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-xs bg-gray-50 rounded-xl" id="no-draft-flag">
                <CheckCircle className="h-6 w-6 text-emerald-400 mx-auto mb-2" />
                No drafts registered for this group. Routine status confirmations require no operations outreach.
              </div>
            ) : (
              group.messages
                .filter(m => m.draft)
                .map((msg) => {
                  const draft = msg.draft!;
                  const isCopied = copiedDraftId === draft.id || draft.copied;
                  const currentTextValue = editingDrafts[draft.id] !== undefined ? editingDrafts[draft.id] : (draft.edited_text !== null ? draft.edited_text : draft.draft_text);
                  const isDirty = editingDrafts[draft.id] !== undefined && editingDrafts[draft.id] !== (draft.edited_text !== null ? draft.edited_text : draft.draft_text);

                  return (
                    <div key={draft.id} className="space-y-2 border border-gray-100 p-4 rounded-xl bg-slate-50/40 relative mb-4" id={`draft-block-${draft.id}`}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-gray-600 font-mono">Draft for {msg.sender}</span>
                        {draft.edited_text && !isDirty && (
                          <span className="text-gray-400 italic text-[10px]">Edited</span>
                        )}
                      </div>

                      {/* Textarea for immediate operator rewrite */}
                      <textarea
                        value={currentTextValue}
                        onChange={(e) => handleDraftChange(draft.id, e.target.value)}
                        className="w-full min-h-[100px] text-xs sm:text-sm p-3 rounded-lg border border-gray-300 bg-white shadow-2xs font-mono leading-relaxed text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent resize-y"
                        placeholder="Draft reply on behalf of Riya..."
                        id={`draft-textarea-${draft.id}`}
                      />

                      {/* Control Panel: Copy & Save */}
                      <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                        <div>
                          {isDirty && (
                            <button
                              onClick={() => saveDraftChanges(draft.id, msg.id)}
                              disabled={savingDraftId === draft.id}
                              className="inline-flex items-center space-x-1.5 rounded bg-gray-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-gray-800 focus:outline-none disabled:opacity-50 cursor-pointer transition-all"
                              id={`save-draft-btn-${draft.id}`}
                            >
                              <Save className="h-3 w-3" />
                              <span>{savingDraftId === draft.id ? 'Saving...' : 'Save Draft'}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handleCopy(draft.id, currentTextValue)}
                            className={`inline-flex items-center space-x-1.5 rounded border px-2.5 py-1.5 text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                              isCopied
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                            }`}
                            id={`copy-draft-btn-${draft.id}`}
                          >
                            {isCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{isCopied ? 'Copied to Clipboard!' : 'Copy Draft'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          {/* Quick Ops Note */}
          <div className="text-[11px] text-gray-400 font-sans italic bg-gray-50 p-2.5 rounded-md border border-gray-100">
            📌 Operator Guideline: WhatsApp draft generation matches the driver's regional dialects (Hinglish/English) to reinforce familiar trust. Edit content as needed before dispatching.
          </div>
        </div>

      </div>
    </div>
  );
}
