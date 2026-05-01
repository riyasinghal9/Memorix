FROM node:22.12-alpine

WORKDIR /app

# Copy monorepo root files
COPY package.json package-lock.json ./
COPY packages/ ./packages/
COPY apps/backend/ ./apps/backend/

# Install all dependencies
RUN npm install --legacy-peer-deps --ignore-scripts

# Generate Prisma client (dummy URL — generate only reads schema, not the DB)
RUN cd apps/backend && DATABASE_URL="postgresql://dummy:dummy@localhost/dummy" npx prisma generate

WORKDIR /app/apps/backend

EXPOSE 4000

CMD ["/app/node_modules/.bin/tsx", "src/index.ts"]
