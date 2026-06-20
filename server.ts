import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { dbStore } from './server/dbStore.js';
import { parseLogisticsText } from './server/geminiParser.js';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON and text bodies
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // API 1: Healthcheck
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', supabaseConnected: dbStore.isSupabase() });
  });

  // API 2: Triage raw block
  app.post('/api/triage', async (req, res) => {
    const { rawText } = req.body;
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
      res.status(400).json({ error: 'Textarea input is required and cannot be empty.' });
      return;
    }

    try {
      console.log('🚀 Initiating raw text parsing on text length:', rawText.length);
      const parsed = await parseLogisticsText(rawText);
      
      // Map parsed response to DB insert format
      const dbParsedMessages = parsed.map((item) => ({
        sender: item.sender || 'Unknown',
        raw_timestamp: item.raw_timestamp || null,
        text: item.text || '',
        classification: {
          urgency: item.urgency,
          category: item.category,
          incident_group: item.incident_group,
          reasoning: item.reasoning,
          model_version: 'gemini-3.5-flash'
        },
        draft: item.draft_reply || null
      }));

      // Insert full set into database manager
      const batchId = await dbStore.createBatch(rawText, dbParsedMessages);
      console.log('✅ Batch generated and persisted successfully with ID:', batchId);
      
      res.json({ batchId });
    } catch (error: any) {
      console.error('❌ Triage API Route failure:', error);
      res.status(500).json({ error: 'Failed to process and categorize content: ' + error.message });
    }
  });

  // API 3: Get all historical batches
  app.get('/api/batches', async (req, res) => {
    try {
      const batches = await dbStore.getBatches();
      res.json(batches);
    } catch (error: any) {
      console.error('❌ GET batches failure:', error);
      res.status(500).json({ error: 'Failed to query historical batches.' });
    }
  });

  // API 4: Get batch details
  app.get('/api/batches/:id', async (req, res) => {
    const batchId = req.params.id;
    try {
      const result = await dbStore.getBatchDetail(batchId);
      if (!result) {
        res.status(404).json({ error: `Batch with ID ${batchId} not found.` });
        return;
      }
      res.json(result);
    } catch (error: any) {
      console.error(`❌ GET batch details failure for ID ${batchId}:`, error);
      res.status(500).json({ error: 'Failed to find records for the specified batch.' });
    }
  });

  // API 5: Save operational correction
  app.post('/api/corrections', async (req, res) => {
    const { messageId, correctedUrgency, correctedCategory } = req.body;
    if (!messageId) {
      res.status(400).json({ error: 'Invalid payload: messageId is required.' });
      return;
    }

    try {
      const result = await dbStore.saveCorrection(messageId, correctedUrgency, correctedCategory);
      res.json({ success: true, correction: result });
    } catch (error: any) {
      console.error('❌ POST corrections failure:', error);
      res.status(500).json({ error: 'Failed to persist operator correction feedback.' });
    }
  });

  // API 6: Save edited draft
  app.post('/api/drafts/edit', async (req, res) => {
    const { draftId, editedText } = req.body;
    if (!draftId || typeof editedText !== 'string') {
      res.status(400).json({ error: 'Invalid payload: draftId and editedText are required.' });
      return;
    }

    try {
      const draft = await dbStore.updateDraft(draftId, editedText);
      res.json({ success: true, draft });
    } catch (error: any) {
      console.error('❌ POST draft edit failure:', error);
      res.status(500).json({ error: 'Failed to update draft text.' });
    }
  });

  // API 7: Mark draft copied
  app.post('/api/drafts/copy', async (req, res) => {
    const { draftId } = req.body;
    if (!draftId) {
      res.status(400).json({ error: 'Invalid payload: draftId is required.' });
      return;
    }

    try {
      const draft = await dbStore.markDraftCopied(draftId);
      res.json({ success: true, draft });
    } catch (error: any) {
      console.error('❌ POST draft copy status failure:', error);
      res.status(500).json({ error: 'Failed to update draft copy status.' });
    }
  });

  // Integrate Vite for dev mode or serve built static client in prod
  if (process.env.NODE_ENV !== 'production') {
    console.log('🔧 Starting server in DEVELOPMENT mode with Vite Middleware...');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log('📦 Starting server in PRODUCTION mode from static assets...');
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`📡 Message Triage Fullstack Server is fully listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('❌ Critical failure in server launching process:', err);
});
