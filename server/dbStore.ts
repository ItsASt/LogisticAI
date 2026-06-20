import fs from 'fs';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  Batch,
  Message,
  Classification,
  Correction,
  Draft,
  IncidentGroup,
  UnifiedMessage,
  UrgencyType,
  CategoryType
} from '../src/types.js';

// Environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

// JSON fallback setup
const DATA_DIR = path.join(process.cwd(), 'data');
const JSON_DB_PATH = path.join(DATA_DIR, 'db.json');

interface SchemaJson {
  batches: Batch[];
  messages: Message[];
  classifications: Classification[];
  corrections: Correction[];
  drafts: Draft[];
}

// In-memory fallback if the file system is read-only (common in Serverless environments like Vercel)
let inMemoryDbCache: SchemaJson = {
  batches: [],
  messages: [],
  classifications: [],
  corrections: [],
  drafts: [],
};
let isFsWriteDisabled = false;

function initializeJsonDb(): SchemaJson {
  if (isFsWriteDisabled) {
    return inMemoryDbCache;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      } catch (mkdirErr: any) {
        console.warn('⚠️ Serverless or Read-Only detected. Switching database fallback to temporary in-memory caching:', mkdirErr.message);
        isFsWriteDisabled = true;
        return inMemoryDbCache;
      }
    }
    if (!fs.existsSync(JSON_DB_PATH)) {
      const initialData: SchemaJson = {
        batches: [],
        messages: [],
        classifications: [],
        corrections: [],
        drafts: [],
      };
      try {
        fs.writeFileSync(JSON_DB_PATH, JSON.stringify(initialData, null, 2), 'utf-8');
      } catch (writeErr: any) {
        console.warn('⚠️ Write permission denied for db.json. Switching database fallback to temporary in-memory caching:', writeErr.message);
        isFsWriteDisabled = true;
        inMemoryDbCache = initialData;
        return inMemoryDbCache;
      }
      return initialData;
    }
    const raw = fs.readFileSync(JSON_DB_PATH, 'utf-8');
    return JSON.parse(raw) as SchemaJson;
  } catch (e: any) {
    console.error('⚠️ Error initializing JSON database from storage, using in-memory container cache:', e.message);
    isFsWriteDisabled = true;
    return inMemoryDbCache;
  }
}

function saveJsonDb(data: SchemaJson) {
  if (isFsWriteDisabled) {
    inMemoryDbCache = data;
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e: any) {
    console.warn('⚠️ Failed to save JSON database to storage, holding in active memory cache:', e.message);
    isFsWriteDisabled = true;
    inMemoryDbCache = data;
  }
}

// Generate basic UUID on server side if fallback is used
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Define the DB Store Class
export class DBStore {
  private supabase: SupabaseClient | null = null;
  private isUsingSupabase = false;

  constructor() {
    if (supabaseUrl && supabaseAnonKey) {
      try {
        this.supabase = createClient(supabaseUrl, supabaseAnonKey);
        this.isUsingSupabase = true;
        console.log('✅ Supabase Client initialized successfully.');
      } catch (e) {
        console.error('⚠️ Failed to initialize Supabase client:', e);
        this.isUsingSupabase = false;
      }
    } else {
      console.log('ℹ️ Supabase environment variables not found. Falling back to local JSON persistence.');
    }
    // Initialize Local Storage anyway in case of runtime errors or fallback
    initializeJsonDb();
  }

  isSupabase() {
    return this.isUsingSupabase;
  }

