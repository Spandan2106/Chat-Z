
# Stage 1: Build application
FROM node:22-alpine AS build

WORKDIR /app

# Copy workspace manifests and lockfile
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

# Install dependencies
RUN npm ci

# Copy application source
COPY backend ./backend
COPY frontend ./frontend

# Build React frontend
RUN npm run build --workspace=frontend


# Stage 2: Production runtime
FROM node:22-alpine AS runtime

ENV NODE_ENV=production

WORKDIR /app

# Copy application files
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/backend ./backend
COPY --from=build /app/frontend/dist ./frontend/dist

# Install only production dependencies
COPY --from=build /app/package-lock.json ./package-lock.json
COPY --from=build /app/node_modules ./node_modules
RUN npm prune --omit=dev

EXPOSE 5000

CMD ["node", "backend/src/server.js"]
