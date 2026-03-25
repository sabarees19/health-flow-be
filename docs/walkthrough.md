# Walkthrough: Health-Flow NestJS Monorepo (MongoDB)

The Health-Flow backend has been successfully converted into a NestJS 11 monorepo leveraging MongoDB (Atlas via Mongoose) and Zod.

## Implementation Overview

### 1. Monorepo Structure Layout
The project structure allows for clean separation of concerns and future-proof microservices design:

1. **`libs/core/`**
   - Boot-time logic only.
   - Holds the `OnboardingSession` Mongoose schema.
   - Holds `CoreModule` which runs `MongooseModule.forRoot()`.
2. **`libs/onboarding/`**
   - Business logic only. 
   - Exposes `<feature>Service` providers.
   - Holds Zod schemas, the global `HttpExceptionFilter`, and the reusable `ZodValidationPipe`.
   - The `OnboardingModule` here does **not** register a controller.
3. **`apps/api/`**
   - The runnable application.
   - The HTTP transport layer.
   - Defines the `OnboardingController` taking dependencies from `@app/onboarding`.
   - `main.ts` wires the global `api/v1` prefix and global filters.

---

### 2. Mongoose & MongoDB Atlas
- We removed Prisma/Drizzle.
- Added `@nestjs/mongoose` + `mongoose`.
- The `.env.example` now specifies a remote Atlas connection: `MONGO_URI`.

---

### 3. Developer Infrastructure
- **Docker**: A multi-stage `Dockerfile` exposes targets `development` (runs `nest start --watch`) and `production` (runs the compiled `dist/apps/api/main.js`).
- **docker-compose.yml**: defines the API service taking `MONGO_URI` natively.
- **Tilt**: The `Tiltfile` supports live, continuous sub-second reload via `live_update: sync('.', '/app')`.

## Validation Performed
- ✅ Project compiled successfully without TypeScript errors (`npx tsc --noEmit`).
- All path aliases correctly resolve across the 3 sub-packages (`@app/core`, `@app/onboarding`, `apps/api`).
- Next step: Provide your MongoDB Atlas URL in an `.env` file and run `tilt up` or `docker compose up`!
