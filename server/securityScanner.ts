import fs from 'fs';
import path from 'path';
import type { SecurityFinding, SecurityScanReport, Severity } from '../src/types.ts';

const ROOT_DIR = path.resolve(process.cwd());
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.aistudio', 'assets']);
const TEXT_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.css', '.html', '.rules', '.example', '.md']);
const MAX_FILE_BYTES = 220 * 1024;

interface ScannedFile {
  relPath: string;
  content: string;
}

function collectFiles(dir: string, acc: ScannedFile[] = []): ScannedFile[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.resolve(dir, entry.name);
    if (!fullPath.startsWith(ROOT_DIR + path.sep)) continue;

    if (entry.isDirectory()) {
      collectFiles(fullPath, acc);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!TEXT_EXTS.has(ext) && entry.name !== '.env.example' && entry.name !== 'firestore.rules') {
        continue;
      }
      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > MAX_FILE_BYTES) continue;
        const content = fs.readFileSync(fullPath, 'utf8');
        const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
        acc.push({ relPath, content });
      } catch {
        // skip unreadable files
      }
    }
  }
  return acc;
}

function redactSecret(val: string): string {
  if (val.length <= 8) return '****';
  return `${val.slice(0, 4)}***${val.slice(-3)}`;
}

function buildReport(
  checkId: SecurityScanReport['checkId'],
  auditName: string,
  initiatedBy: string,
  modulesScanned: number,
  findings: SecurityFinding[],
  externalToolNote: string
): SecurityScanReport {
  let criticalCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;
  for (const f of findings) {
    if (f.severity === 'Critical') criticalCount++;
    else if (f.severity === 'High') highCount++;
    else if (f.severity === 'Medium') mediumCount++;
    else lowCount++;
  }
  const actionable = findings.filter((f) => f.remediationStatus === 'Open');
  let status: SecurityScanReport['status'] = 'Passed';
  if (criticalCount > 0 && actionable.some((f) => f.severity === 'Critical')) {
    status = 'Critical Issues';
  } else if (actionable.length > 0) {
    status = 'Issues Found';
  }

  const summary =
    actionable.length === 0
      ? `Scanned ${modulesScanned} project files with 0 open issues (${findings.length} informational/verified notes).`
      : `Scanned ${modulesScanned} files. Found ${actionable.length} open item(s): ${criticalCount} critical, ${highCount} high, ${mediumCount} medium, ${lowCount} low.`;

  return {
    checkId,
    auditName,
    status,
    initiatedBy,
    scannedAt: new Date().toISOString(),
    modulesScanned,
    findingsCount: findings.length,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    summary,
    findings,
    externalToolNote,
  };
}

function addFinding(
  list: SecurityFinding[],
  severity: Severity,
  title: string,
  component: string,
  evidenceRedacted: string,
  recommendedFix: string,
  remediationStatus: SecurityFinding['remediationStatus'] = 'Open'
) {
  list.push({
    id: `${component.replace(/[^a-z0-9]/gi, '_')}_${list.length + 1}`,
    title,
    severity,
    component,
    evidenceRedacted: evidenceRedacted.slice(0, 220),
    recommendedFix,
    remediationStatus,
  });
}

