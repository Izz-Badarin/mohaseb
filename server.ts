import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  extractJsonObject,
  handleEnergyConsultantRequest,
  isRealSecret,
  resolveOpenAiChatEndpoint,
} from './server/energyConsultant';
import { buildRagConsultation } from './src/utils/solarKnowledgeEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight per-IP daily quota safeguard for free image generation
const DAILY_IMAGE_LIMIT = 30;
const imageRateMap = new Map<string, { day: string; count: number; lastAt: number }>();

const DAILY_CONSULTANT_LIMIT = 60;
const consultantRateMap = new Map<string, { day: string; count: number; lastAt: number }>();

const DEFAULT_INQUIRY_RECIPIENTS: string[] = [
  'hraibat.malek@gmail.com',
  'eng.izzbadarin@gmail.com',
  'emoalb96@gmail.com',
];

const PUBLIC_OFFICE_DEPT_LABELS = [
  'قسم المشاريع والخدمة الهندسية',
  'قسم الهندسة والمبيعات',
];

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'local';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmailAddress(val: unknown): val is string {
  return typeof val === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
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

function checkConsultantRateLimit(ip: string): { allowed: boolean; reason?: string } {
  const today = new Date().toISOString().split('T')[0];
  const now = Date.now();
  const prev = consultantRateMap.get(ip);

  if (!prev || prev.day !== today) {
    consultantRateMap.set(ip, { day: today, count: 1, lastAt: now });
    return { allowed: true };
  }

  if (now - prev.lastAt < 200) {
    return {
      allowed: false,
      reason: 'يرجى الانتظار لحظة قبل إرسال استشارة جديدة.',
    };
  }

  if (prev.count >= DAILY_CONSULTANT_LIMIT) {
    return {
      allowed: false,
      reason: 'تم بلوغ الحد اليومي المجاني للاستشارات الذكية لهذا العنوان. يمكنك التواصل عبر واتساب مباشرة.',
    };
  }

  prev.count += 1;
  prev.lastAt = now;
  return { allowed: true };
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
    arSpecs: 'كابل نحاس مطلي بالقصدير معزول بطبقة مزدوجة مقاومة للأشعة فوق البنفسية UV',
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

function sanitizeImageUrlServer(raw: unknown, maxChars: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    trimmed.startsWith('/assets/') ||
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('data:image/jpeg;') ||
    lower.startsWith('data:image/jpg;') ||
    lower.startsWith('data:image/png;') ||
    lower.startsWith('data:image/webp;') ||
    lower.startsWith('data:image/gif;') ||
    lower.startsWith('data:image/svg+xml;')
  ) {
    return trimmed.slice(0, maxChars);
  }
  return undefined;
}

const CATEGORY_SEARCH_KEYWORDS: Record<string, string[]> = {
  panels: ['photovoltaic solar panel', 'monocrystalline solar panel'],
  inverters: ['solar power inverter', 'hybrid solar inverter'],
  batteries: ['lithium battery energy storage', 'LiFePO4 battery pack'],
  wind: ['wind turbine generator', 'wind power turbine'],
  breakers: ['circuit breaker electrical', 'surge protection electrical'],
  cables: ['solar power cable wire', 'electrical copper cable'],
  mounting: ['solar panel mounting bracket', 'aluminum solar rail'],
  accessories: ['MC4 solar connector', 'solar electrical tool'],
};

interface ImageSearchCandidate {
  url: string;
  thumbnailUrl: string;
  title: string;
  source: 'openverse' | 'wikimedia';
}

async function searchOpenverseImages(queryText: string): Promise<ImageSearchCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(queryText)}&page_size=8&mature=false`;
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Rawafid-ERP/1.0 (https://rawafid-energy.local)',
      },
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{
        url?: string;
        thumbnail?: string;
        title?: string;
        width?: number;
        height?: number;
      }>;
    };
    const items = Array.isArray(data.results) ? data.results : [];
    const out: ImageSearchCandidate[] = [];
    for (const item of items) {
      const mainUrl = typeof item.url === 'string' && item.url.startsWith('https://') ? item.url : '';
      const thumbUrl =
        typeof item.thumbnail === 'string' && item.thumbnail.startsWith('https://')
          ? item.thumbnail
          : mainUrl;
      if (!mainUrl) continue;
      if (/\.(svg|pdf|tif|tiff)$/i.test(mainUrl)) continue;
      if (item.width && item.width < 220) continue;
      out.push({
        url: mainUrl.slice(0, 500),
        thumbnailUrl: thumbUrl.slice(0, 500),
        title: String(item.title || queryText).slice(0, 120),
        source: 'openverse',
      });
    }
    return out.slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchWikimediaImages(queryText: string): Promise<ImageSearchCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const endpoint =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
      `&gsrsearch=${encodeURIComponent(queryText)}&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size` +
      `&iiurlwidth=640&format=json&origin=*`;
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Rawafid-ERP/1.0 (https://rawafid-energy.local)',
      },
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              mime?: string;
              width?: number;
              height?: number;
            }>;
          }
        >;
      };
    };
    const pages = data.query?.pages ? Object.values(data.query.pages) : [];
    const out: ImageSearchCandidate[] = [];
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      if (!info) continue;
      const mime = String(info.mime || '').toLowerCase();
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) continue;
      const chosenUrl = info.thumburl || info.url || '';
      if (!chosenUrl.startsWith('https://')) continue;
      out.push({
        url: chosenUrl.slice(0, 500),
        thumbnailUrl: (info.thumburl || chosenUrl).slice(0, 500),
        title: String(p.title || queryText).replace(/^File:/i, '').slice(0, 120),
        source: 'wikimedia',
      });
    }
    return out.slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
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

const CACHE_DIR = path.resolve(__dirname, '.cache');
const PUBLIC_SHOWCASE_FILE = path.join(CACHE_DIR, 'public-showcase.json');
const PUBLIC_INQUIRIES_FILE = path.join(CACHE_DIR, 'public-inquiries.json');
const INQUIRY_RECIPIENTS_FILE = path.join(CACHE_DIR, 'inquiry-recipients.json');

let memoryPublicShowcase: Record<string, unknown> | null = null;
const inquiryRateMap = new Map<string, number>();

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function readPersistedPublicShowcase(): Record<string, unknown> | null {
  if (memoryPublicShowcase) return memoryPublicShowcase;
  try {
    if (fs.existsSync(PUBLIC_SHOWCASE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PUBLIC_SHOWCASE_FILE, 'utf8')) as Record<string, unknown>;
      const sanitized = sanitizePublicPayloadServer(parsed);
      if (sanitized) {
        memoryPublicShowcase = sanitized;
        return sanitized;
      }
    }
  } catch {
    // Ignore malformed cache
  }
  return null;
}

function readPersistedInquiries(): any[] {
  try {
    if (fs.existsSync(PUBLIC_INQUIRIES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PUBLIC_INQUIRIES_FILE, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore malformed cache
  }
  return [];
}

function saveInquiryRecipients(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return resolveInquiryRecipients();
  const clean = rawList
    .filter(isValidEmailAddress)
    .map((e) => e.trim().toLowerCase())
    .slice(0, 6);
  if (clean.length === 0) return resolveInquiryRecipients();
  ensureCacheDir();
  fs.writeFileSync(INQUIRY_RECIPIENTS_FILE, JSON.stringify(clean), 'utf8');
  return clean;
}

function resolveInquiryRecipients(): string[] {
  try {
    if (fs.existsSync(INQUIRY_RECIPIENTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(INQUIRY_RECIPIENTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(isValidEmailAddress).map((e) => e.trim().toLowerCase());
        if (clean.length > 0) return clean;
      }
    }
  } catch {
    // Fallback to environment defaults
  }

  const fromEnv = (process.env.INQUIRY_RECIPIENT_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(isValidEmailAddress);
  if (fromEnv.length > 0) return fromEnv;

  return DEFAULT_INQUIRY_RECIPIENTS;
}

function getEmailDeliveryStatus(): { emailConfigured: boolean; provider: 'smtp' | 'resend' | 'none' } {
  if (process.env.SMTP_USER?.trim() && isRealSecret(process.env.SMTP_PASS)) {
    return { emailConfigured: true, provider: 'smtp' };
  }
  if (isRealSecret(process.env.RESEND_API_KEY)) {
    return { emailConfigured: true, provider: 'resend' };
  }
  return { emailConfigured: false, provider: 'none' };
}

async function sendInquiryEmailNotification(
  record: {
    id: string;
    name: string;
    phone: string;
    company?: string;
    city?: string;
    notes?: string;
    itemsSummary: string[];
    createdAt: string;
  },
  recipients: string[]
): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const targetList = recipients.filter(isValidEmailAddress);
  if (targetList.length === 0) {
    return { delivered: false, provider: 'none', error: 'لا توجد عناوين بريد مستلمة صالحة.' };
  }

  const subject = `طلب معاينة / عرض سعر جديد من الموقع — ${record.name} (${record.phone})`;
  const textLines = [
    'وصل طلب جديد عبر الواجهة الخارجية لشركة الروافد لحلول الطاقة البديلة:',
    `الرقم المرجعي: ${record.id}`,
    `الاسم: ${record.name}`,
    `رقم الهاتف: ${record.phone}`,
    record.company ? `الموقع / المنشأة: ${record.company}` : '',
    record.city ? `المدينة / المنطقة: ${record.city}` : '',
    '--- البنود / التفاصيل المطلوبة ---',
    ...(record.itemsSummary.length > 0
      ? record.itemsSummary.map((item, i) => `${i + 1}. ${item}`)
      : ['طلب معاينة ميدانية أو استشارة عامة']),
    record.notes ? `ملاحظات العميل: ${record.notes}` : '',
    `وقت الإرسال: ${record.createdAt}`,
  ]
    .filter(Boolean)
    .join('\n');

  const htmlItems =
    record.itemsSummary.length > 0
      ? record.itemsSummary.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
      : '<li>طلب معاينة ميدانية أو استشارة عامة</li>';

  const html = `
    <div dir="rtl" style="font-family: Arial, Tahoma, sans-serif; background:#f8fafc; padding:24px; color:#0f172a;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:14px; overflow:hidden;">
        <div style="background:#0f172a; color:#f59e0b; padding:18px 24px;">
          <h2 style="margin:0; font-size:18px;">طلب معاينة / استفسار جديد — الروافد لحلول الطاقة البديلة</h2>
        </div>
        <div style="padding:20px 24px; font-size:14px; line-height:1.8;">
          <p style="margin:0 0 12px;"><strong>الاسم:</strong> ${escapeHtml(record.name)}</p>
          <p style="margin:0 0 12px;"><strong>رقم الهاتف:</strong> <span dir="ltr">${escapeHtml(record.phone)}</span></p>
          ${record.company ? `<p style="margin:0 0 12px;"><strong>الموقع / المنشأة:</strong> ${escapeHtml(record.company)}</p>` : ''}
          ${record.city ? `<p style="margin:0 0 12px;"><strong>المدينة / المنطقة:</strong> ${escapeHtml(record.city)}</p>` : ''}
          <p style="margin:14px 0 6px;"><strong>البنود المطلوبة:</strong></p>
          <ul style="margin:0 0 14px; padding-right:20px;">${htmlItems}</ul>
          ${record.notes ? `<p style="margin:0 0 12px;"><strong>ملاحظات العميل:</strong><br/>${escapeHtml(record.notes)}</p>` : ''}
          <hr style="border:none; border-top:1px solid #e2e8f0; margin:16px 0;" />
          <p style="margin:0; font-size:12px; color:#64748b;">رقم الطلب: ${escapeHtml(record.id)} · ${escapeHtml(record.createdAt)}</p>
        </div>
      </div>
    </div>
  `;

  // Option 1: SMTP via Nodemailer (supports Gmail SMTP automatically when SMTP_USER ends with @gmail.com)
  if (process.env.SMTP_USER?.trim() && isRealSecret(process.env.SMTP_PASS)) {
    try {
      const smtpUser = process.env.SMTP_USER.trim();
      const smtpHost =
        process.env.SMTP_HOST?.trim() ||
        (smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
      const smtpPort = Number(process.env.SMTP_PORT) || (smtpHost === 'smtp.gmail.com' ? 465 : 587);

      if (!smtpHost) {
        return {
          delivered: false,
          provider: 'smtp',
          error: 'يرجى تحديد SMTP_HOST في إعدادات الخادم.',
        };
      }

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: process.env.SMTP_PASS.trim(),
        },
      });

      await transporter.sendMail({
        from: `"الروافد لحلول الطاقة" <${smtpUser}>`,
        to: targetList.join(', '),
        subject,
        text: textLines,
        html,
      });

      return { delivered: true, provider: 'smtp' };
    } catch (err: any) {
      console.error('SMTP inquiry delivery failed:', err?.message || err);
      return {
        delivered: false,
        provider: 'smtp',
        error: 'تعذر الإرسال عبر خادم SMTP — تم حفظ الطلب في لوحة الإدارة.',
      };
    }
  }

  // Option 2: Resend HTTP API
  if (isRealSecret(process.env.RESEND_API_KEY)) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        },
        body: JSON.stringify({
          from: 'Al-Rawafid Energy <onboarding@resend.dev>',
          to: targetList,
          subject,
          text: textLines,
          html,
        }),
      });
      if (!resp.ok) {
        return {
          delivered: false,
          provider: 'resend',
          error: 'تعذر الإرسال عبر Resend — تم حفظ الطلب في لوحة الإدارة.',
        };
      }
      return { delivered: true, provider: 'resend' };
    } catch {
      return {
        delivered: false,
        provider: 'resend',
        error: 'تعذر الاتصال بخدمة Resend — تم حفظ الطلب في لوحة الإدارة.',
      };
    }
  }

  return {
    delivered: false,
    provider: 'none',
    error: 'لم يتم ضبط بيانات البريد (SMTP_USER / SMTP_PASS أو RESEND_API_KEY) في الخادم بعد.',
  };
}

function sanitizePublicPayloadServer(raw: any): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || !raw.company || !Array.isArray(raw.products)) {
    return null;
  }
  const products = (raw.products as any[]).slice(0, 150).map((p) => {
    const safeMain = sanitizeImageUrlServer(p?.imageUrl, 65000);
    const safeThumb = sanitizeImageUrlServer(p?.thumbnailUrl, 24000);
    const safeGallery = Array.isArray(p?.galleryImages)
      ? p.galleryImages
          .map((g: unknown) => sanitizeImageUrlServer(g, 65000))
          .filter((g: string | undefined): g is string => Boolean(g))
          .slice(0, 6)
      : undefined;
    const validConn = ['أون-جريد', 'أوف-جريد', 'هجين'].includes(p?.connectionType)
      ? p.connectionType
      : undefined;
    const validAvail = ['متوفر', 'غير متوفر', 'طلب مسبق'].includes(p?.stockAvailability)
      ? p.stockAvailability
      : undefined;
    return {
      id: String(p?.id || '').slice(0, 80),
      name: String(p?.name || '').slice(0, 180),
      category: String(p?.category || 'accessories').slice(0, 40),
      brand: String(p?.brand || '').slice(0, 80),
      model: String(p?.model || '').slice(0, 100),
      ...(validConn ? { connectionType: validConn } : {}),
      ...(validAvail ? { stockAvailability: validAvail } : {}),
      specs: typeof p?.specs === 'string' ? p.specs.slice(0, 320) : undefined,
      unit: String(p?.unit || 'قطعة').slice(0, 30),
      stockStatus: ['available', 'low', 'on_order', 'out_of_stock'].includes(p?.stockStatus) ? p.stockStatus : 'available',
      imageUrl: safeMain,
      ...(safeThumb ? { thumbnailUrl: safeThumb } : {}),
      ...(safeGallery && safeGallery.length > 0 ? { galleryImages: safeGallery } : {}),
      sku: typeof p?.sku === 'string' ? p.sku.slice(0, 60) : undefined,
    };
  });
  const solarSystems = Array.isArray(raw.solarSystems)
    ? raw.solarSystems.slice(0, 45).map((s: any) => {
        const safeSysImg = sanitizeImageUrlServer(s?.imageUrl, 75000);
        return {
          id: String(s?.id || '').slice(0, 80),
          name: String(s?.name || '').slice(0, 180),
          capacityKW: Math.max(0, Number(s?.capacityKW) || 0),
          description: String(s?.description || '').slice(0, 450),
          components: Array.isArray(s?.components)
            ? s.components.slice(0, 15).map((c: any) => String(c || '').slice(0, 140))
            : [],
          warrantyYears: Math.max(1, Number(s?.warrantyYears) || 10),
          targetAudience: ['سكني', 'تجاري', 'زراعي'].includes(s?.targetAudience) ? s.targetAudience : 'سكني',
          ...(safeSysImg ? { imageUrl: safeSysImg } : {}),
        };
      })
    : [];
  const projects = Array.isArray(raw.projects)
    ? raw.projects.slice(0, 24).map((pr: any) => ({
        id: String(pr?.id || '').slice(0, 80),
        projectName: String(pr?.projectName || '').slice(0, 180),
        status: ['survey', 'quotation', 'active', 'installed', 'warranty'].includes(pr?.status)
          ? pr.status
          : 'installed',
        startDate: typeof pr?.startDate === 'string' ? pr.startDate.slice(0, 32) : undefined,
        sitePhotos: Array.isArray(pr?.sitePhotos)
          ? pr.sitePhotos
              .slice(0, 3)
              .map((img: any) => sanitizeImageUrlServer(img, 80000))
              .filter((img: string | undefined): img is string => Boolean(img))
          : [],
        equipmentHighlights: Array.isArray(pr?.equipmentHighlights)
          ? pr.equipmentHighlights.slice(0, 6).map((m: any) => String(m || '').slice(0, 100))
          : [],
        summary: typeof pr?.summary === 'string' ? pr.summary.slice(0, 260) : undefined,
      }))
    : [];
  const c = raw.company || {};
  const company = {
    companyNameAr: String(c.companyNameAr || 'الروافد لحلول الطاقة البديلة').slice(0, 140),
    companyNameEn: String(c.companyNameEn || 'RAWAFED ENERGY SOLUTIONS').slice(0, 140),
    taglineAr: String(c.taglineAr || '').slice(0, 220),
    taglineEn: String(c.taglineEn || '').slice(0, 220),
    locationAr: String(c.locationAr || 'الخليل - فلسطين').replace(/\(مكتب.*?\)/g, '').trim().slice(0, 160) || 'الخليل - فلسطين',
    locationEn: String(c.locationEn || 'Hebron - Palestine').replace(/\(Al-Samou.*?\)/gi, '').trim().slice(0, 160) || 'Hebron - Palestine',
    agentsAr: String(c.agentsAr || '').slice(0, 180),
    agentsEn: String(c.agentsEn || '').slice(0, 180),
    managers: Array.isArray(c.managers)
      ? [...c.managers]
          .sort((a: any, b: any) => {
            const aPrimary = String(a?.phone || '').includes('0599973304') ? 0 : 1;
            const bPrimary = String(b?.phone || '').includes('0599973304') ? 0 : 1;
            return aPrimary - bPrimary;
          })
          .slice(0, 6)
          .map((m: any, idx: number) => {
            const phone = String(m?.phone || '').slice(0, 30);
            const label = PUBLIC_OFFICE_DEPT_LABELS[idx] || `قسم الاستشارات والمشاريع ${idx + 1}`;
            return {
              name: label,
              phone,
            };
          })
      : [],
    logoDataUrl: sanitizeImageUrlServer(c.logoDataUrl, 150000),
    officialCurrency: ['ILS', 'USD', 'JOD'].includes(c.officialCurrency) ? c.officialCurrency : 'ILS',
    ilsPerUsd: Number(c.ilsPerUsd) > 0 ? Number(c.ilsPerUsd) : 3.65,
    ilsPerJod: Number(c.ilsPerJod) > 0 ? Number(c.ilsPerJod) : 5.15,
    theme: typeof c.theme === 'string' ? c.theme.slice(0, 40) : 'light',
  };

  let siteConfig: Record<string, unknown> | undefined;
  if (raw.siteConfig && typeof raw.siteConfig === 'object') {
    const { inquiryEmails: _stripPrivateEmails, ...restSite } = raw.siteConfig as Record<string, any>;
    siteConfig = {
      ...restSite,
      heroImageUrl: sanitizeImageUrlServer(restSite.heroImageUrl, 140000) || '',
      heroSlides: Array.isArray(restSite.heroSlides)
        ? restSite.heroSlides.slice(0, 6).map((sl: any, idx: number) => ({
            id: String(sl?.id || `slide-${idx + 1}`).slice(0, 40),
            badge: typeof sl?.badge === 'string' ? sl.badge.slice(0, 80) : '',
            title: typeof sl?.title === 'string' ? sl.title.slice(0, 200) : '',
            subtitle: typeof sl?.subtitle === 'string' ? sl.subtitle.slice(0, 450) : '',
            caption: typeof sl?.caption === 'string' ? sl.caption.slice(0, 140) : '',
            imageUrl: sanitizeImageUrlServer(sl?.imageUrl, 90000) || '',
            ctaLabel: typeof sl?.ctaLabel === 'string' ? sl.ctaLabel.slice(0, 60) : '',
            targetSection: typeof sl?.targetSection === 'string' ? sl.targetSection.slice(0, 32) : 'contact',
          }))
        : [],
      customSections: Array.isArray(restSite.customSections)
        ? restSite.customSections.slice(0, 8).map((sec: any, idx: number) => ({
            id: String(sec?.id || `csec-${idx + 1}`).slice(0, 40),
            tag: typeof sec?.tag === 'string' ? sec.tag.slice(0, 80) : '',
            title: typeof sec?.title === 'string' ? sec.title.slice(0, 200) : '',
            body: typeof sec?.body === 'string' ? sec.body.slice(0, 1200) : '',
            imageUrl: sanitizeImageUrlServer(sec?.imageUrl, 90000) || '',
            ctaLabel: typeof sec?.ctaLabel === 'string' ? sec.ctaLabel.slice(0, 60) : '',
            targetSection: typeof sec?.targetSection === 'string' ? sec.targetSection.slice(0, 32) : 'contact',
            placement:
              sec?.placement === 'after_services' || sec?.placement === 'before_contact'
                ? sec.placement
                : 'home',
          }))
        : [],
      hiddenSectionIds: Array.isArray(restSite.hiddenSectionIds)
        ? restSite.hiddenSectionIds.slice(0, 30).map((id: unknown) => String(id || '').slice(0, 40))
        : [],
      whatsappNumber:
        typeof restSite.whatsappNumber === 'string'
          ? restSite.whatsappNumber.trim().slice(0, 32)
          : undefined,
      contactEmail:
        typeof restSite.contactEmail === 'string'
          ? restSite.contactEmail.trim().slice(0, 160)
          : undefined,
      outOfStockProductIds: Array.isArray(restSite.outOfStockProductIds)
        ? restSite.outOfStockProductIds.slice(0, 120).map((id: unknown) => String(id || '').slice(0, 80))
        : [],
      heroMetric4Value:
        typeof restSite.heroMetric4Value === 'string'
          ? restSite.heroMetric4Value.slice(0, 40)
          : undefined,
      heroMetric4Label:
        typeof restSite.heroMetric4Label === 'string'
          ? restSite.heroMetric4Label.slice(0, 100)
          : undefined,
      aiKnowledgeNotes:
        typeof restSite.aiKnowledgeNotes === 'string'
          ? restSite.aiKnowledgeNotes.slice(0, 1500)
          : undefined,
      aiConsultantTitle:
        typeof restSite.aiConsultantTitle === 'string'
          ? restSite.aiConsultantTitle.slice(0, 140)
          : undefined,
      aiConsultantSubtitle:
        typeof restSite.aiConsultantSubtitle === 'string'
          ? restSite.aiConsultantSubtitle.slice(0, 400)
          : undefined,
    };
  }

  return {
    workspaceId: String(raw.workspaceId || 'default').slice(0, 80),
    company,
    ...(siteConfig ? { siteConfig } : {}),
    products,
    solarSystems,
    projects,
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt.slice(0, 64) : new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const mail = getEmailDeliveryStatus();
    res.json({
      ok: true,
      service: 'rawafid-erp',
      freeImageGeneration: true,
      ragConsultantReady: true,
      aiConfigured: Boolean(
        isRealSecret(process.env.GEMINI_API_KEY) ||
          (resolveOpenAiChatEndpoint(process.env.AI_CONSULTANT_API_URL) &&
            isRealSecret(process.env.AI_CONSULTANT_API_KEY) &&
            process.env.AI_CONSULTANT_MODEL?.trim())
      ),
      emailConfigured: mail.emailConfigured,
      emailProvider: mail.provider,
    });
  });

  app.get('/api/email-status', (_req: Request, res: Response) => {
    res.json(getEmailDeliveryStatus());
  });

  app.get('/api/public-showcase', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const snapshot = readPersistedPublicShowcase();
    res.json({ snapshot });
  });

  app.post('/api/public-showcase', (req: Request, res: Response) => {
    try {
      const sanitized = sanitizePublicPayloadServer(req.body);
      if (!sanitized) {
        res.status(400).json({ error: 'صيغة بيانات الكتالوج العام غير صالحة.' });
        return;
      }

      if (Array.isArray(req.body?.privateInquiryEmails)) {
        saveInquiryRecipients(req.body.privateInquiryEmails);
      }

      memoryPublicShowcase = sanitized;
      ensureCacheDir();
      fs.writeFileSync(PUBLIC_SHOWCASE_FILE, JSON.stringify(sanitized), 'utf8');
      res.json({ ok: true, publishedAt: sanitized.publishedAt });
    } catch (err: any) {
      console.error('Failed to persist public showcase cache:', err);
      res.status(500).json({ error: 'تعذر حفظ نسخة الكتالوج العام على الخادم.' });
    }
  });

  app.get('/api/public-inquiries', (_req: Request, res: Response) => {
    const inquiries = readPersistedInquiries();
    const mail = getEmailDeliveryStatus();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      inquiries,
      emailConfigured: mail.emailConfigured,
      provider: mail.provider,
      inquiryRecipients: resolveInquiryRecipients(),
    });
  });

  app.post('/api/public-inquiries', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      const now = Date.now();
      const prevAt = inquiryRateMap.get(ip) || 0;
      if (now - prevAt < 5000) {
        res.status(429).json({ error: 'يرجى الانتظار بضع ثوانٍ قبل إرسال طلب آخر.' });
        return;
      }

      const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
      const company = typeof req.body?.company === 'string' ? req.body.company.trim().slice(0, 120) : '';
      const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 80) : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 800) : '';
      const itemsSummary = Array.isArray(req.body?.itemsSummary)
        ? req.body.itemsSummary.slice(0, 25).map((x: any) => String(x || '').slice(0, 180))
        : [];

      if (name.length < 2 || phone.length < 7) {
        res.status(400).json({ error: 'يرجى إدخال الاسم ورقم الهاتف الصحيحين.' });
        return;
      }

      inquiryRateMap.set(ip, now);
      const id = `inq-${now}`;
      const baseRecord = {
        id,
        name,
        phone,
        company,
        city,
        notes,
        itemsSummary,
        createdAt: new Date().toISOString(),
      };

      const recipients = resolveInquiryRecipients();
      const emailResult = await sendInquiryEmailNotification(baseRecord, recipients);

      const record = {
        ...baseRecord,
        status: 'new',
        emailDelivered: emailResult.delivered,
        emailProvider: emailResult.provider,
        ...(emailResult.error ? { emailError: emailResult.error } : {}),
      };

      ensureCacheDir();
      const list = readPersistedInquiries();
      list.unshift(record);
      fs.writeFileSync(PUBLIC_INQUIRIES_FILE, JSON.stringify(list.slice(0, 200)), 'utf8');
      res.json({
        ok: true,
        id,
        emailDelivered: emailResult.delivered,
        emailProvider: emailResult.provider,
      });
    } catch (err) {
      console.error('Public inquiry save failed:', err);
      res.status(500).json({ error: 'تعذر حفظ الطلب على الخادم.' });
    }
  });

  app.patch('/api/public-inquiries/:id', (req: Request, res: Response) => {
    const targetId = String(req.params.id || '').slice(0, 80);
    const status = String(req.body?.status || '').trim();
    if (!['new', 'contacted', 'quoted', 'closed'].includes(status)) {
      res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
      return;
    }
    const list = readPersistedInquiries();
    const updated = list.map((item) => (item.id === targetId ? { ...item, status } : item));
    ensureCacheDir();
    fs.writeFileSync(PUBLIC_INQUIRIES_FILE, JSON.stringify(updated), 'utf8');
    res.json({ ok: true });
  });

  app.delete('/api/public-inquiries/:id', (req: Request, res: Response) => {
    const targetId = String(req.params.id || '').slice(0, 80);
    const list = readPersistedInquiries();
    const filtered = list.filter((item) => item.id !== targetId);
    ensureCacheDir();
    fs.writeFileSync(PUBLIC_INQUIRIES_FILE, JSON.stringify(filtered), 'utf8');
    res.json({ ok: true });
  });

  app.post('/api/products/search-image', async (req: Request, res: Response) => {
    try {
      const name = typeof req.body?.name === 'string' ? sanitizePromptSegment(req.body.name) : '';
      const brand = typeof req.body?.brand === 'string' ? sanitizePromptSegment(req.body.brand) : '';
      const model = typeof req.body?.model === 'string' ? sanitizePromptSegment(req.body.model) : '';
      const categoryKey =
        typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : 'accessories';

      const fallbackTerms = CATEGORY_SEARCH_KEYWORDS[categoryKey] || CATEGORY_SEARCH_KEYWORDS.accessories;
      const englishTokens = [brand, model, fallbackTerms[0]]
        .filter((s) => s && /[a-zA-Z0-9]/.test(s))
        .join(' ')
        .trim();
      const primaryQuery = englishTokens || fallbackTerms[0];
      const secondaryQuery = fallbackTerms[1] || fallbackTerms[0];

      const [openverseMain, wikiMain] = await Promise.all([
        searchOpenverseImages(primaryQuery),
        searchWikimediaImages(primaryQuery),
      ]);

      let combined = [...openverseMain, ...wikiMain];
      if (combined.length < 3 && secondaryQuery !== primaryQuery) {
        const [openverseFallback, wikiFallback] = await Promise.all([
          searchOpenverseImages(secondaryQuery),
          searchWikimediaImages(secondaryQuery),
        ]);
        combined = [...combined, ...openverseFallback, ...wikiFallback];
      }

      const seen = new Set<string>();
      const deduped: ImageSearchCandidate[] = [];
      for (const item of combined) {
        if (!item.url || seen.has(item.url)) continue;
        seen.add(item.url);
        deduped.push(item);
        if (deduped.length >= 8) break;
      }

      res.json({
        ok: true,
        query: name ? `${name} (${primaryQuery})` : primaryQuery,
        candidates: deduped,
      });
    } catch (err) {
      console.error('Product internet image search failed:', err);
      res.status(500).json({ error: 'تعذر البحث عن صور المنتج عبر الإنترنت.' });
    }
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

  app.post('/api/ai/energy-consultant', async (req: Request, res: Response) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (question.length < 3) {
        res.status(400).json({ error: 'يرجى كتابة سؤالك الهندسي (3 أحرف على الأقل) للحصول على الاستشارة.' });
        return;
      }

      const ip = getClientIp(req);
      const rate = checkConsultantRateLimit(ip);
      if (!rate.allowed) {
        res.status(429).json({ error: rate.reason || 'يرجى الانتظار لحظة ثم المحاولة مجدداً.' });
        return;
      }

      const persisted = readPersistedPublicShowcase();
      const clientSnap =
        req.body?.catalogSnapshot && typeof req.body.catalogSnapshot === 'object'
          ? req.body.catalogSnapshot
          : null;
      const rawCalc =
        req.body?.calculatorContext && typeof req.body.calculatorContext === 'object'
          ? req.body.calculatorContext
          : null;
      const calculatorContext = rawCalc
        ? {
            systemType: (['hybrid', 'ongrid', 'offgrid', 'pumping'].includes(rawCalc.systemType)
              ? rawCalc.systemType
              : 'hybrid') as 'hybrid' | 'ongrid' | 'offgrid' | 'pumping',
            dailyKwh: Math.max(0, Math.min(50000, Number(rawCalc.dailyKwh) || 0)),
            monthlyKwh: Math.max(0, Math.min(1500000, Number(rawCalc.monthlyKwh) || 0)),
            sunHours: Number(rawCalc.sunHours) > 0 ? Math.min(8, Number(rawCalc.sunHours)) : 5.2,
            panelWatt: Math.max(300, Math.min(900, Number(rawCalc.panelWatt) || 720)),
            panelsCount: Math.max(1, Math.min(10000, Number(rawCalc.panelsCount) || 1)),
            estimatedKw: Math.max(1, Math.min(2000, Number(rawCalc.estimatedKw) || 5)),
            recommendedInverter:
              typeof rawCalc.recommendedInverter === 'string'
                ? rawCalc.recommendedInverter.slice(0, 140)
                : '',
            batteryKwh: Math.max(0, Math.min(5000, Number(rawCalc.batteryKwh) || 0)),
            annualSavingsIls: Math.max(0, Math.min(50000000, Number(rawCalc.annualSavingsIls) || 0)),
            paybackYears: Math.max(0, Math.min(30, Number(rawCalc.paybackYears) || 0)),
            phase: (rawCalc.phase === '1p' ? '1p' : '3p') as '1p' | '3p',
            dayKwh: Math.max(0, Math.min(2000, Number(rawCalc.dayKwh) || 0)),
            nightKwh: Math.max(0, Math.min(2000, Number(rawCalc.nightKwh) || 0)),
            backupHours: [4, 8, 12, 24].includes(Number(rawCalc.backupHours)) ? Number(rawCalc.backupHours) : 8,
            batteryCount: Math.max(0, Math.min(500, Math.floor(Number(rawCalc.batteryCount) || 0))),
            batteryRuntimeHours: Math.max(0, Math.min(240, Number(rawCalc.batteryRuntimeHours) || 0)),
            autonomyDays: Math.max(0, Math.min(30, Number(rawCalc.autonomyDays) || 0)),
            expectedDailyProductionKwh: Math.max(0, Math.min(50000, Number(rawCalc.expectedDailyProductionKwh) || 0)),
            panelRecommendation: typeof rawCalc.panelRecommendation === 'string' ? rawCalc.panelRecommendation.slice(0, 160) : '',
            batteryRecommendation: typeof rawCalc.batteryRecommendation === 'string' ? rawCalc.batteryRecommendation.slice(0, 200) : '',
            batteryReason: typeof rawCalc.batteryReason === 'string' ? rawCalc.batteryReason.slice(0, 400) : '',
            solarSizingReason: typeof rawCalc.solarSizingReason === 'string' ? rawCalc.solarSizingReason.slice(0, 400) : '',
            inverterReason: typeof rawCalc.inverterReason === 'string' ? rawCalc.inverterReason.slice(0, 400) : '',
          }
        : null;

      const requestPayload = {
        question,
        language: (req.body?.language === 'ar' || req.body?.language === 'en'
          ? req.body.language
          : 'auto') as 'auto' | 'ar' | 'en',
        systemPreference: (['hybrid', 'ongrid', 'offgrid', 'auto'].includes(
          req.body?.systemPreference
        )
          ? req.body.systemPreference
          : 'auto') as 'hybrid' | 'ongrid' | 'offgrid' | 'auto',
        catalogSnapshot: clientSnap,
        electricityBillKwh:
          typeof req.body?.electricityBillKwh === 'number' ? req.body.electricityBillKwh : undefined,
        attachmentSummary:
          typeof req.body?.attachmentSummary === 'string'
            ? req.body.attachmentSummary.slice(0, 1000)
            : undefined,
        calculatorContext,
      };

      const response = await handleEnergyConsultantRequest(
        requestPayload,
        persisted && Array.isArray((persisted as any).products) && (persisted as any).products.length > 0
          ? persisted
          : clientSnap
      );

      res.json(response);
    } catch (err: any) {
      console.warn('AI energy consultant unexpected fallback to RAG:', err?.message || err);
      const fallback = buildRagConsultation({
        question: typeof req.body?.question === 'string' ? req.body.question : '',
        language: req.body?.language === 'en' ? 'en' : 'auto',
        catalogSnapshot:
          req.body?.catalogSnapshot && typeof req.body.catalogSnapshot === 'object'
            ? req.body.catalogSnapshot
            : null,
      });
      res.json({
        ...fallback.result,
        aiNotice:
          fallback.result.language === 'ar'
            ? 'تم التحليل مباشرة عبر قاعدة بيانات المنتجات والمعرفة الهندسية للروافد.'
            : 'Analyzed directly via Al-Rawafid catalog & engineering knowledge base.',
      });
    }
  });

  app.post('/api/ai/financial-consultant', async (req: Request, res: Response) => {
    try {
      const geminiKey = isRealSecret(process.env.GEMINI_API_KEY)
        ? process.env.GEMINI_API_KEY.trim()
        : '';
      const openAiEndpoint = resolveOpenAiChatEndpoint(process.env.AI_CONSULTANT_API_URL);
      const openAiKey = isRealSecret(process.env.AI_CONSULTANT_API_KEY)
        ? process.env.AI_CONSULTANT_API_KEY.trim()
        : '';
      const openAiModel = process.env.AI_CONSULTANT_MODEL?.trim() || '';
      const hasOpenRouter = Boolean(openAiEndpoint && openAiKey && openAiModel);

      if (!geminiKey && !hasOpenRouter) {
        res.status(503).json({
          error:
            'خدمة الذكاء الاصطناعي غير مفعّلة حالياً على الخادم. يرجى ضبط مفتاح GEMINI_API_KEY المجاني أو مفاتيح OpenRouter في إعدادات الخادم لإتمام التحليل المالي الحقيقي.',
        });
        return;
      }

      const ip = getClientIp(req);
      const rate = checkConsultantRateLimit(ip);
      if (!rate.allowed) {
        res.status(429).json({ error: rate.reason || 'يرجى الانتظار لحظة ثم المحاولة مجدداً.' });
        return;
      }

      const focusArea = ['all', 'margins_cashflow', 'inventory'].includes(req.body?.focusArea)
        ? String(req.body.focusArea)
        : 'all';
      const currency = typeof req.body?.currency === 'string' ? req.body.currency : 'ILS';
      const metrics = req.body?.metrics && typeof req.body.metrics === 'object' ? req.body.metrics : {};
      const expenseByCategory =
        req.body?.expenseByCategory && typeof req.body.expenseByCategory === 'object'
          ? req.body.expenseByCategory
          : {};
      const lowStockItems = Array.isArray(req.body?.lowStockItems)
        ? req.body.lowStockItems.slice(0, 15)
        : [];
      const highValueStock = Array.isArray(req.body?.highValueStock)
        ? req.body.highValueStock.slice(0, 12)
        : [];
      const recentJournal = Array.isArray(req.body?.recentJournal)
        ? req.body.recentJournal.slice(0, 35)
        : [];

      const focusLabel =
        focusArea === 'margins_cashflow'
          ? 'رفع هوامش الربح وضبط التدفق النقدي والشيكات'
          : focusArea === 'inventory'
          ? 'تحسين مستويات المخزون وتقليل رأس المال الراكد'
          : 'تحليل مالي ومخزني متكامل (الهوامش + السيولة + المخزون + قيود اليومية)';

      const promptText = [
        'أنت مستشار مالي ومحاسبي خبير لشركة طاقة شمسية وكهروميكانيكية ("الروافد لحلول الطاقة البديلة").',
        `مهمتك: تحليل البيانات المالية الحقيقية التالية باللغة العربية الواضحة والعملية، مع التركيز على: ${focusLabel}.`,
        `العملة الأساسية للتقارير: ${currency} (مبالغ النظام مخزنة بالشيكل ILS).`,
        'المؤشرات المالية الإجمالية:',
        JSON.stringify(metrics),
        'توزيع المصاريف حسب الفئة:',
        JSON.stringify(expenseByCategory),
        'أصناف منخفضة المخزون أو قاربت على النفاد:',
        JSON.stringify(lowStockItems),
        'أعلى الأصناف استهلاكاً لرأس المال بالمخزون (مع نسبة الربح):',
        JSON.stringify(highValueStock),
        'أحدث قيود اليومية:',
        JSON.stringify(recentJournal),
        'قدّم أرقاماً ونسباً واقعية مستندة فقط إلى البيانات أعلاه، وقدم توصيات عملية قابلة للتنفيذ الفوري لتحسين هامش الربح والسيولة وضبط المخزون.',
      ].join('\n');

      const preferredProvider = (process.env.AI_CONSULTANT_PROVIDER || 'auto').trim().toLowerCase();
      const useOpenRouterFirst =
        hasOpenRouter &&
        (!geminiKey ||
          preferredProvider === 'openrouter' ||
          preferredProvider === 'openai-compatible' ||
          preferredProvider === 'openai-compatible-free');

      if (useOpenRouterFirst && openAiEndpoint && openAiKey && openAiModel) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 16000);
        try {
          const resp = await fetch(openAiEndpoint, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${openAiKey}`,
              'HTTP-Referer': 'https://rawafid-energy.local',
              'X-Title': process.env.APP_COMPANY?.trim() || 'Al Rawafid Energy',
            },
            body: JSON.stringify({
              model: openAiModel,
              response_format: { type: 'json_object' },
              messages: [
                {
                  role: 'system',
                  content:
                    'Reply ONLY with valid JSON matching {"executiveSummary": string, "cashFlowHealthScore": number, "cashFlowAssessment": string, "profitMarginInsights": [{"title": string, "detail": string, "estimatedImpact": string}], "inventoryOptimization": [{"itemOrCategory": string, "action": string, "reason": string}], "sevenDayActionPlan": string[]}. Use Arabic for all text values.',
                },
                { role: 'user', content: promptText },
              ],
            }),
          });
          if (!resp.ok) {
            throw new Error(`OpenRouter HTTP ${resp.status}`);
          }
          const jsonResp = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const parsed = extractJsonObject(jsonResp.choices?.[0]?.message?.content || '{}');
          res.json({
            ...parsed,
            modelUsed: openAiModel,
          });
          return;
        } finally {
          clearTimeout(timer);
        }
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: 'ملخص تنفيذي موجز ودقيق عن الوضع المالي والتدفق النقدي الحالي بالعربية (2-3 جمل).',
              },
              cashFlowHealthScore: {
                type: Type.NUMBER,
                description: 'درجة من 0 إلى 100 تعكس قوة التدفق النقدي وتوازن السيولة والمخزون.',
              },
              cashFlowAssessment: {
                type: Type.STRING,
                description: 'قراءة تحليلية للتدفق النقدي والمصاريف والذمم والشيكات المعلقة بالعربية.',
              },
              profitMarginInsights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    estimatedImpact: { type: Type.STRING },
                  },
                  required: ['title', 'detail', 'estimatedImpact'],
                },
              },
              inventoryOptimization: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    itemOrCategory: { type: Type.STRING },
                    action: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['itemOrCategory', 'action', 'reason'],
                },
              },
              sevenDayActionPlan: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'executiveSummary',
              'cashFlowHealthScore',
              'cashFlowAssessment',
              'profitMarginInsights',
              'inventoryOptimization',
              'sevenDayActionPlan',
            ],
          },
        },
      });

      const parsed = extractJsonObject(response.text || '{}');
      res.json({
        ...parsed,
        modelUsed: 'gemini-4-hydrogen (مجاني)',
      });
    } catch (err: any) {
      console.error('AI financial consultant error:', err);
      res.status(500).json({
        error: err?.message || 'حدث خطأ أثناء تحليل البيانات المالية عبر الذكاء الاصطناعي.',
      });
    }
  });

  if (!isProduction) {
    app.use((req: Request, res: Response, next) => {
      if (req.path === '/' || req.path.endsWith('.html')) {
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
