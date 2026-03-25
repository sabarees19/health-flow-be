# Backend Implementation Guide
## Health & Wellness Subscription Onboarding Flow

---

## Tech Stack

| Layer | Choice | Rationale |
|---|---|---|
| Runtime | Node.js 20 + TypeScript | Shared types with frontend, async I/O |
| Framework | Express.js | Lightweight, middleware-friendly |
| ORM | Drizzle ORM | Type-safe, SQL-first, zero-overhead DB access |
| Database | PostgreSQL | Relational integrity for user + screening + plan data |
| Validation | Zod | Runtime schema validation matching frontend schemas |
| Auth | JWT (stateless) | Session-free; tokens carry `userId` for progress resumption |

| Dev Infra | Docker + Tilt | Containerised local dev with real-time code sync |

---

## Project Structure

```
health-flow-be/
├── src/
│   ├── routes/
│   │   └── onboarding.ts
│   ├── controllers/
│   │   └── onboardingController.ts
│   ├── services/
│   │   ├── onboardingService.ts
│   │   └── eligibilityService.ts
│   ├── middleware/
│   │   ├── validate.ts
│   │   └── errorHandler.ts
│   ├── schemas/
│   │   └── onboardingSchemas.ts
│   ├── db/
│   │   ├── index.ts          # Drizzle client
│   │   ├── schema.ts         # Table + enum definitions
│   │   └── migrations/       # Generated SQL migrations
│   └── app.ts
├── tests/
│   └── onboarding.test.ts
├── Dockerfile
├── docker-compose.yml
├── Tiltfile
├── drizzle.config.ts
└── package.json
```

---

## Database Schema (Drizzle ORM)

### `src/db/schema.ts`

```ts
import {
  pgTable,
  pgEnum,
  text,
  integer,
  boolean,
  uuid,
  timestamp,
} from 'drizzle-orm/pg-core';

export const statusEnum = pgEnum('status', ['IN_PROGRESS', 'INELIGIBLE', 'SUBMITTED']);

export const onboardingSessions = pgTable('onboarding_sessions', {
  id:                 uuid('id').defaultRandom().primaryKey(),
  createdAt:          timestamp('created_at').defaultNow().notNull(),
  updatedAt:          timestamp('updated_at').defaultNow().notNull(),

  // Step 1
  name:               text('name'),
  email:              text('email').unique(),
  age:                integer('age'),
  country:            text('country'),

  // Step 2
  conditions:         text('conditions').array(),
  diabetesControlled: boolean('diabetes_controlled'),
  recentCardiacEvent: boolean('recent_cardiac_event'),
  isEligible:         boolean('is_eligible'),

  // Step 3
  plan:               text('plan'),

  // Flow state
  currentStep:        integer('current_step').default(1).notNull(),
  status:             statusEnum('status').default('IN_PROGRESS').notNull(),
});

export type OnboardingSession = typeof onboardingSessions.$inferSelect;
export type NewOnboardingSession = typeof onboardingSessions.$inferInsert;
```

### `src/db/index.ts`

```ts
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool, { schema });
```

### `drizzle.config.ts`

```ts
import type { Config } from 'drizzle-kit';

export default {
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  driver: 'pg',
  dbCredentials: {
    connectionString: process.env.DATABASE_URL!,
  },
} satisfies Config;
```

Run migrations:
```bash
npx drizzle-kit generate:pg   # generate SQL
npx drizzle-kit migrate       # apply to DB
```

---

## Validation Schemas (Zod)

```ts
// src/schemas/onboardingSchemas.ts
import { z } from 'zod';

export const basicInfoSchema = z.object({
  name:    z.string().min(2),
  email:   z.string().email(),
  age:     z.number().int().min(18),
  country: z.string().min(1),
});

const Condition = z.enum([
  'Diabetes',
  'High Blood Pressure',
  'Sleep Apnea',
  'Heart Disease',
  'None of the above',
]);

export const screeningSchema = z.object({
  conditions:          z.array(Condition).min(1),
  diabetesControlled:  z.boolean().nullable(),
  recentCardiacEvent:  z.boolean().nullable(),
});

export const planSchema = z.object({
  plan: z.enum(['monthly', 'quarterly', 'annual']),
});
```

