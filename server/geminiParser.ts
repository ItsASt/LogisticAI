import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { UrgencyType, CategoryType } from '../src/types.js';

// Lazy-initialized Google Gen AI SDK client to prevent startup failures when key is missing or not yet configured
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is missing or empty in environment variables. Please configure it in your Vercel/environment settings.');
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

interface ParsedMessageOutput {
  sender: string;
  raw_timestamp: string | null;
  text: string;
  urgency: UrgencyType;
  category: CategoryType;
  incident_group: string;
  reasoning: string;
  draft_reply: string | null;
}

// Prompt definition
const SYSTEM_INSTRUCTION = `You are a world-class logistics coordinator assistant in India.
Your task is to parse a raw block of conversation text (e.g., copy-pasted WhatsApp exports or email threads) into structured log messages, categorize them, identify urgent incidents, cluster matching stories, and draft responses.

Follow these strict guidelines:
1. **PARSING MESSAGES**:
   - Split the raw text block into individual, logical messages.
   - Identify the sender (e.g. "Ramesh Driver", "Dinesh Ops", "Karan Vendor"). If unsure or missing, use "Unknown" or the phone number.
   - Identify any timestamp if present (e.g., "18:45" or "10:30 AM", "6/20/26, 12:44 pm") as 'raw_timestamp'. If not present or completely unmentioned, return null.
   - Extract the clean, complete text of the message. Some messages are multi-line - handle them as a single block for that sender.
   - The original text can feature English, pure Hindi (with Devanagari script), or Hinglish (Hindi written in the Latin alphabet). Keep the parsed 'text' exactly in its original wording.

2. **LASER URGENCY CLASSIFICATION**:
   - Choose exactly one urgency: "urgent" | "review" | "routine".
   - **CRITICAL CLASSIFICATION BIAS**:
     - Bias toward over-flagging! If you are uncertain between "routine" and "review", ALWAYS default to "review".
     - NEVER downgrade messages mentioning "breakdown", "accident", "stuck", "spoil", "damage", "leakage", "police", "delay", "highway", "cold", "temp", "chiller", "hot", or escalating/impatient/repeated messages.
     - "urgent" is for direct escalations that demand immediate ops focus: truck breakdowns, vehicle accidents, refrigerator/cold-chain malfunctions (milk/meat spoiling), temperature spikes, delivery failures of cold items, severe delays.
     - "review" is for general issues that need operational checks: standard delays, paperwork/invoice differences, route blockages, driver questioning, missing vendor logs.
     - "routine" is only for normal status updates: "loaded successfully", "delivery complete", "bill submitted", "driver reached hotel", standard greetings.

3. **CATEGORY MATCHING**:
   - Categorize each message as exactly one of: ["vehicle_issue", "cold_chain", "delivery", "finance_ops", "general"]
     - "vehicle_issue": Fuel shortage, tire puncture, mechanical breakdowns, GPS not working, police check delays.
     - "cold_chain": Temperature issues, freezer shut-off, melting, cooling leak, spoilage warning.
     - "delivery": Drop-off complete, address mismatch, customer refused delivery, loading delays.
     - "finance_ops": Bills, toll charges, diesel payments, client invoices, refund requests.
     - "general": Greetings, routine checks that don't fit above, miscellaneous administrative chat.

4. **INCIDENT CLUSTERING**:
   - Group related messages about the same physical event/incident under a descriptive, singular alphanumeric string key as 'incident_group'.
   - Examples:
     - If Dinesh driver says "Truck broke down on MH highway" and a vendor Dinesh responds "I am sending a mechanic to highway repair", both pertain to the SAME incident group: "truck_breakdown_mh".
     - If Rajesh says "freezer temp is 12 degrees, meat is dripping" and Ops replies "Chiller reset instructions sent", both refer to "cold_chain_temp_alert".
     - If Amit says "Delivery complete at hub A" and Sunil says "Bill uploaded", these are unrelated routine tasks. Give unrelated routine updates simple, self-explanatory different keys based on their message, e.g. "delivery_hub_a", "bill_sunil_upload".

5. **SMART DRAFT REPLY**:
   - For all messages classified as urgent or review (all non-routine messages), generate a brief, friendly, natural WhatsApp-style reply.
   - For "routine" messages, set draft_reply to null.
   - **LANGUAGE AND TONE MATCH**:
     - Match the original conversation style. If the original message was in Hinglish (e.g., "bhai, gaadi stuck hai, help chahiye"), draft the response in Hinglish (e.g., "Aapka message mila first_name. Mechanics ki team coordinate kar raha hoon, live location share karo.").
     - Address the sender by their first name (extracted from sender name, e.g., "Amit Kumar" -> "Amit", "Driver Ramesh" -> "Ramesh").
     - Keep it extremely short (15-40 words), helpful, business-ops-focused, and ready to be copy-pasted and sent.

6. **REASONING**:
   - Write a single, brief sentence (max 15 words) explaining why you assigned this urgency or category (e.g., "Mentions vehicle breakdown on national highway, risking delivery delay.").`;

