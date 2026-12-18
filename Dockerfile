FROM node:22-alpine AS builder

WORKDIR /app
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY prisma ./prisma

RUN npm ci --no-audit --no-fund
COPY . .

ENV DATABASE_URL="file:/app/data/gosip.db"
RUN npm run build && rm -rf node_modules/emoji-datasource-apple/img/apple/sheets* node_modules/emoji-datasource-apple/emoji_pretty.json

FROM node:22-alpine AS runner

WORKDIR /app
RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000

EXPOSE 3000

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json

CMD ["sh", "-c", "DATA_DIR=\"${RAILWAY_VOLUME_MOUNT_PATH:-${GOSIP_DATA_DIR:-/app/data}}\"; export GOSIP_DATA_DIR=\"$DATA_DIR\"; export DATABASE_URL=\"${DATABASE_URL:-file:$DATA_DIR/gosip.db}\"; mkdir -p \"$DATA_DIR\"; if [ -n \"$RAILWAY_ENVIRONMENT\" ] && [ -z \"$RAILWAY_VOLUME_MOUNT_PATH\" ]; then echo '[gosip] WARNING: No Railway Volume mounted! Attach a persistent Volume at /app/data so database and uploads survive rebuilds.'; fi; npx prisma db push --skip-generate && exec npm start"]