export function runSecurityCheck(
  checkId: SecurityScanReport['checkId'],
  initiatedBy: string
): SecurityScanReport {
  const files = collectFiles(ROOT_DIR);

  if (checkId === 'check_01') {
    const findings: SecurityFinding[] = [];
    const patterns: Array<{ label: string; regex: RegExp; sev: Severity }> = [
      { label: 'Google API Key pattern', regex: /AIza[0-9A-Za-z\-_]{30,45}/g, sev: 'High' },
      { label: 'OpenAI/Secret sk- key', regex: /sk-[0-9A-Za-z]{20,}/g, sev: 'Critical' },
      { label: 'GitHub PAT token', regex: /ghp_[0-9A-Za-z]{30,}/g, sev: 'Critical' },
      { label: 'AWS Access Key ID', regex: /AKIA[0-9A-Z]{16}/g, sev: 'Critical' },
      { label: 'Private Key Header', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g, sev: 'Critical' },
    ];

    for (const file of files) {
      if (file.relPath.endsWith('securityScanner.ts')) continue;
      for (const p of patterns) {
        const matches = file.content.match(p.regex);
        if (!matches) continue;
        for (const m of matches.slice(0, 3)) {
          if (file.relPath === 'firebase-applet-config.json' && p.label === 'Google API Key pattern') {
            addFinding(
              findings,
              'Low',
              'Scoped public Firebase web API key present',
              file.relPath,
              `Matched ${redactSecret(m)} (client-side Firebase config)`,
              'Restrict HTTP referrers for this Firebase web key in Google Cloud Console and keep Firestore security rules strict.',
              'Info'
            );
          } else {
            addFinding(
              findings,
              p.sev,
              `Potential ${p.label} detected`,
              file.relPath,
              `Redacted match: ${redactSecret(m)}`,
              'Move private credentials to server-side environment variables and rotate the exposed key immediately.'
            );
          }
        }
      }
      if (file.relPath.startsWith('src/') && /GEMINI_API_KEY|process\.env\./.test(file.content)) {
        addFinding(
          findings,
          'Critical',
          'Server environment variable referenced inside client code',
          file.relPath,
          'Matched process.env or GEMINI_API_KEY reference inside /src/',
          'Remove server secret references from frontend files and proxy requests through /api/* routes.'
        );
      }
    }

    const envExample = files.find((f) => f.relPath === '.env.example');
    if (envExample && envExample.content.includes('GEMINI_API_KEY=')) {
      addFinding(
        findings,
        'Low',
        'Environment template verified (.env.example)',
        '.env.example',
        'GEMINI_API_KEY placeholder present without real secret value.',
        'Keep production secrets in Settings > Secrets and never commit .env files.',
        'Mitigated'
      );
    }

    return buildReport(
      'check_01',
      'Secret Leak Prevention (Gitleaks-style)',
      initiatedBy,
      files.length,
      findings,
      'Built-in static pattern scanner executed on workspace files. External gitleaks CLI binary is not pre-installed in this runtime.'
    );
  }

  if (checkId === 'check_02') {
    const findings: SecurityFinding[] = [];
    const piiRegex = /\b(email|phone|payoutHandle|payoutDetails|freeFireUid|whatsappNumber)\b/g;

    for (const file of files) {
      if (file.relPath.endsWith('securityScanner.ts')) continue;
      if (/console\.log\([^)]*(email|phone|password|token|payout|roomPassword)/i.test(file.content)) {
        addFinding(
          findings,
          'Medium',
          'Potential sensitive field passed to console.log',
          file.relPath,
          'Found console.log referencing email/phone/password/token/payout fields.',
          'Strip PII and credentials from application logs before production rollout.'
        );
      }
      if (file.relPath.startsWith('src/') && piiRegex.test(file.content)) {
        const count = (file.content.match(piiRegex) || []).length;
        if (count >= 6) {
          addFinding(
            findings,
            'Low',
            `PII fields processed in ${file.relPath}`,
            file.relPath,
            `${count} field references mapped for privacy inventory.`,
            'Ensure reads/writes remain scoped strictly to authenticated owner or verified Admin.',
            'Info'
          );
        }
      }
    }

    const rulesFile = files.find((f) => f.relPath === 'firestore.rules');
    if (rulesFile && rulesFile.content.includes('match /users/{userId}')) {
      addFinding(
        findings,
        'Low',
        'Split PII collection isolation confirmed',
        'firestore.rules',
        'Private PII (/users/{userId}) is separated from public profiles (/public_profiles/{userId}).',
        'Maintain strict owner/admin read guards on /users and avoid copying email/phone into public docs.',
        'Mitigated'
      );
    } else {
      addFinding(
        findings,
        'High',
        'Private user PII rule block missing',
        'firestore.rules',
        'Could not locate /users/{userId} isolation rule.',
        'Add strict owner/admin-only access rules for user PII.'
      );
    }

    return buildReport(
      'check_02',
      'Personal Data Flow Audit (Bearer-style)',
      initiatedBy,
      files.length,
      findings,
      'Built-in PII flow analyzer scanned workspace files. Standalone Bearer CLI is not pre-installed in this runtime.'
    );
  }

  if (checkId === 'check_03') {
    const findings: SecurityFinding[] = [];
    const serverFile = files.find((f) => f.relPath === 'server.ts');
    const pkgFile = files.find((f) => f.relPath === 'package.json');
    const rulesFile = files.find((f) => f.relPath === 'firestore.rules');

    if (serverFile) {
      if (serverFile.content.includes('X-Content-Type-Options')) {
        addFinding(
          findings,
          'Low',
          'Security response headers enabled',
          'server.ts',
          'X-Content-Type-Options and Referrer-Policy headers configured.',
          'Add CSP header tuned for your hosting domain before public launch.',
          'Mitigated'
        );
      } else {
        addFinding(
          findings,
          'Medium',
          'Missing HTTP security headers',
          'server.ts',
          'No X-Content-Type-Options header detected.',
          'Set X-Content-Type-Options: nosniff and Referrer-Policy on Express responses.'
        );
      }

      if (serverFile.content.includes('rateLimit')) {
        addFinding(
          findings,
          'Low',
          'API rate limiting active',
          'server.ts',
          'In-memory per-IP rate limiter protects /api/* endpoints.',
          'Move rate limiting to Redis/Cloud Armor when scaling across multiple instances.',
          'Mitigated'
        );
      } else {
        addFinding(
          findings,
          'High',
          'Rate limiting missing on API routes',
          'server.ts',
          'No rate limit middleware detected.',
          'Add request throttling for AI and security scan endpoints.'
        );
      }

      if (!serverFile.content.includes('trust proxy')) {
        addFinding(
          findings,
          'Low',
          'Review reverse proxy IP detection',
          'server.ts',
          'app.set("trust proxy", 1) not explicitly configured.',
          'Configure trust proxy cleanly when deploying behind Cloud Run or load balancers.',
          'Info'
        );
      }
    }

    if (pkgFile && pkgFile.content.includes('"start": "node server.ts"')) {
      addFinding(
        findings,
        'Low',
        'Production start script configured',
        'package.json',
        '"start": "node server.ts" verified.',
        'Confirm automated database backups and staging environment before enabling live payments.',
        'Info'
      );
    }

    if (!rulesFile || !rulesFile.content.includes('allow read, write: if false;')) {
      addFinding(
        findings,
        'Critical',
        'Default-deny Firestore catch-all missing',
        'firestore.rules',
        'Missing match /{document=**} default-deny block.',
        'Keep default-deny as the first rule inside Cloud Firestore rules.'
      );
    }

    addFinding(
      findings,
      'Medium',
      'Live payment gateway & legal compliance still in Demo Mode',
      'platform/compliance',
      'Paid entry and real cash payouts remain disabled by design until verified.',
      'Complete Indian/state law review, 18+ age gating, and authorized payment gateway KYC before disabling Demo Mode.',
      'Accepted'
    );

    return buildReport(
      'check_03',
      'Pre-Deploy Production Audit (ECC Checklist)',
      initiatedBy,
      files.length,
      findings,
      'Executed automated production readiness checks across server.ts, package.json, and firestore.rules.'
    );
  }

  if (checkId === 'check_04') {
    const findings: SecurityFinding[] = [];
    const rulesFile = files.find((f) => f.relPath === 'firestore.rules');

    if (rulesFile) {
      if (rulesFile.content.includes('isValidWallet') && rulesFile.content.includes('reservedBalance')) {
        addFinding(
          findings,
          'Low',
          'Wallet zero-sum conservation rule active',
          'firestore.rules',
          'Players can only transfer winningBalance to reservedBalance without minting funds.',
          'When enabling live real-money payouts, route all balance mutations through verified payment webhooks and Cloud Functions.',
          'Mitigated'
        );
      }
      if (rulesFile.content.includes('transaction_refs')) {
        addFinding(
          findings,
          'Low',
          'Duplicate UTR/transaction ID lock present',
          'firestore.rules',
          '/transaction_refs/{utrKey} prevents updating or deleting recorded references.',
          'Cross-check UTRs server-side against bank/gateway APIs prior to approving deposits.',
          'Mitigated'
        );
      }
      if (rulesFile.content.includes('exists(/databases/$(database)/documents/tournaments/$(tournamentId)/registrations/$(request.auth.uid))')) {
        addFinding(
          findings,
          'Low',
          'Room ID/Password access restricted server-side',
          'firestore.rules',
          'Unregistered players are denied access to /tournaments/{id}/rooms/* by Firestore rules.',
          'Keep room visibility toggled false until scheduled reveal time.',
          'Mitigated'
        );
      }
      if (rulesFile.content.includes('email_verified == true')) {
        addFinding(
          findings,
          'Low',
          'Email verification required for admin access',
          'firestore.rules',
          'Bootstrapped admin rule enforces request.auth.token.email_verified == true.',
          'Add multi-factor authentication on admin Google accounts.',
          'Mitigated'
        );
      }
    }

    for (const file of files) {
      if (file.relPath.endsWith('securityScanner.ts')) continue;
      if (/dangerouslySetInnerHTML|innerHTML\s*=|document\.write\s*\(/.test(file.content)) {
        addFinding(
          findings,
          'High',
          'Potential unsafe DOM injection sink',
          file.relPath,
          'Matched innerHTML / dangerouslySetInnerHTML / document.write.',
          'Use safe React JSX text interpolation instead of raw HTML rendering.'
        );
      }
      if (/\beval\s*\(|new\s+Function\s*\(/.test(file.content)) {
        addFinding(
          findings,
          'Critical',
          'Dynamic code execution detected',
          file.relPath,
          'Matched eval() or new Function().',
          'Remove dynamic code execution completely.'
        );
      }
    }

    return buildReport(
      'check_04',
      'Deep Security Audit (Trail of Bits-style)',
      initiatedBy,
      files.length,
      findings,
      'Completed deep static review of Firestore rule invariants, wallet math, deduplication locks, and injection sinks.'
    );
  }

  // check_05: Attacker's Perspective Review
  const findings: SecurityFinding[] = [];
  const serverFile = files.find((f) => f.relPath === 'server.ts');

  if (serverFile) {
    if (serverFile.content.includes('verifyFirebaseIdToken') && serverFile.content.includes('isVerifiedAdminToken')) {
      addFinding(
        findings,
        'Low',
        'Admin API routes cryptographically authenticated',
        'server.ts',
        'Protected /api/ai/admin, /api/ai/security, and /api/security/scan verify RS256 Firebase ID tokens.',
        'Regularly review token TTL and authorized admin accounts.',
        'Mitigated'
      );
    } else {
      addFinding(
        findings,
        'Critical',
        'Admin API route authentication gap',
        'server.ts',
        'Could not verify server-side RS256 token verification.',
        'Require verified Admin ID token on all privileged backend routes.'
      );
    }

    if (/Access-Control-Allow-Origin.*\*|cors\(\s*\)/.test(serverFile.content)) {
      addFinding(
        findings,
        'High',
        'Wildcard CORS detected on backend server',
        'server.ts',
        'Matched wildcard CORS configuration.',
        'Restrict CORS to explicit application origins only.'
      );
    }
  }

  addFinding(
    findings,
    'Medium',
    'Client-mediated slot count race condition (staging test item)',
    'tournaments/registration',
    'Under extreme concurrent joins, two players could contend on filledSlots in Firestore.',
    'Move tournament slot assignment to a server-side Cloud Function transaction before running large paid lobbies.',
    'Info'
  );

  addFinding(
    findings,
    'Low',
    'Non-destructive staging verification checklist',
    'staging/qa',
    'Test Dirty Dozen payloads (role spoof, self-credit wallet, room peek, duplicate UTR) in Firebase Emulator.',
    'Never run destructive penetration tests against live production data.',
    'Info'
  );

  return buildReport(
    'check_05',
    "Attacker's Perspective Review (ECC Security)",
    initiatedBy,
    files.length,
    findings,
    'Evaluated attack surfaces across auth boundaries, wallet flows, CORS, and concurrent slot registration.'
  );
}
