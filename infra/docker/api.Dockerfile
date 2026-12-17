FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/cricengine/package.json packages/cricengine/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm --filter cricengine build
RUN pnpm --filter @cricket-scorer/shared build
RUN pnpm --filter api build
RUN pnpm deploy --filter api --prod /prod/api

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /prod/api ./
EXPOSE 4000
CMD ["node", "dist/main.js"]
