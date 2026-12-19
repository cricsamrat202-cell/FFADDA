import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { verifyFirebaseIdToken, isVerifiedAdminToken } from './server/authVerify.ts';
import { runSecurityCheck } from './server/securityScanner.ts';
import type { SecurityScanReport } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers (preserve iframe compatibility for preview environments)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (IS_PROD) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Bounded in-memory rate limiter for /api/*
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      rateBuckets.clear();
    }
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMin) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// Cleanup stale buckets periodically
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
}, 120_000).unref();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getAiDemoReply(scope: 'player' | 'admin' | 'security', prompt: string, language: string): string {
  const langNote =
    language === 'Bengali'
      ? ' (ডেমো মোড উত্তর)'
      : language === 'Hindi'
        ? ' (डेमो मोड उत्तर)'
        : ' (Demo Mode response)';

  if (scope === 'security') {
    return `AI Assistant is not configured with a live API key${langNote}. Review the scan report findings directly: prioritize Critical and High items marked Open, keep Demo Payment Mode active until legal checks are complete, and rotate any exposed credentials immediately.`;
  }
  if (scope === 'admin') {
    return `AI Admin Analytics is currently running in Demo Mode${langNote}. To analyze live performance: check Pending deposits/withdrawals in the Payment Control Center, review slot fill rates across Solo/Duo/Squad tournaments, and verify room visibility toggles before match start.`;
  }

  const lower = prompt.toLowerCase();
  if (lower.includes('withdraw') || lower.includes('wallet') || lower.includes('deposit')) {
    if (language === 'Bengali') {
      return `ওয়ালেট এখন ডেমো মোডে চালু আছে${langNote}। ডিপোজিট করতে একটি ইউনিক UTR নম্বর দিন এবং অ্যাডমিন অ্যাপ্রুভালের জন্য অপেক্ষা করুন। উইথড্র রিকোয়েস্ট করলে উইনিং ব্যালেন্স সাময়িকভাবে রিজার্ভ থাকে। AI কোনো পেমেন্ট অ্যাপ্রুভ বা ব্যালেন্স পরিবর্তন করে না।`;
    }
    if (language === 'Hindi') {
      return `वॉलेट अभी डेमो मोड में है${langNote}। डिपॉजिट के लिए एक यूनिक UTR नंबर दर्ज करें और एडमिन अप्रूवल का इंतजार करें। विड्रॉल रिक्वेस्ट पर विनिंग बैलेंस सुरक्षित रूप से रिज़र्व हो जाता है। AI कभी भी पेमेंट अप्रूव या बैलेंस नहीं बदलता।`;
    }
    return `The wallet runs in Demo Mode${langNote}. Deposits require a unique UTR/transaction ID and Admin review (never screenshots alone). Withdrawals reserve your winning balance until Paid or Rejected. The AI assistant never approves payments or modifies balances.`;
  }
  if (lower.includes('point') || lower.includes('leader') || lower.includes('rank')) {
    return `Leaderboard scoring${langNote}: Total Points = Kill Points (1 pt per elimination) + Placement Points (#1: 12, #2: 9, #3: 8, #4: 7, #5: 6, #6: 5, #7: 4, #8: 3, #9: 2, #10: 1). Only Admins publish official results.`;
  }
  if (language === 'Bengali') {
    return `FF ADDA সহকারী এখন ডেমো মোডে আছে${langNote}। টুর্নামেন্টে যোগ দিতে Tournaments ট্যাবে যান, Solo/Duo/Squad বেছে নিন এবং আপনার Free Fire UID নিশ্চিত করুন। ম্যাচের আগে My Matches-এ Room ID ও Password পাবেন।`;
  }
  if (language === 'Hindi') {
    return `FF ADDA असिस्टेंट अभी डेमो मोड में है${langNote}। टूर्नामेंट जॉइन करने के लिए Tournaments टैब खोलें, Solo/Duo/Squad चुनें और अपना Free Fire UID चेक करें। मैच से पहले My Matches में Room ID और Password मिलेगा।`;
  }
  return `FF ADDA Assistant is in Demo Mode${langNote}. To join a match, open Tournaments, pick Solo, Duo, or Squad, ensure your Free Fire UID is saved in Profile, and register. Confirmed players receive Room ID and Password inside My Matches once published.`;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    paymentMode: 'LIVE',
    timestamp: new Date().toISOString(),
  });
});

// Player AI Smart Assistant (supports English, Hindi, Bengali)
app.post('/api/ai/player', rateLimit(20), async (req: Request, res: Response) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim().slice(0, 1200);
    const language = ['English', 'Hindi', 'Bengali'].includes(req.body?.language)
      ? String(req.body.language)
      : 'English';
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
    const useDemo = Boolean(req.body?.useDemo);

    if (!prompt) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      if (useDemo) {
        res.json({
          configured: false,
          demo: true,
          reply: getAiDemoReply('player', prompt, language),
        });
        return;
      }
      res.status(503).json({
        configured: false,
        error: 'AI Assistant is not configured right now. You can continue using Demo Mode guidance.',
      });
      return;
    }

    const systemInstruction = [
      'You are the helpful FF ADDA Player Assistant.',
      `Always reply clearly and concisely in ${language}.`,
      'Help players with tournament rules, choosing Solo/Duo/Squad matches, registration steps, Room ID access, wallet/withdrawal procedures, leaderboard scoring (1 pt/kill + #1=12..#10=1), referrals, and troubleshooting.',
      'STRICT RULES: Never invent payment status, transactions, room credentials, or match results. Never claim to approve payments, issue refunds, or modify wallet balances. Clarify that paid entries and real cash prizes remain in Demo Mode until legal compliance is verified.',
    ].join(' ');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `User question: ${prompt}\n\nVerified visible platform context (read-only JSON): ${JSON.stringify(context).slice(0, 2500)}`,
      system_instruction: systemInstruction,
      store: false,
    });

    res.json({
      configured: true,
      demo: false,
      reply: interaction.output_text?.trim() || 'I could not generate a reply right now. Please try again.',
    });
  } catch (err) {
    console.error('Player AI error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'AI service encountered an error. Please try again shortly.' });
  }
});

// Require verified Admin Firebase ID token for Admin AI and Security Center routes
async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = await verifyFirebaseIdToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in again.' });
    return;
  }
  if (!isVerifiedAdminToken(token)) {
    res.status(403).json({ error: 'Admin verification required for this action.' });
    return;
  }
  (req as Request & { adminEmail?: string; adminUid?: string }).adminEmail = token.email;
  (req as Request & { adminEmail?: string; adminUid?: string }).adminUid = token.uid;
  next();
}

// Admin AI Analytics Assistant
app.post('/api/ai/admin', rateLimit(15), requireAdmin, async (req: Request, res: Response) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim().slice(0, 1500);
    const snapshot = req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : {};
    const useDemo = Boolean(req.body?.useDemo);

    if (!prompt) {
      res.status(400).json({ error: 'Please enter an analytics question.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      if (useDemo) {
        res.json({
          configured: false,
          demo: true,
          reply: getAiDemoReply('admin', prompt, 'English'),
        });
        return;
      }
      res.status(503).json({
        configured: false,
        error: 'Live AI is not configured. Switch to Demo Mode for structured checklist guidance.',
      });
      return;
    }

    const systemInstruction = [
      'You are the FF ADDA Admin Operations & Analytics Assistant.',
      'Analyze only the provided JSON metrics to summarize tournament fill rates, player activity, deposit/withdrawal queues, potential suspicious patterns, draft announcements, and tournament improvement suggestions.',
      'STRICT RULES: Never fabricate missing numbers, transactions, or balances. Never approve payments or execute financial actions.',
    ].join(' ');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Admin request: ${prompt}\n\nPlatform snapshot JSON: ${JSON.stringify(snapshot).slice(0, 4000)}`,
      system_instruction: systemInstruction,
      store: false,
    });

    res.json({
      configured: true,
      demo: false,
      reply: interaction.output_text?.trim() || 'No analytics summary returned.',
    });
  } catch (err) {
    console.error('Admin AI error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Admin AI analysis failed. Please retry.' });
  }
});

// THE FIVE CHECKS — Real Static Filesystem Scanner (Admin-only)
app.post('/api/security/scan', rateLimit(15), requireAdmin, async (req: Request, res: Response) => {
  try {
    const checkId = String(req.body?.checkId ?? '') as SecurityScanReport['checkId'];
    const validChecks: SecurityScanReport['checkId'][] = [
      'check_01',
      'check_02',
      'check_03',
      'check_04',
      'check_05',
    ];
    if (!validChecks.includes(checkId)) {
      res.status(400).json({ error: 'Invalid security check identifier.' });
      return;
    }
    const adminEmail = (req as Request & { adminEmail?: string }).adminEmail || 'admin';
    const report = runSecurityCheck(checkId, adminEmail);
    res.json({ report });
  } catch (err) {
    console.error('Security scan error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Security scan failed to complete.' });
  }
});

// AI Security Report Assistant (Admin-only)
app.post('/api/ai/security', rateLimit(15), requireAdmin, async (req: Request, res: Response) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim().slice(0, 1200);
    const report = req.body?.report && typeof req.body.report === 'object' ? req.body.report : {};
    const useDemo = Boolean(req.body?.useDemo);

    if (!prompt) {
      res.status(400).json({ error: 'Please ask a question about the security report.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      if (useDemo) {
        res.json({
          configured: false,
          demo: true,
          reply: getAiDemoReply('security', prompt, 'English'),
        });
        return;
      }
      res.status(503).json({
        configured: false,
        error: 'Live AI is not configured. Use Demo Mode to review priority guidance.',
      });
      return;
    }

    const systemInstruction = [
      'You are the FF ADDA Security Review Advisor.',
      'Explain findings from the provided redacted security audit report in plain, actionable language.',
      'Prioritize Critical and High items first, explain business impact, and give concrete remediation steps.',
      'Never ask for or invent real secrets or claim unverified certifications.',
    ].join(' ');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Admin question: ${prompt}\n\nRedacted security report JSON: ${JSON.stringify(report).slice(0, 4500)}`,
      system_instruction: systemInstruction,
      store: false,
    });

    res.json({
      configured: true,
      demo: false,
      reply: interaction.output_text?.trim() || 'No security explanation returned.',
    });
  } catch (err) {
    console.error('Security AI error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Security AI request failed. Please retry.' });
  }
});

// Unknown API route JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client in middleware mode even with hmr: false / ws: false,
    // which attempts wss://...:24678 and fails in AI Studio's proxied preview.
    // Serve a clean no-op ES module exporting the style helpers CSS modules import.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) { return url; }
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '365d',
        immutable: true,
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  // Global Express error handler — never leak stack traces or crash server on malformed JSON
  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof err.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    console.error('Server request error:', err.message);
    if (!res.headersSent) {
      res.status(status).json({ error: status === 400 ? 'Invalid request payload.' : 'Temporary server error. Please try again.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FF ADDA server listening on http://localhost:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection prevented crash:', reason instanceof Error ? reason.message : reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception prevented crash:', err.message);
});

void startServer();
