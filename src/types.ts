export interface Batch {
  id: string;
  created_at: string;
  raw_text: string;
}

export interface Message {
  id: string;
  batch_id: string;
  sender: string;
  raw_timestamp: string | null;
  text: string;
  created_at: string;
}

export type UrgencyType = 'urgent' | 'review' | 'routine';
export type CategoryType = 'vehicle_issue' | 'cold_chain' | 'delivery' | 'finance_ops' | 'general';

export interface Classification {
  id: string;
  message_id: string;
  urgency: UrgencyType;
  category: CategoryType;
  incident_group: string;
  reasoning: string;
  model_version: string;
  created_at: string;
}

export interface Correction {
  id: string;
  message_id: string;
  corrected_urgency: UrgencyType | null;
  corrected_category: CategoryType | null;
  corrected_by: string;
  created_at: string;
}

export interface Draft {
  id: string;
  message_id: string;
  draft_text: string;
  edited_text: string | null;
  copied: boolean;
  created_at: string;
}

// Frontend structural representation
export interface UnifiedMessage {
  id: string;
  batch_id: string;
  sender: string;
  raw_timestamp: string | null;
  text: string;
  created_at: string;
  classification: Classification;
  correction: Correction | null;
  draft: Draft | null;
}

export interface IncidentGroup {
  key: string;
  category: CategoryType;
  urgency: UrgencyType;
  messages: UnifiedMessage[];
}

export interface BatchDetailResponse {
  batch: Batch;
  incidentGroups: IncidentGroup[];
}