---

## Eligibility Service

All eligibility logic lives in one pure service — no business logic in controllers or routes:

```ts
// src/services/eligibilityService.ts

type Condition = 'Diabetes' | 'High Blood Pressure' | 'Sleep Apnea' | 'Heart Disease' | 'None of the above';

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
}

export function evaluateEligibility(
  conditions: Condition[],
  diabetesControlled: boolean | null,
  recentCardiacEvent: boolean | null
): EligibilityResult {
  if (conditions.includes('Diabetes') && diabetesControlled === false) {
    return { eligible: false, reason: 'Uncontrolled diabetes' };
  }

  if (conditions.includes('Heart Disease') && recentCardiacEvent === true) {
    return { eligible: false, reason: 'Cardiac event within last 12 months' };
  }

  const comboConditions: Condition[] = ['Diabetes', 'High Blood Pressure', 'Sleep Apnea'];
  if (comboConditions.every((c) => conditions.includes(c))) {
    return { eligible: false, reason: 'Combination of Diabetes, High Blood Pressure, and Sleep Apnea' };
  }

  return { eligible: true };
}
```

---

## Onboarding Service (DB layer)

```ts
// src/services/onboardingService.ts
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { onboardingSessions } from '../db/schema';
import { evaluateEligibility } from './eligibilityService';

export const onboardingService = {
  // Step 1 — Create or update session
  async saveBasicInfo(data: { name: string; email: string; age: number; country: string }) {
    const [session] = await db
      .insert(onboardingSessions)
      .values({ ...data, currentStep: 2 })
      .onConflictDoUpdate({
        target: onboardingSessions.email,
        set: { ...data, currentStep: 2, updatedAt: new Date() },
      })
      .returning();
    return session;
  },

  // Step 2 — Save screening and evaluate eligibility
  async saveScreening(
    userId: string,
    conditions: string[],
    diabetesControlled: boolean | null,
    recentCardiacEvent: boolean | null
  ) {
    const result = evaluateEligibility(conditions as any, diabetesControlled, recentCardiacEvent);

    const [session] = await db
      .update(onboardingSessions)
      .set({
        conditions,
        diabetesControlled,
        recentCardiacEvent,
        isEligible:  result.eligible,
        currentStep: result.eligible ? 3 : 2,
        status:      result.eligible ? 'IN_PROGRESS' : 'INELIGIBLE',
        updatedAt:   new Date(),
      })
      .where(eq(onboardingSessions.id, userId))
      .returning();
    return session;
  },

  // Step 3 — Save plan
  async savePlan(userId: string, plan: string) {
    const [session] = await db
      .update(onboardingSessions)
      .set({ plan, currentStep: 4, updatedAt: new Date() })
      .where(eq(onboardingSessions.id, userId))
      .returning();
    return session;
  },

  // Step 4 — Final submission
  async submit(userId: string) {
    const session = await db.query.onboardingSessions.findFirst({
      where: eq(onboardingSessions.id, userId),
    });
    if (!session) throw new Error('Session not found');
    if (!session.isEligible) throw new Error('User is not eligible');
    if (!session.plan) throw new Error('No plan selected');

    const [updated] = await db
      .update(onboardingSessions)
      .set({ status: 'SUBMITTED', currentStep: 4, updatedAt: new Date() })
      .where(eq(onboardingSessions.id, userId))
      .returning();
    return updated;
  },

  // Resume — Get progress for session hydration
  async getProgress(userId: string) {
    const session = await db.query.onboardingSessions.findFirst({
      where: eq(onboardingSessions.id, userId),
    });
    if (!session) throw new Error('Session not found');
    return session;
  },
};
```

---

