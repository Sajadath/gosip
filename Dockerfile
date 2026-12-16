FROM node:20-alpine AS builder

WORKDIR /app
RUN apk add --no-cache openssl

COPY package.json package-lock.json* ./
COPY prisma ./prisma

RUN npm ci
COPY . .

ENV DATABASE_URL="file:/app/data/gosip.db"
RUN npx prisma generate && npm run build

FROM node:20-alpine AS runner

WORKDIR /app
RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV DATABASE_URL="file:/app/data/gosip.db"
ENV GOSIP_DATA_DIR="/app/data"

EXPOSE 3000

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json

CMD ["sh", "-c", "npx prisma db push --skip-generate && npm start"]
