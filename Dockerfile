FROM node:20-alpine AS base
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm && pnpm install --frozen-lockfile
COPY . .

FROM base AS development
CMD ["npx", "nest", "start", "--watch"]

FROM base AS production
RUN pnpm run build
CMD ["node", "dist/apps/api/main"]
