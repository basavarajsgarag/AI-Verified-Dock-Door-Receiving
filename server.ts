import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { splitEvaluationDatasetGrouped } from './src/engine/evaluationDataset.ts';
import {
  buildCalibratedResultFromModelSignals,
  fitOptimalTemperature,
  validateProbabilityMap,
} from './src/engine/aiCalibration.ts';
import type { AiConditionStatus, AuthUser, UserRole } from './src/types/receiving.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const VALID_ROLES: UserRole[] = ['Operator', 'Manager', 'Admin'];
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredAuthUser extends AuthUser {
  passwordHash: string;
  createdAt: string;
}

interface TokenPayload {
  sub: string;
  username: string;
  displayName: string;
  role: UserRole;
  jti: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  authTokenJti?: string;
}

function getAuthSecret(): Buffer {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return Buffer.from(configured, 'utf8');
  }
  if (!globalThis.__apertureEphemeralAuthSecret) {
    globalThis.__apertureEphemeralAuthSecret = crypto.randomBytes(32);
  }
  return globalThis.__apertureEphemeralAuthSecret;
}

declare global {
  // eslint-disable-next-line no-var
  var __apertureEphemeralAuthSecret: Buffer | undefined;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signAuthToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifyAuthToken(
  token: string,
  revokedTokens: Set<string>
): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', getAuthSecret())
      .update(encodedPayload)
      .digest();
    const providedBuf = Buffer.from(providedSig, 'base64url');
    if (expectedSig.length !== providedBuf.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedBuf)) return null;

    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!payload.sub || !payload.role || !VALID_ROLES.includes(payload.role)) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    if (revokedTokens.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function sanitizePublicUser(u: StoredAuthUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function resolveSafeStorePath(customPath?: string): string {
  const defaultDir = path.resolve(__dirname, 'data');
  if (!customPath) {
    fs.mkdirSync(defaultDir, { recursive: true });
    return path.join(defaultDir, 'auth-users.json');
  }
  const resolved = path.resolve(customPath);
  const parent = path.dirname(resolved);
  fs.mkdirSync(parent, { recursive: true });
  return resolved;
}

function loadUsersStore(storePath: string): StoredAuthUser[] {
  try {
    if (!fs.existsSync(storePath)) return [];
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAuthUser[]) : [];
  } catch {
    return [];
  }
}

function saveUsersStore(storePath: string, users: StoredAuthUser[]): void {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(users, null, 2), 'utf8');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets to run AI visual verification.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface AiVerifyRequestBody {
  imageBase64?: string;
  mimeType?: string;
  fileName?: string;
  asnNumber?: string;
  expectedCartonCount?: number;
  dockDoor?: string;
  inspectionFocus?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function normalizeAiConditionStatus(raw: unknown): AiConditionStatus {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (
    s === 'Pass' ||
    s === 'Attention Required' ||
    s === 'Damage / Exception Detected' ||
    s === 'Unclear Image'
  ) {
    return s;
  }
  if (s.toLowerCase().includes('damage') || s.toLowerCase().includes('exception')) {
    return 'Damage / Exception Detected';
  }
  if (s.toLowerCase().includes('unclear')) {
    return 'Unclear Image';
  }
  if (s.toLowerCase().includes('attention')) {
    return 'Attention Required';
  }
  return 'Attention Required';
}

function extractLogprobMetrics(response: unknown): {
  avgLogprob?: number;
  topLogprobsGap?: number;
} {
  try {
    const candidate = (
      response as {
        candidates?: Array<{
          avgLogprobs?: number;
          logprobsResult?: {
            chosenCandidates?: Array<{ logProbability?: number }>;
            topCandidates?: Array<{
              candidates?: Array<{ logProbability?: number }>;
            }>;
          };
        }>;
      }
    )?.candidates?.[0];

    if (!candidate) return {};

    let avgLogprob =
      typeof candidate.avgLogprobs === 'number' && Number.isFinite(candidate.avgLogprobs)
        ? candidate.avgLogprobs
        : undefined;

    const chosen = candidate.logprobsResult?.chosenCandidates;
    if (avgLogprob === undefined && Array.isArray(chosen) && chosen.length > 0) {
      const vals = chosen
        .map((c) => c.logProbability)
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (vals.length > 0) {
        avgLogprob = vals.reduce((a, b) => a + b, 0) / vals.length;
      }
    }

    let topLogprobsGap: number | undefined;
    const topGroups = candidate.logprobsResult?.topCandidates;
    if (Array.isArray(topGroups) && topGroups.length > 0) {
      const gaps: number[] = [];
      for (const grp of topGroups) {
        const list = grp.candidates;
        if (
          Array.isArray(list) &&
          list.length >= 2 &&
          typeof list[0]?.logProbability === 'number' &&
          typeof list[1]?.logProbability === 'number'
        ) {
          gaps.push(Math.max(0, list[0].logProbability - list[1].logProbability));
        }
      }
      if (gaps.length > 0) {
        topLogprobsGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      }
    }

    return { avgLogprob, topLogprobsGap };
  } catch {
    return {};
  }
}

export interface CreateAppOptions {
  attachVite?: boolean;
  authStorePath?: string;
}

export async function createApp(options: CreateAppOptions = {}) {
  const { attachVite = !isProduction, authStorePath } = options;
  const resolvedStorePath = resolveSafeStorePath(authStorePath);
  const revokedTokens = new Set<string>();

  const { calibrationSplit } = splitEvaluationDatasetGrouped();
  const calibrationFit = fitOptimalTemperature(
    calibrationSplit.map((s) => ({
      rawLogits: s.rawLogits,
      actualLabel: s.actualLabel,
    }))
  );

  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const requireAuth = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'Authentication required. Sign in first.' });
      return;
    }
    const payload = verifyAuthToken(match[1].trim(), revokedTokens);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    req.authUser = {
      id: payload.sub,
      username: payload.username,
      displayName: payload.displayName,
      role: payload.role,
    };
    req.authTokenJti = payload.jti;
    next();
  };

  const requireRole =
    (allowedRoles: UserRole[]) =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (!req.authUser || !allowedRoles.includes(req.authUser.role)) {
        res.status(403).json({
          error: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}.`,
        });
        return;
      }
      next();
    };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'aperture-wms-receiving',
      aiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      ),
      calibrationTemperature: calibrationFit.temperature,
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    const users = loadUsersStore(resolvedStorePath);
    const hasAdminUser = users.some((u) => u.role === 'Admin');
    const envPasscodeSet = Boolean(getEnvAdminPasscode());
    res.json({
      needsInitialSetup: !envPasscodeSet && !hasAdminUser,
      envAdminPasscodeConfigured: envPasscodeSet,
      userCount: users.length,
    });
  });

  app.post('/api/auth/bootstrap', (req, res) => {
    const users = loadUsersStore(resolvedStorePath);
    const hasAdminUser = users.some((u) => u.role === 'Admin');
    if (getEnvAdminPasscode() || hasAdminUser) {
      res.status(403).json({
        error:
          'Workspace administrator setup is already completed. Sign in with your credentials.',
      });
      return;
    }

    const body = (req.body || {}) as {
      username?: string;
      displayName?: string;
      password?: string;
    };
    const username = (body.username || 'admin').trim().toLowerCase();
    const displayName = (body.displayName || 'Workspace Administrator').trim();
    const password = body.password || '';

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username must be 3-32 lowercase letters, numbers, or ._- characters.',
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({
        error: 'Administrator password must be at least 8 characters.',
      });
      return;
    }

    const adminUser: StoredAuthUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName: displayName || username,
      role: 'Admin',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    saveUsersStore(resolvedStorePath, [adminUser, ...users]);
    const publicUser = sanitizePublicUser(adminUser);
    const token = signAuthToken(publicUser);
    res.status(201).json({ user: publicUser, token });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body || {}) as { username?: string; password?: string };
    const username = (body.username || '').trim().toLowerCase();
    const password = body.password || '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    const users = loadUsersStore(resolvedStorePath);

    // Configured ADMIN_PASSCODE overrides any fallback admin password
    if (envPasscode && username === 'admin') {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const existingAdmin = users.find((u) => u.username === 'admin');
        const adminPublic: AuthUser = existingAdmin
          ? sanitizePublicUser(existingAdmin)
          : {
              id: 'usr-env-admin',
              username: 'admin',
              displayName: 'Workspace Administrator',
              role: 'Admin',
            };
        const token = signAuthToken(adminPublic);
        res.json({ user: adminPublic, token });
        return;
      }
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const matched = users.find((u) => u.username.toLowerCase() === username);
    if (!matched || !verifyPassword(password, matched.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const publicUser = sanitizePublicUser(matched);
    const token = signAuthToken(publicUser);
    res.json({ user: publicUser, token });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenJti) {
      revokedTokens.add(req.authTokenJti);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.get(
    '/api/auth/users',
    requireAuth,
    requireRole(['Admin']),
    (_req: AuthenticatedRequest, res) => {
      const users = loadUsersStore(resolvedStorePath).map(sanitizePublicUser);
      res.json({ users });
    }
  );

  app.post(
    '/api/auth/users',
    requireAuth,
    requireRole(['Admin']),
    (req: AuthenticatedRequest, res) => {
      const body = (req.body || {}) as {
        username?: string;
        displayName?: string;
        role?: UserRole;
        password?: string;
      };
      const username = (body.username || '').trim().toLowerCase();
      const displayName = (body.displayName || '').trim();
      const role = body.role;
      const password = body.password || '';

      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        res.status(400).json({
          error: 'Username must be 3-32 lowercase letters, numbers, or ._- characters.',
        });
        return;
      }
      if (!displayName) {
        res.status(400).json({ error: 'Display name is required.' });
        return;
      }
      if (!role || !VALID_ROLES.includes(role)) {
        res.status(400).json({
          error: 'Role must be Operator, Manager, or Admin.',
        });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({
          error: 'Password must be at least 8 characters.',
        });
        return;
      }

      const users = loadUsersStore(resolvedStorePath);
      if (users.some((u) => u.username.toLowerCase() === username)) {
        res.status(409).json({ error: `Username "${username}" already exists.` });
        return;
      }

      const created: StoredAuthUser = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        username,
        displayName,
        role,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      saveUsersStore(resolvedStorePath, [...users, created]);
      res.status(201).json({ user: sanitizePublicUser(created) });
    }
  );

  app.delete(
    '/api/auth/users/:id',
    requireAuth,
    requireRole(['Admin']),
    (req: AuthenticatedRequest, res) => {
      const targetId = req.params.id;
      if (req.authUser?.id === targetId) {
        res.status(400).json({ error: 'You cannot delete your currently signed-in Admin account.' });
        return;
      }
      const users = loadUsersStore(resolvedStorePath);
      const target = users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const remainingAdmins = users.filter((u) => u.role === 'Admin' && u.id !== targetId);
      if (target.role === 'Admin' && remainingAdmins.length === 0 && !getEnvAdminPasscode()) {
        res.status(400).json({ error: 'Cannot remove the last Admin account.' });
        return;
      }
      saveUsersStore(
        resolvedStorePath,
        users.filter((u) => u.id !== targetId)
      );
      res.json({ ok: true });
    }
  );

  app.post('/api/ai-verify', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as AiVerifyRequestBody;
      const rawBase64 = (body.imageBase64 || '').trim();
      const mimeType = (body.mimeType || 'image/jpeg').trim().toLowerCase();

      if (!rawBase64) {
        res.status(400).json({ error: 'An image file is required for AI visual verification.' });
        return;
      }

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: `Unsupported image format "${mimeType}". Upload a PNG, JPEG, or WebP image.`,
        });
        return;
      }

      const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
      const base64Data = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

      const ai = getGeminiClient();

      const contextLines: string[] = [];
      if (body.asnNumber) {
        contextLines.push(`Active ASN: ${body.asnNumber}`);
      }
      if (typeof body.expectedCartonCount === 'number' && body.expectedCartonCount > 0) {
        contextLines.push(`Expected cartons on ASN: ${body.expectedCartonCount}`);
      }
      if (body.dockDoor) {
        contextLines.push(`Dock Door: ${body.dockDoor}`);
      }
      if (body.inspectionFocus?.trim()) {
        contextLines.push(`Operator inspection focus: ${body.inspectionFocus.trim()}`);
      }

      const prompt = [
        'Analyze this warehouse receiving / dock-door / pallet / carton image objectively.',
        'Only report observations directly visible in the image. Do not invent RFID EPC reads, hidden cartons, or unread barcodes.',
        'If cartons are stacked or partially occluded, estimate only the visible count and note occlusion clearly.',
        'Assess physical packaging integrity (crushing, tears, moisture stains, open flaps, unstable wrap), visible shipping labels or barcodes, and safety/receiving readiness.',
        contextLines.length > 0 ? `Receiving Context:\n${contextLines.join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const requestContents = {
        parts: [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: base64Data,
            },
          },
          { text: prompt },
        ],
      };

      const baseSchemaConfig = {
        systemInstruction:
          'You are a warehouse receiving quality-control vision analyzer. Provide accurate, conservative, evidence-based visual inspection findings from the uploaded image without fabricating unseen details.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description:
                'Concise 2-3 sentence summary of what is visible in the image and overall condition.',
            },
            conditionStatus: {
              type: Type.STRING,
              description:
                'One of: Pass, Attention Required, Damage / Exception Detected, Unclear Image',
            },
            visibleCartonEstimate: {
              type: Type.INTEGER,
              description:
                'Number of distinct cartons/boxes clearly visible in the image (0 if none visible).',
            },
            palletWrapStatus: {
              type: Type.STRING,
              description:
                'Assessment of stretch wrap / strapping / load stability (e.g., Intact, Loose / Torn, Not Applicable).',
            },
            visibleIdentifiers: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'Readable text identifiers, shipping label codes, SKU numbers, or barcode text clearly legible in the image.',
            },
            decisionReasons: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Factual visual evidence reasons supporting conditionStatus.',
            },
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: {
                    type: Type.STRING,
                    description:
                      'Category such as Packaging Integrity, Label Visibility, Load Stability, Count Visibility, or Safety.',
                  },
                  observation: {
                    type: Type.STRING,
                    description: 'Specific factual observation from the image.',
                  },
                  severity: {
                    type: Type.STRING,
                    description: 'One of: Info, Warning, Critical',
                  },
                  supportingSignal: {
                    type: Type.STRING,
                    description: 'Visible cue or region in image backing this finding.',
                  },
                },
              },
            },
            recommendedActions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Practical next steps for the receiving operator.',
            },
          },
        },
      };

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: requestContents,
          config: {
            ...baseSchemaConfig,
            responseLogprobs: true,
            logprobs: 4,
          },
        });
      } catch (logprobErr) {
        const msg = logprobErr instanceof Error ? logprobErr.message : '';
        if (msg.toLowerCase().includes('logprob')) {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: requestContents,
            config: baseSchemaConfig,
          });
        } else {
          throw logprobErr;
        }
      }

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'The vision model returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        summary?: string;
        conditionStatus?: unknown;
        visibleCartonEstimate?: number;
        palletWrapStatus?: string;
        visibleIdentifiers?: string[];
        decisionReasons?: string[];
        findings?: Array<{
          category?: string;
          observation?: string;
          severity?: string;
          supportingSignal?: string;
        }>;
        recommendedActions?: string[];
      };

      const conditionStatus = normalizeAiConditionStatus(parsed.conditionStatus);
      const visibleCartonEstimate =
        typeof parsed.visibleCartonEstimate === 'number' &&
        Number.isFinite(parsed.visibleCartonEstimate)
          ? Math.max(0, Math.round(parsed.visibleCartonEstimate))
          : 0;
      const palletWrapStatus =
        typeof parsed.palletWrapStatus === 'string' && parsed.palletWrapStatus.trim()
          ? parsed.palletWrapStatus.trim()
          : 'Not Applicable';
      const visibleIdentifiers = Array.isArray(parsed.visibleIdentifiers)
        ? parsed.visibleIdentifiers.filter((v): v is string => typeof v === 'string')
        : [];
      const normalizedFindings = Array.isArray(parsed.findings)
        ? parsed.findings.map((f) => {
            const sev =
              f.severity === 'Critical' || f.severity === 'Warning' ? f.severity : 'Info';
            return {
              category: f.category || 'Visual Inspection',
              observation: f.observation || '',
              severity: sev as 'Info' | 'Warning' | 'Critical',
              supportingSignal: f.supportingSignal || 'Direct visual observation',
            };
          })
        : [];

      const { avgLogprob, topLogprobsGap } = extractLogprobMetrics(response);

      const calibrated = buildCalibratedResultFromModelSignals({
        conditionStatus,
        avgLogprob,
        topLogprobsGap,
        visibleCartonEstimate,
        expectedCartonCount: body.expectedCartonCount,
        palletWrapStatus,
        visibleIdentifiersCount: visibleIdentifiers.length,
        findings: normalizedFindings,
        temperature: calibrationFit.temperature,
      });

      const probCheck = validateProbabilityMap(calibrated.calibratedProbabilities);
      if (!probCheck.valid) {
        res.status(500).json({
          error: `Probability validation failed: ${probCheck.errors.join(' ')}`,
        });
        return;
      }

      const rawConfidencePct = Math.round(calibrated.rawConfidence * 100);
      const calibratedConfidencePct = Math.round(calibrated.calibratedConfidence * 100);

      const supportingEvidence: string[] = [
        `Visible cartons detected: ${visibleCartonEstimate}${
          typeof body.expectedCartonCount === 'number' && body.expectedCartonCount > 0
            ? ` vs ${body.expectedCartonCount} expected on ASN`
            : ''
        }`,
        `Pallet wrap / stability: ${palletWrapStatus}`,
        `Readable identifiers: ${
          visibleIdentifiers.length > 0 ? visibleIdentifiers.join(', ') : 'None legible'
        }`,
        `Probability source: ${calibrated.confidenceSource} (T = ${calibrationFit.temperature})`,
      ];

      const decisionReasons =
        Array.isArray(parsed.decisionReasons) && parsed.decisionReasons.length > 0
          ? parsed.decisionReasons.filter((v): v is string => typeof v === 'string')
          : normalizedFindings.map((f) => `${f.category}: ${f.observation}`).filter(Boolean);

      res.json({
        model: 'gemini-4-hydrogen',
        analyzedAt: new Date().toISOString(),
        fileName: body.fileName || 'uploaded-image',
        summary: parsed.summary || 'Visual inspection completed.',
        conditionStatus: calibrated.abstained ? conditionStatus : calibrated.predictedClass,
        rawConfidencePct,
        calibratedConfidencePct,
        overallConfidencePct: calibratedConfidencePct,
        confidenceCategory: calibrated.confidenceCategory,
        confidenceSource: calibrated.confidenceSource,
        calibrationTemperature: calibrationFit.temperature,
        classProbabilities: calibrated.calibratedProbabilities,
        abstained: calibrated.abstained,
        abstentionReason: calibrated.abstentionReason,
        visibleCartonEstimate,
        palletWrapStatus,
        visibleIdentifiers,
        supportingEvidence,
        decisionReasons,
        findings: normalizedFindings,
        recommendedActions: Array.isArray(parsed.recommendedActions)
          ? parsed.recommendedActions.filter((v): v is string => typeof v === 'string')
          : [],
        telemetryMetrics: {
          avgLogprob:
            avgLogprob !== undefined ? Number(avgLogprob.toFixed(4)) : undefined,
          margin: Number(calibrated.margin.toFixed(4)),
          entropy: calibrated.entropy,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'AI visual verification failed.';
      const statusCode =
        message.includes('GEMINI_API_KEY')
          ? 503
          : message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  if (attachVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  return app;
}

const isDirectEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  createApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Aperture WMS Receiving server listening on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