  // Save parsed batch to DB
  async createBatch(
    rawText: string,
    parsedMessages: {
      sender: string;
      raw_timestamp: string | null;
      text: string;
      classification: {
        urgency: UrgencyType;
        category: CategoryType;
        incident_group: string;
        reasoning: string;
        model_version: string;
      };
      draft: string | null;
    }[]
  ): Promise<string> {
    const batchId = generateUUID();
    const createdAt = new Date().toISOString();

    if (this.isUsingSupabase && this.supabase) {
      try {
        // 1. Insert Batch
        const { error: batchErr } = await this.supabase
          .from('batches')
          .insert({ id: batchId, raw_text: rawText, created_at: createdAt });

        if (batchErr) throw batchErr;

        // 2. Insert Messages, Classifications, and Drafts
        for (const msg of parsedMessages) {
          const messageId = generateUUID();
          const { error: msgErr } = await this.supabase
            .from('messages')
            .insert({
              id: messageId,
              batch_id: batchId,
              sender: msg.sender,
              raw_timestamp: msg.raw_timestamp,
              text: msg.text,
              created_at: createdAt
            });

          if (msgErr) throw msgErr;

          // Classification
          const { error: classErr } = await this.supabase
            .from('classifications')
            .insert({
              id: generateUUID(),
              message_id: messageId,
              urgency: msg.classification.urgency,
              category: msg.classification.category,
              incident_group: msg.classification.incident_group,
              reasoning: msg.classification.reasoning,
              model_version: msg.classification.model_version,
              created_at: createdAt
            });

          if (classErr) throw classErr;

          // Draft (if present)
          if (msg.draft) {
            const { error: draftErr } = await this.supabase
              .from('drafts')
              .insert({
                id: generateUUID(),
                message_id: messageId,
                draft_text: msg.draft,
                created_at: createdAt
              });
            if (draftErr) throw draftErr;
          }
        }

        return batchId;
      } catch (e) {
        console.error('❌ Supabase insert failed, falling back to local JSON DB:', e);
        // Fallback to local json db storage
        return this.createBatchJson(batchId, createdAt, rawText, parsedMessages);
      }
    } else {
      return this.createBatchJson(batchId, createdAt, rawText, parsedMessages);
    }
  }

  private createBatchJson(
    batchId: string,
    createdAt: string,
    rawText: string,
    parsedMessages: any[]
  ): string {
    const db = initializeJsonDb();
    
    // Insert Batch
    const newBatch: Batch = {
      id: batchId,
      created_at: createdAt,
      raw_text: rawText
    };
    db.batches.push(newBatch);

    // Insert each message and related tables
    for (const msg of parsedMessages) {
      const messageId = generateUUID();
      const newMsg: Message = {
        id: messageId,
        batch_id: batchId,
        sender: msg.sender,
        raw_timestamp: msg.raw_timestamp,
        text: msg.text,
        created_at: createdAt
      };
      db.messages.push(newMsg);

      const newClass: Classification = {
        id: generateUUID(),
        message_id: messageId,
        urgency: msg.classification.urgency,
        category: msg.classification.category,
        incident_group: msg.classification.incident_group,
        reasoning: msg.classification.reasoning,
        model_version: msg.classification.model_version,
        created_at: createdAt
      };
      db.classifications.push(newClass);

      if (msg.draft) {
        const newDraft: Draft = {
          id: generateUUID(),
          message_id: messageId,
          draft_text: msg.draft,
          edited_text: null,
          copied: false,
          created_at: createdAt
        };
        db.drafts.push(newDraft);
      }
    }

    saveJsonDb(db);
    return batchId;
  }

  // Get list of all batches
  async getBatches(): Promise<Batch[]> {
    if (this.isUsingSupabase && this.supabase) {
      try {
        const { data, error } = await this.supabase
          .from('batches')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;
        return data || [];
      } catch (e) {
        console.error('❌ Supabase select batches error, using JSON store:', e);
        return this.getBatchesJson();
      }
    } else {
      return this.getBatchesJson();
    }
  }