## Controller

```ts
// src/controllers/onboardingController.ts
import { Request, Response, NextFunction } from 'express';
import { onboardingService } from '../services/onboardingService';

export const onboardingController = {
  async postBasicInfo(req: Request, res: Response, next: NextFunction) {
    try {
      const session = await onboardingService.saveBasicInfo(req.body);
      res.status(201).json({ userId: session.id, currentStep: session.currentStep });
    } catch (err) { next(err); }
  },

  async postScreening(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = req.params;
      const { conditions, diabetesControlled, recentCardiacEvent } = req.body;
      const session = await onboardingService.saveScreening(userId, conditions, diabetesControlled, recentCardiacEvent);
      res.json({ isEligible: session.isEligible, status: session.status, currentStep: session.currentStep });
    } catch (err) { next(err); }
  },

  async postPlan(req: Request, res: Response, next: NextFunction) {
    try {
      const session = await onboardingService.savePlan(req.params.userId, req.body.plan);
      res.json({ currentStep: session.currentStep });
    } catch (err) { next(err); }
  },

  async submit(req: Request, res: Response, next: NextFunction) {
    try {
      const session = await onboardingService.submit(req.params.userId);
      res.json({ status: session.status, message: 'Subscription confirmed', plan: session.plan });
    } catch (err) { next(err); }
  },

  async getProgress(req: Request, res: Response, next: NextFunction) {
    try {
      const session = await onboardingService.getProgress(req.params.userId);
      res.json(session);
    } catch (err) { next(err); }
  },
};
```

---

## Routes

```ts
// src/routes/onboarding.ts
import { Router } from 'express';
import { onboardingController } from '../controllers/onboardingController';
import { validate } from '../middleware/validate';
import { basicInfoSchema, screeningSchema, planSchema } from '../schemas/onboardingSchemas';

const router = Router();

router.post('/basic-info',          validate(basicInfoSchema), onboardingController.postBasicInfo);
router.post('/:userId/screening',   validate(screeningSchema), onboardingController.postScreening);
router.post('/:userId/plan',        validate(planSchema),      onboardingController.postPlan);
router.post('/:userId/submit',                                 onboardingController.submit);
router.get('/:userId/progress',                                onboardingController.getProgress);

export default router;
```

---

## Validation Middleware

```ts
// src/middleware/validate.ts
import { ZodSchema } from 'zod';
import { Request, Response, NextFunction } from 'express';

export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.flatten().fieldErrors,
      });
    }
    req.body = result.data;
    next();
  };
}
```

---

## Error Handler

```ts
// src/middleware/errorHandler.ts
import { Request, Response, NextFunction } from 'express';

export function errorHandler(err: Error & { code?: string }, req: Request, res: Response, _next: NextFunction) {
  console.error(err);

  if (err.message === 'User is not eligible') {
    return res.status(403).json({ error: err.message });
  }
  if (err.message === 'Session not found') {
    return res.status(404).json({ error: 'Session not found' });
  }

  res.status(500).json({ error: 'Internal server error' });
}
```

---

## Docker Setup

### `Dockerfile`

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Copy source
COPY . .

# Development stage — ts-node-dev for hot reload inside container
FROM base AS development
RUN npm install -g ts-node-dev
CMD ["ts-node-dev", "--respawn", "--transpile-only", "--watch", "src", "src/app.ts"]

# Production stage
FROM base AS production
RUN npm run build
CMD ["node", "dist/app.js"]
```

### `docker-compose.yml`

```yaml
version: '3.9'

services:
  api:
    build:
      context: .
      target: development          # uses the hot-reload stage
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://postgres:postgres@db:5432/wellness_db
      JWT_SECRET: dev-secret
      NODE_ENV: development
    volumes:
      - .:/app                     # mounts host source → real-time code sync
      - /app/node_modules          # anonymous volume keeps container node_modules
    depends_on:
      db:
        condition: service_healthy

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: wellness_db
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  pgdata:
```

---

## Tiltfile

The Tiltfile drives local development via [Tilt](https://tilt.dev). It watches source files and syncs changes into the running container without rebuilding the image — giving sub-second feedback.

```python
# Tiltfile

