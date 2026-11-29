import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight per-IP daily quota safeguard for free image generation
const DAILY_IMAGE_LIMIT = 30;
const imageRateMap = new Map<string, { day: string; count: number; lastAt: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'local';
}

function checkImageRateLimit(ip: string): { allowed: boolean; remaining: number; reason?: string } {
  const today = new Date().toISOString().split('T')[0];
  const now = Date.now();
  const prev = imageRateMap.get(ip);

  if (!prev || prev.day !== today) {
    imageRateMap.set(ip, { day: today, count: 1, lastAt: now });
    return { allowed: true, remaining: DAILY_IMAGE_LIMIT - 1 };
  }

  if (now - prev.lastAt < 2500) {
    return {
      allowed: false,
      remaining: Math.max(0, DAILY_IMAGE_LIMIT - prev.count),
      reason: 'يرجى الانتظار بضع ثوانٍ بين كل طلب توليد صورة وآخر.',
    };
  }

  if (prev.count >= DAILY_IMAGE_LIMIT) {
    return {
      allowed: false,
      remaining: 0,
      reason: `تم الوصول للحد اليومي المجاني (${DAILY_IMAGE_LIMIT} صورة يومياً). سيتم تجديد الحصة غداً أو يمكنك رفع صورة من جهازك.`,
    };
  }

  prev.count += 1;
  prev.lastAt = now;
  return { allowed: true, remaining: DAILY_IMAGE_LIMIT - prev.count };
}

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

const CATEGORY_PHOTO_HINTS: Record<string, { subject: string; arSpecs: string }> = {
  panels: {
    subject: 'monocrystalline bifacial photovoltaic solar panel with silver aluminum frame and dark blue silicon cells',
    arSpecs: 'كفاءة عالية، خلايا سيليكون أحادية البلورة، زجاج مقسى مقاوم للعوامل الجوية',
  },
  inverters: {
    subject: 'modern industrial hybrid solar inverter box with LCD display screen, cooling fins, and DC/AC terminal ports',
    arSpecs: 'عاكس هجين متعدد الأوضاع مزود بشاشة LCD وحماية مدمجة من زيادة الحمل',
  },
  batteries: {
    subject: 'LiFePO4 lithium energy storage rack battery cabinet with LED indicators and heavy copper busbar terminals',
    arSpecs: 'بطارية فوسفات حديد الليثيوم LiFePO4 بعمر افتراضي طويل ونظام إدارة BMS',
  },
  wind: {
    subject: 'horizontal-axis three-blade renewable energy wind turbine generator sleek metallic industrial unit',
    arSpecs: 'توربين رياح منخفض الضجيج عالي الكفاءة للعمل مع المنظومات الهجينة',
  },
  breakers: {
    subject: 'industrial DIN-rail DC solar miniature circuit breaker and surge protection device SPD electrical switchgear',
    arSpecs: 'قاطع حماية DC/AC مصمم لأنظمة الطاقة الشمسية وفق معايير السلامة الكهربائية',
  },
  cables: {
    subject: 'coiled red and black tinned copper PV solar power cable 6mm UV-resistant insulated wire',
    arSpecs: 'كابل نحاس مطلي بالقصدير معزول بطبقة مزدوجة مقاومة للأشعة فوق البنفسجية UV',
  },
  mounting: {
    subject: 'anodized extruded aluminum solar panel mounting rail L-foot roof bracket and mid-clamp hardware',
    arSpecs: 'هيكل تثبيت ألومنيوم مؤكسد مقاوم للتآكل والرياح القوية مع براغي ستانلس ستيل',
  },
  accessories: {
    subject: 'waterproof IP68 MC4 solar connectors and photovoltaic electrical installation accessories kit',
    arSpecs: 'ملحقات توصيل وتثبيت احترافية مقاومة للماء والغبار بمعيار IP68',
  },
};

function sanitizePromptSegment(input: string): string {
  return input
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s.,+\-/()]/gu, '')
    .trim()
    .slice(0, 120);
}