  private getBatchesJson(): Batch[] {
    const db = initializeJsonDb();
    return [...db.batches].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  // Get details of a batch grouped as IncidentGroup
  async getBatchDetail(batchId: string): Promise<{ batch: Batch, incidentGroups: IncidentGroup[] } | null> {
    if (this.isUsingSupabase && this.supabase) {
      try {
        // Fetch batch info
        const { data: batchData, error: batchErr } = await this.supabase
          .from('batches')
          .select('*')
          .eq('id', batchId)
          .single();

        if (batchErr || !batchData) throw batchErr || new Error('Batch not found');

        // Fetch messages for this batch
        const { data: msgs, error: msgsErr } = await this.supabase
          .from('messages')
          .select('*')
          .eq('batch_id', batchId);

        if (msgsErr) throw msgsErr;
        const msgIds = (msgs || []).map(m => m.id);

        if (msgIds.length === 0) {
          return { batch: batchData, incidentGroups: [] };
        }

        // Fetch classifications, corrections, drafts for these message IDs
        const { data: classes, error: classErr } = await this.supabase
          .from('classifications')
          .select('*')
          .in('message_id', msgIds);
        if (classErr) throw classErr;

        const { data: corrects, error: correctErr } = await this.supabase
          .from('corrections')
          .select('*')
          .in('message_id', msgIds);
        if (correctErr) throw correctErr;

        const { data: draftsData, error: draftErr } = await this.supabase
          .from('drafts')
          .select('*')
          .in('message_id', msgIds);
        if (draftErr) throw draftErr;

        return this.groupBatchComponents(batchData, msgs || [], classes || [], corrects || [], draftsData || []);
      } catch (e) {
        console.error(`❌ Supabase getBatchDetail failed for ${batchId}, using JSON:`, e);
        return this.getBatchDetailJson(batchId);
      }
    } else {
      return this.getBatchDetailJson(batchId);
    }
  }

  private getBatchDetailJson(batchId: string): { batch: Batch, incidentGroups: IncidentGroup[] } | null {
    const db = initializeJsonDb();
    const batch = db.batches.find(b => b.id === batchId);
    if (!batch) return null;

    const msgs = db.messages.filter(m => m.batch_id === batchId);
    const msgIds = msgs.map(m => m.id);

    const classes = db.classifications.filter(c => msgIds.includes(c.message_id));
    const corrects = db.corrections.filter(c => msgIds.includes(c.message_id));
    const draftsData = db.drafts.filter(d => msgIds.includes(d.message_id));

    return this.groupBatchComponents(batch, msgs, classes, corrects, draftsData);
  }

  // Construct IncidentGroups from message elements
  private groupBatchComponents(
    batch: Batch,
    msgs: Message[],
    classifications: Classification[],
    corrections: Correction[],
    drafts: Draft[]
  ): { batch: Batch, incidentGroups: IncidentGroup[] } {
    const unifiedMap = new Map<string, UnifiedMessage>();

    for (const msg of msgs) {
      const classification = classifications.find(c => c.message_id === msg.id);
      if (!classification) continue; // Skip unclassified messages for safety

      const correction = corrections.find(c => c.message_id === msg.id) || null;
      const draft = drafts.find(d => d.message_id === msg.id) || null;

      unifiedMap.set(msg.id, {
        ...msg,
        classification,
        correction,
        draft
      });
    }

    // Group by incident_group key
    const groupsMap = new Map<string, UnifiedMessage[]>();
    for (const unified of unifiedMap.values()) {
      const groupKey = unified.classification.incident_group;
      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, []);
      }
      groupsMap.get(groupKey)!.push(unified);
    }

    // Convert to IncidentGroup blocks
    const incidentGroups: IncidentGroup[] = [];
    for (const [key, msgList] of groupsMap.entries()) {
      // Determine overall group urgency based on corrections and original classifications
      const getUrgencyWeight = (u: UrgencyType) => {
        if (u === 'urgent') return 3;
        if (u === 'review') return 2;
        return 1;
      };

      let maxWeight = 0;
      let groupUrgency: UrgencyType = 'routine';
      let groupCategory: CategoryType = 'general';

      for (const m of msgList) {
        // If there's a correction, use that. Otherwise, original classification.
        const effectiveUrgency = m.correction?.corrected_urgency || m.classification.urgency;
        const effectiveCategory = m.correction?.corrected_category || m.classification.category;

        const weight = getUrgencyWeight(effectiveUrgency);
        if (weight > maxWeight) {
          maxWeight = weight;
          groupUrgency = effectiveUrgency;
        }
        
        // category of the group can be the most severe or the first non-general one
        if (effectiveCategory !== 'general' || groupCategory === 'general') {
          groupCategory = effectiveCategory;
        }
      }

      // Sort messages within the group by date
      msgList.sort((a, b) => new Date(a.raw_timestamp || a.created_at).getTime() - new Date(b.raw_timestamp || b.created_at).getTime());

      incidentGroups.push({
        key,
        category: groupCategory,
        urgency: groupUrgency,
        messages: msgList
      });
    }

    // Sort incident groups: "urgent" first, then "review", then "routine"
    const getGroupUrgencyWeight = (u: UrgencyType) => {
      if (u === 'urgent') return 3;
      if (u === 'review') return 2;
      return 1;
    };

    incidentGroups.sort((a, b) => {
      return getGroupUrgencyWeight(b.urgency) - getGroupUrgencyWeight(a.urgency);
    });

