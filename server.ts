import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client with required telemetry header
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public integration readiness summary (never leaks secrets)
  app.get('/api/integrations/status', (_req: Request, res: Response) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      googleMapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
      whatsappConfigured: false,
      paymentsConfigured: false,
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', app: 'Mibombo Connect' });
  });

  // Server-side AI generator for daily Groepsstatistieken (3 stellingen + 1 opdracht)
  app.post('/api/ai/daily-prompts', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'AI-generatie is niet beschikbaar omdat GEMINI_API_KEY niet is geconfigureerd in Secrets.',
        });
        return;
      }

      const existingTexts: string[] = Array.isArray(req.body?.existingTexts)
        ? req.body.existingTexts.filter((t: unknown) => typeof t === 'string').slice(0, 40)
        : [];
      const theme: string =
        typeof req.body?.theme === 'string' ? req.body.theme.trim().slice(0, 120) : '';

      const avoidBlock =
        existingTexts.length > 0
          ? `\nVermijd herhaling van deze bestaande items:\n- ${existingTexts.join('\n- ')}`
          : '';
      const themeBlock = theme ? `\nOptioneel thema: ${theme}` : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Je bedenkt grappige, vriendelijke en veilige dagelijkse vragen en opdrachten in natuurlijk Nederlands voor een hechte vriendengroep van negen vrienden in Mibombo Connect. Strikt verboden: gevaarlijke opdrachten, alcohol, roken/vapen, drugs, vernedering, seksueel getinte inhoud of het vragen om gevoelige persoonsgegevens (wachtwoorden, adressen, bankgegevens). Geef exact 3 stellingen (die beginnen met "Wie...") en 1 laagdrempelige, leuke foto- of deelopdracht.',
        input: `Bedenk voor vandaag 3 originele "Wie..." stellingen en 1 veilige, grappige dagopdracht.${themeBlock}${avoidBlock}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              statements: {
                type: 'array',
                items: { type: 'string' },
                description: 'Exact 3 grappige en veilige "Wie..." stellingen in het Nederlands.',
              },
              challenge: {
                type: 'string',
                description: 'Eén leuke, veilige en haalbare dagopdracht in het Nederlands.',
              },
            },
            required: ['statements', 'challenge'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Geen bruikbaar antwoord ontvangen van de AI.' });
        return;
      }

      const parsed = JSON.parse(raw) as { statements?: unknown; challenge?: unknown };
      const statements = Array.isArray(parsed.statements)
        ? parsed.statements
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 4)
            .slice(0, 3)
            .map((s) => s.trim().slice(0, 220))
        : [];
      const challenge =
        typeof parsed.challenge === 'string' ? parsed.challenge.trim().slice(0, 260) : '';

      if (statements.length === 0 || !challenge) {
        res.status(502).json({ error: 'De AI gaf een onvolledig resultaat terug.' });
        return;
      }

      res.json({ statements, challenge });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Onbekende fout bij AI-generatie.';
      console.error('AI daily-prompts error:', message);
      res.status(500).json({ error: `Kon geen nieuwe stellingen genereren: ${message}` });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output niet gevonden.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mibombo Connect server draait op poort ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server opstartfout:', err);
  process.exit(1);
});
