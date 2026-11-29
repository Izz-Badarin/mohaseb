import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeSvg(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  const match = trimmed.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) return null;

  let svg = match[0];
  // Strip dangerous elements and inline event handlers
  svg = svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '');

  if (!svg.includes('viewBox=')) {
    svg = svg.replace('<svg', '<svg viewBox="0 0 320 240"');
  }
  if (!svg.includes('xmlns=')) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return svg;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'rawafid-erp', aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/generate-product-image', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'مفتاح Gemini AI غير مضبوط في متغيرات البيئة (GEMINI_API_KEY).',
        });
        return;
      }

      const rawName =
        typeof req.body?.name === 'string'
          ? req.body.name
          : typeof req.body?.productName === 'string'
            ? req.body.productName
            : '';
      const name = rawName.trim();
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'solar equipment';
      const brand = typeof req.body?.brand === 'string' ? req.body.brand.trim() : '';
      const model = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
      const specs = typeof req.body?.specs === 'string' ? req.body.specs.trim() : '';

      if (!name) {
        res.status(400).json({ error: 'يرجى كتابة اسم الصنف أولاً لتوليد صورة مناسبة.' });
        return;
      }

      const ai = getGeminiClient();

      const prompt = [
        'You are an industrial product illustrator for a solar, wind, and electrical contracting warehouse ERP.',
        'Generate a crisp, clean, realistic vector SVG technical product illustration (NO <script>, NO event handlers, NO external images) for this product:',
        `- Product Name: ${name}`,
        `- Category: ${category}`,
        brand ? `- Brand: ${brand}` : '',
        model ? `- Model: ${model}` : '',
        specs ? `- Specs: ${specs}` : '',
        '',
        'Requirements:',
        '1. svg must have viewBox="0 0 320 240" and xmlns="http://www.w3.org/2000/svg".',
        '2. Use clean dark studio background (#0f172a to #1e293b linearGradient), crisp metallic/copper/blue/amber gradients, realistic product details (e.g., photovoltaic cells & busbars for panels, LCD screen & terminal ports for inverters, LiFePO4 rack terminals & LED status bar for batteries, turbine blades & hub for wind, DIN rail & toggle switches for breakers, copper strands & coil for cables, aluminum rails & clamps for mounting).',
        '3. Include a clean small badge at the bottom with concise English/model label (avoid broken RTL characters inside SVG).',
        '4. Also return a short Arabic technical specs line (1 concise line) suitable for warehouse catalog.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              svg: {
                type: Type.STRING,
                description: 'Complete valid <svg viewBox="0 0 320 240" xmlns="http://www.w3.org/2000/svg">...</svg> markup.',
              },
              suggestedSpecs: {
                type: Type.STRING,
                description: 'Concise 1-line Arabic technical specification summary for the product.',
              },
            },
            required: ['svg', 'suggestedSpecs'],
          },
        },
      });

      const rawText = response.text || '';
      let parsed: { svg?: string; suggestedSpecs?: string } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const fallbackSvg = sanitizeSvg(rawText);
        if (fallbackSvg) {
          parsed = { svg: fallbackSvg, suggestedSpecs: '' };
        }
      }

      const cleanSvg = parsed.svg ? sanitizeSvg(parsed.svg) : null;
      if (!cleanSvg) {
        res.status(502).json({
          error: 'لم يتمكن الذكاء الاصطناعي من إرجاع رسم SVG صالح لهذا الصنف. حاول مجدداً بتفاصيل أوضح.',
        });
        return;
      }

      const base64 = Buffer.from(cleanSvg, 'utf-8').toString('base64');
      res.json({
        imageUrl: `data:image/svg+xml;base64,${base64}`,
        suggestedSpecs: typeof parsed.suggestedSpecs === 'string' ? parsed.suggestedSpecs.trim() : '',
        model: 'gemini-4-hydrogen',
      });
    } catch (err: any) {
      console.error('AI product image generation failed:', err);
      res.status(500).json({
        error: err?.message || 'حدث خطأ أثناء الاتصال بخدمة الذكاء الاصطناعي.',
      });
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
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rawafid ERP Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Rawafid ERP server:', err);
  process.exit(1);
});