async function fetchPollinationsImage(promptText: string): Promise<{ dataUrl: string; provider: string }> {
  const encoded = encodeURIComponent(promptText);
  const seed = Math.floor(1000 + Math.random() * 900000);
  const urls = [
    `https://image.pollinations.ai/prompt/${encoded}?width=512&height=384&model=flux&nologo=true&seed=${seed}`,
    `https://image.pollinations.ai/prompt/${encoded}?width=512&height=384&nologo=true&seed=${seed}`,
  ];

  let lastStatus = 0;
  let lastReason = '';

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const resp = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'image/*',
          'User-Agent': 'Rawafid-ERP/1.0',
        },
      });
      clearTimeout(timer);

      if (resp.status === 429) {
        lastStatus = 429;
        lastReason = 'خدمة توليد الصور المجانية مزدحمة مؤقتاً (حد الطلبات). يرجى المحاولة بعد قليل.';
        continue;
      }

      if (!resp.ok) {
        lastStatus = resp.status;
        lastReason = `فشل جلب الصورة من المزود (HTTP ${resp.status}).`;
        continue;
      }

      const contentType = resp.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        lastStatus = 502;
        lastReason = 'الاستجابة من مزود الصور لم تكن بصيغة صورة صالحة.';
        continue;
      }

      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 512) {
        lastStatus = 502;
        lastReason = 'الصورة المولدة فارغة أو تالفة.';
        continue;
      }

      const mime = contentType.split(';')[0].trim();
      return {
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        provider: url.includes('model=flux') ? 'pollinations-flux' : 'pollinations-default',
      };
    } catch (err: any) {
      clearTimeout(timer);
      if (err?.name === 'AbortError') {
        lastStatus = 504;
        lastReason = 'انتهت مهلة الاتصال بخدمة توليد الصور المجانية. حاول مجدداً.';
      } else {
        lastStatus = 502;
        lastReason = err?.message || 'تعذر الاتصال بمزود الصور المجاني.';
      }
    }
  }

  const error: any = new Error(lastReason || 'تعذر توليد صورة المنتج حالياً.');
  error.statusCode = lastStatus || 502;
  throw error;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'rawafid-erp',
      freeImageGeneration: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/ai/generate-product-image', async (req: Request, res: Response) => {
    try {
      const rawName =
        typeof req.body?.name === 'string'
          ? req.body.name
          : typeof req.body?.productName === 'string'
            ? req.body.productName
            : '';
      const name = sanitizePromptSegment(rawName);
      const categoryKey =
        typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : 'accessories';
      const brand = typeof req.body?.brand === 'string' ? sanitizePromptSegment(req.body.brand) : '';
      const model = typeof req.body?.model === 'string' ? sanitizePromptSegment(req.body.model) : '';
      const specs = typeof req.body?.specs === 'string' ? sanitizePromptSegment(req.body.specs) : '';

      if (!name) {
        res.status(400).json({ error: 'يرجى كتابة اسم الصنف أولاً لتوليد صورة مناسبة.' });
        return;
      }

      const clientIp = getClientIp(req);
      const rateCheck = checkImageRateLimit(clientIp);
      if (!rateCheck.allowed) {
        res.status(429).json({
          error: rateCheck.reason || 'تم تجاوز الحد المسموح مؤقتاً، حاول بعد قليل.',
          remaining: rateCheck.remaining,
        });
        return;
      }

      const catHint = CATEGORY_PHOTO_HINTS[categoryKey] || CATEGORY_PHOTO_HINTS.accessories;
      let studioPrompt = [
        'clean commercial studio product photography of',
        catHint.subject,
        brand ? `brand ${brand}` : '',
        model ? `model ${model}` : '',
        `(${name})`,
        specs ? `with ${specs}` : '',
        'isolated centered on dark slate industrial studio background, sharp focus, realistic metallic and glass textures, soft rim lighting, 4k industrial catalog photo, no watermark, no text overlay',
      ]
        .filter(Boolean)
        .join(', ');

      let suggestedSpecs = specs || catHint.arSpecs;
      let usedGemini = false;

      // Optional enhancement via Gemini when GEMINI_API_KEY is available
      if (process.env.GEMINI_API_KEY) {
        try {
          const ai = getGeminiClient();
          const geminiResp = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [
              'Create a concise English commercial studio photography prompt (max 35 words) and a concise 1-line Arabic technical summary for a solar/electrical warehouse product:',
              `Name: ${name}`,
              `Category: ${categoryKey}`,
              brand ? `Brand: ${brand}` : '',
              model ? `Model: ${model}` : '',
              specs ? `Specs: ${specs}` : '',
            ]
              .filter(Boolean)
              .join('\n'),
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  englishPhotoPrompt: {
                    type: Type.STRING,
                    description: 'Concise studio product photography prompt in English, no text overlays.',
                  },
                  suggestedSpecsAr: {
                    type: Type.STRING,
                    description: 'Short 1-line Arabic warehouse technical specification.',
                  },
                },
                required: ['englishPhotoPrompt', 'suggestedSpecsAr'],
              },
            },
          });

          const parsed = JSON.parse(geminiResp.text || '{}') as {
            englishPhotoPrompt?: string;
            suggestedSpecsAr?: string;
          };
          if (parsed.englishPhotoPrompt && parsed.englishPhotoPrompt.trim().length > 10) {
            studioPrompt = `${parsed.englishPhotoPrompt.trim()}, clean studio product photo on dark background, no text, no watermark`;
          }
          if (parsed.suggestedSpecsAr && parsed.suggestedSpecsAr.trim()) {
            suggestedSpecs = parsed.suggestedSpecsAr.trim();
          }
          usedGemini = true;
        } catch (geminiErr) {
          console.warn('Gemini prompt enrichment skipped, falling back to deterministic prompt:', geminiErr);
        }
      }

      const generated = await fetchPollinationsImage(studioPrompt);

      res.json({
        imageUrl: generated.dataUrl,
        suggestedSpecs,
        provider: usedGemini ? `gemini+${generated.provider}` : generated.provider,
        remainingDaily: rateCheck.remaining,
      });
    } catch (err: any) {
      console.error('AI product image generation failed:', err);
      const status = typeof err?.statusCode === 'number' && err.statusCode >= 400 ? err.statusCode : 500;
      res.status(status).json({
        error: err?.message || 'حدث خطأ أثناء توليد صورة المنتج بالذكاء الاصطناعي.',
      });
    }
  });

  if (!isProduction) {
    app.use((req: Request, res: Response, next) => {
      if (
        req.path === '/' ||
        req.path.endsWith('.html') ||
        req.path.includes('firebase-applet-config.json')
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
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