// Response schema layout in Type schema
const responseSchema = {
  type: Type.OBJECT,
  required: ['messages'],
  properties: {
    messages: {
      type: Type.ARRAY,
      description: 'The list of parsed, classified, and drafted messages.',
      items: {
        type: Type.OBJECT,
        required: [
          'sender',
          'raw_timestamp',
          'text',
          'urgency',
          'category',
          'incident_group',
          'reasoning',
          'draft_reply'
        ],
        properties: {
          sender: {
            type: Type.STRING,
            description: 'Sender name or sender phone identifier'
          },
          raw_timestamp: {
            type: Type.STRING,
            description: 'Timestamp extracted from line or null if absent'
          },
          text: {
            type: Type.STRING,
            description: 'Extracted message text matching original language'
          },
          urgency: {
            type: Type.STRING,
            description: 'Urgency rating',
            enum: ['urgent', 'review', 'routine']
          },
          category: {
            type: Type.STRING,
            description: 'Logistics operational category',
            enum: ['vehicle_issue', 'cold_chain', 'delivery', 'finance_ops', 'general']
          },
          incident_group: {
            type: Type.STRING,
            description: 'Snake_case key to cluster related messages about the same physical operational issue.'
          },
          reasoning: {
            type: Type.STRING,
            description: 'Brief operations reasoning for urgency'
          },
          draft_reply: {
            type: Type.STRING,
            description: 'Short operations WhatsApp draft response by first name, or null for routine updates'
          }
        }
      }
    }
  }
};

/**
 * Invoke Gemini with structured JSON formatting, supporting retry on parsing failure.
 */
export async function parseLogisticsText(rawBlob: string): Promise<ParsedMessageOutput[]> {
  const modelName = 'gemini-3.5-flash';
  
  const executeCall = async () => {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: modelName,
      contents: `Parse, classify, cluster, and draft replies for this raw input: \n\n${rawBlob}`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: responseSchema,
        temperature: 0.2, // low temperature for highly structured consistency
      }
    });

    const parsedJson = JSON.parse(response.text.trim());
    if (!parsedJson || !Array.isArray(parsedJson.messages)) {
      throw new Error('Invalid JSON structure returned by Gemini');
    }
    return parsedJson.messages as ParsedMessageOutput[];
  };

  try {
    // Attempt 1
    return await executeCall();
  } catch (err) {
    console.warn('⚠️ Gemini parsing failed on first attempt, retrying once:', err);
    try {
      // Attempt 2
      return await executeCall();
    } catch (retryErr) {
      console.error('❌ Gemini parsing failed entirely on retry. Falling back to local heuristic breakdown:', retryErr);
      
      // Heuristic fallback wrapper so we never drop messages
      return generateFallbackParsing(rawBlob);
    }
  }
}

/**
 * Generates emergency fallback messages when Gemini API or JSON output fails twice.
 * This guarantees the user's workflow never breaks.
 */
function generateFallbackParsing(rawBlob: string): ParsedMessageOutput[] {
  const lines = rawBlob
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 5);

  const fallbackOutputs: ParsedMessageOutput[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Try a simple regex check for WhatsApp format: [Time] Sender: Text
    const waRegex = /^(?:\[?([^\]]+)\]?\s+)?([^:]+):\s*(.+)$/;
    const match = line.match(waRegex);

    let sender = 'Operations Contact';
    let text = line;
    let rawTimestamp: string | null = null;

    if (match) {
      rawTimestamp = match[1] || null;
      sender = match[2];
      text = match[3];
    }

    // Heuristics for classifications when AI failed
    let urgency: UrgencyType = 'review';
    let category: CategoryType = 'general';
    let reasoning = 'Fallback: AI parsing failed. Automatically flagged for review.';

    const lowerText = text.toLowerCase();
    if (lowerText.includes('breakdown') || lowerText.includes('accident') || lowerText.includes('kharab') || lowerText.includes('accident') || lowerText.includes('damage')) {
      urgency = 'urgent';
      category = 'vehicle_issue';
      reasoning = 'Fallback: Urgent keyword "breakdown/damage" detected in text.';
    } else if (lowerText.includes('freezer') || lowerText.includes('temperature') || lowerText.includes('spoil') || lowerText.includes('cooling') || lowerText.includes('temp') || lowerText.includes('heat')) {
      urgency = 'urgent';
      category = 'cold_chain';
      reasoning = 'Fallback: Cold-chain keyword detected in text.';
    } else if (lowerText.includes('complete') || lowerText.includes('delivered') || lowerText.includes('reached')) {
      urgency = 'routine';
      category = 'delivery';
      reasoning = 'Fallback: Routine keyword "complete/delivered" detected.';
    }

    const firstWord = sender.split(' ')[0] || 'Partner';
    const draft_reply = urgency !== 'routine' 
      ? `Haan ${firstWord}, message mila. Team se check karke confirm karta hoon urgent basis pe.`
      : null;

    fallbackOutputs.push({
      sender,
      raw_timestamp: rawTimestamp,
      text,
      urgency,
      category,
      incident_group: `fallback_group_${Math.floor(i / 3)}`, // Cluster lines in groups of three
      reasoning,
      draft_reply
    });
  }

  // If no lines were processed, output a single placeholder
  if (fallbackOutputs.length === 0) {
    fallbackOutputs.push({
      sender: 'Ops Hub',
      raw_timestamp: null,
      text: rawBlob || 'No content parsed',
      urgency: 'review',
      category: 'general',
      incident_group: 'unparsed_blob',
      reasoning: 'Fallback: Failed to tokenize input text, imported as single message block.',
      draft_reply: 'Got your message. Let me review and get back to you shortly.'
    });
  }

  return fallbackOutputs;
}