# ── Docker image ────────────────────────────────────────────────────────────
docker_build(
    'health-flow-api',
    '.',
    dockerfile='Dockerfile',
    target='development',
    # Live update: sync changed source files into the container instantly
    live_update=[
        sync('.', '/app'),
        # After a sync, re-run ts-node-dev won't be needed because
        # ts-node-dev --watch already picks up the changes inside /app.
        # For package.json changes we trigger a full restart:
        run('npm ci', trigger=['package.json', 'package-lock.json']),
    ],
)

# ── Kubernetes / docker-compose resource ────────────────────────────────────
# If using docker-compose as cluster backend:
docker_compose('docker-compose.yml')

# Expose the API resource with a named port forward for easy access
dc_resource('api',  port_forwards='3000:3000', labels=['backend'])
dc_resource('db',   port_forwards='5432:5432', labels=['database'])

# ── Run DB migrations after the DB is healthy ────────────────────────────────
local_resource(
    'drizzle-migrate',
    cmd='docker compose exec api npx drizzle-kit migrate',
    deps=['src/db/migrations'],
    resource_deps=['db'],
    labels=['database'],
)
```

> **How live-update works:**
> `sync('.', '/app')` copies changed files from your host into the running container's `/app` directory. `ts-node-dev --watch src` inside the container detects the change and restarts the TypeScript process — no image rebuild required.

---

## API Endpoints Summary

| Method | Path | Description | Request Body |
|---|---|---|---|
| `POST` | `/api/v1/onboarding/basic-info` | Create/update session | `name, email, age, country` |
| `POST` | `/api/v1/onboarding/:userId/screening` | Save screening + eligibility check | `conditions[], diabetesControlled, recentCardiacEvent` |
| `POST` | `/api/v1/onboarding/:userId/plan` | Save selected plan | `plan` |
| `POST` | `/api/v1/onboarding/:userId/submit` | Finalize subscription | — |
| `GET` | `/api/v1/onboarding/:userId/progress` | Fetch current session state | — |

---

## Response Shapes

### POST `/basic-info` → 201
```json
{ "userId": "uuid", "currentStep": 2 }
```

### POST `/:userId/screening` → 200
```json
{
  "isEligible": false,
  "status": "INELIGIBLE",
  "currentStep": 2
}
```

### POST `/:userId/submit` → 200
```json
{
  "status": "SUBMITTED",
  "message": "Subscription confirmed",
  "plan": "annual"
}
```

### Validation Error → 400
```json
{
  "error": "Validation failed",
  "details": { "age": ["Number must be greater than or equal to 18"] }
}
```



## Environment Variables

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/wellness_db
JWT_SECRET=your-secret-key
PORT=3000
NODE_ENV=development
```

---

## Key Dependencies

```json
{
  "dependencies": {
    "drizzle-orm": "^0.30.0",
    "pg": "^8.11.0",
    "express": "^4.18.0",
    "zod": "^3.22.0",
    "jsonwebtoken": "^9.0.0"
  },
  "devDependencies": {
    "drizzle-kit": "^0.20.0",
    "@types/pg": "^8.11.0",
    "ts-node-dev": "^2.0.0",
    "typescript": "^5.0.0",
    "jest": "^29.0.0",
    "supertest": "^7.0.0",
    "@types/express": "^4.17.0"
  }
}
```

---

## Security Considerations

- All inputs validated with Zod before touching the database
- `userId` in URL params is a UUID — no sequential IDs exposed
- Eligibility check is enforced server-side, not trusting frontend state
- Submit endpoint re-validates eligibility from DB — cannot be bypassed
- Email stored as unique constraint to prevent duplicate sessions
- Rate limiting recommended on `POST /basic-info` to prevent abuse
