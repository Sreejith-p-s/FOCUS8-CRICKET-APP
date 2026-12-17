FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl && corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/auction-core/package.json packages/auction-core/package.json
COPY packages/cricengine/package.json packages/cricengine/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm prisma generate --schema prisma/schema.prisma
RUN pnpm --filter cricengine build
RUN pnpm --filter @cricket-scorer/shared build
RUN pnpm --filter api build
RUN pnpm deploy --filter api --prod /prod/api
RUN cp -r /app/prisma /prod/api/prisma \
  && PRISMA_DIR=$(find /app/node_modules/.pnpm -maxdepth 4 -type d -name ".prisma" | head -n 1) \
  && cp -r "$PRISMA_DIR" /prod/api/node_modules/.prisma

FROM node:22-alpine AS runtime
WORKDIR /app
RUN apk add --no-cache openssl && npm install -g prisma@6.19.3
ENV NODE_ENV=production
COPY --from=build /prod/api ./
EXPOSE 4000
CMD ["sh", "-c", "prisma migrate deploy --schema prisma/schema.prisma && node dist/main.js"]
