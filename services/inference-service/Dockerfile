# Stage 1: Build the application
FROM node:24-alpine AS builder

WORKDIR /app

# Copy dependency definitions
COPY package*.json ./

# Install all dependencies
RUN npm ci

# Copy application source and TypeScript configuration
COPY tsconfig.json ./
COPY src ./src

# Compile TypeScript
RUN npm run build


# Stage 2: Production runtime
FROM node:24-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

# Copy dependency definitions
COPY package*.json ./

# Install production dependencies only
RUN npm ci --omit=dev && npm cache clean --force

# Copy compiled application from the build stage
COPY --from=builder /app/dist ./dist

# Run as a non-root user
USER node

# Application port
EXPOSE 3000

# Start the inference service
CMD ["node", "dist/server.js"]
