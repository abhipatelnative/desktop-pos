# Backend Dockerfile
FROM node:18-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package.json package-lock.json* ./
RUN npm install

# Build TypeScript
FROM deps AS builder
WORKDIR /app
# Copy source files (node_modules from deps stage is preserved, excluded by .dockerignore)
COPY . .
# Build the TypeScript code
RUN npm run build

# Production image, copy all the files and run the application
FROM base AS runner
RUN apk add --no-cache dumb-init
ENV NODE_ENV production
WORKDIR /app

# Don't run production as root
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nodejs

# Copy production dependencies
COPY --from=deps --chown=nodejs:nodejs /app/node_modules ./node_modules

# Copy compiled JavaScript files
COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist
COPY --chown=nodejs:nodejs package.json ./package.json

# Copy swagger.yaml to dist folder (needed at runtime)
# swagger.yaml is copied in builder stage via COPY . . command
COPY --from=builder --chown=nodejs:nodejs /app/swagger.yaml ./dist/swagger.yaml

# Copy Firebase admin key (needed for FCM notifications)
COPY --from=builder --chown=nodejs:nodejs /app/firebase-admin-key.json ./firebase-admin-key.json

# Copy .env if it exists (optional)
COPY --chown=nodejs:nodejs .env* ./

# Install only production dependencies
RUN npm install --only=production && npm cache clean --force

USER nodejs

EXPOSE 3000

ENV PORT 3000

CMD ["dumb-init", "node", "dist/server.js"]