FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci --workspace @rightstrack/backend --include-workspace-root
COPY tsconfig.base.json ./
COPY backend ./backend
RUN npm run build --workspace @rightstrack/backend

FROM node:20-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci --omit=dev --workspace @rightstrack/backend

FROM node:20-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/backend ./backend
COPY --from=build /app/backend/dist ./backend/dist
COPY backend/migrations ./backend/migrations
COPY docs/openapi.json ./docs/openapi.json
USER node
EXPOSE 3000
CMD ["sh", "-c", "node backend/dist/db/migrate.js && exec node backend/dist/server.js"]