    return { batch, incidentGroups };
  }

  // Create or update a feedback correction
  async saveCorrection(
    messageId: string,
    correctedUrgency: UrgencyType | null,
    correctedCategory: CategoryType | null,
    correctedBy = 'riya'
  ): Promise<Correction> {
    const correctionId = generateUUID();
    const createdAt = new Date().toISOString();

    if (this.isUsingSupabase && this.supabase) {
      try {
        // Upsert correction in Supabase
        // First see if it already exists
        const { data: existing } = await this.supabase
          .from('corrections')
          .select('*')
          .eq('message_id', messageId)
          .maybeSingle();

        let result;
        if (existing) {
          const { data, error } = await this.supabase
            .from('corrections')
            .update({
              corrected_urgency: correctedUrgency,
              corrected_category: correctedCategory,
              corrected_by: correctedBy,
              created_at: createdAt
            })
            .eq('id', existing.id)
            .select()
            .single();

          if (error) throw error;
          result = data;
        } else {
          const { data, error } = await this.supabase
            .from('corrections')
            .insert({
              id: correctionId,
              message_id: messageId,
              corrected_urgency: correctedUrgency,
              corrected_category: correctedCategory,
              corrected_by: correctedBy,
              created_at: createdAt
            })
            .select()
            .single();

          if (error) throw error;
          result = data;
        }

        return result;
      } catch (e) {
        console.error('❌ Supabase saveCorrection failed, fallback to local JSON DB:', e);
        return this.saveCorrectionJson(messageId, correctedUrgency, correctedCategory, correctedBy, createdAt);
      }
    } else {
      return this.saveCorrectionJson(messageId, correctedUrgency, correctedCategory, correctedBy, createdAt);
    }
  }

  private saveCorrectionJson(
    messageId: string,
    correctedUrgency: UrgencyType | null,
    correctedCategory: CategoryType | null,
    correctedBy: string,
    createdAt: string
  ): Correction {
    const db = initializeJsonDb();
    
    // Check if correction already exists
    const existingIndex = db.corrections.findIndex(c => c.message_id === messageId);
    
    let correction: Correction;
    if (existingIndex !== -1) {
      correction = {
        ...db.corrections[existingIndex],
        corrected_urgency: correctedUrgency,
        corrected_category: correctedCategory,
        corrected_by: correctedBy,
        created_at: createdAt
      };
      db.corrections[existingIndex] = correction;
    } else {
      correction = {
        id: generateUUID(),
        message_id: messageId,
        corrected_urgency: correctedUrgency,
        corrected_category: correctedCategory,
        corrected_by: correctedBy,
        created_at: createdAt
      };
      db.corrections.push(correction);
    }

    saveJsonDb(db);
    return correction;
  }

  // Update a draft response
  async updateDraft(id: string, editedText: string): Promise<Draft> {
    const createdAt = new Date().toISOString();

    if (this.isUsingSupabase && this.supabase) {
      try {
        const { data, error } = await this.supabase
          .from('drafts')
          .update({ edited_text: editedText, created_at: createdAt })
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;
        return data;
      } catch (e) {
        console.error('❌ Supabase updateDraft failed, fallback to local JSON DB:', e);
        return this.updateDraftJson(id, editedText);
      }
    } else {
      return this.updateDraftJson(id, editedText);
    }
  }

  private updateDraftJson(id: string, editedText: string): Draft {
    const db = initializeJsonDb();
    const draftIndex = db.drafts.findIndex(d => d.id === id);
    if (draftIndex === -1) {
      throw new Error(`Draft ${id} not found.`);
    }

    const updated = {
      ...db.drafts[draftIndex],
      edited_text: editedText,
    };
    db.drafts[draftIndex] = updated;
    saveJsonDb(db);
    return updated;
  }

  // Mark draft as copied
  async markDraftCopied(id: string): Promise<Draft> {
    if (this.isUsingSupabase && this.supabase) {
      try {
        const { data, error } = await this.supabase
          .from('drafts')
          .update({ copied: true })
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;
        return data;
      } catch (e) {
        console.error('❌ Supabase markDraftCopied failed, fallback to local JSON DB:', e);
        return this.markDraftCopiedJson(id);
      }
    } else {
      return this.markDraftCopiedJson(id);
    }
  }

  private markDraftCopiedJson(id: string): Draft {
    const db = initializeJsonDb();
    const draftIndex = db.drafts.findIndex(d => d.id === id);
    if (draftIndex === -1) {
      throw new Error(`Draft ${id} not found.`);
    }

    const updated = {
      ...db.drafts[draftIndex],
      copied: true,
    };
    db.drafts[draftIndex] = updated;
    saveJsonDb(db);
    return updated;
  }
}

// Single instance for server use
export const dbStore = new DBStore();
