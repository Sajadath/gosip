
FROM node:20-alpine AS builder

WORKDIR /app


COPY package.json yarn.lock* pnpm-lock.yaml* package-lock.json* ./

# RUN npm config set registry https://package-mirror.liara.ir/repository/npm/ --global
RUN npm config set registry https://repo.hmirror.ir/npm

RUN npm install 


COPY . .


RUN npm run build



FROM node:20-alpine AS runner

WORKDIR /app


ENV NODE_ENV production


EXPOSE 3000


COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json


RUN npm install --only=production


CMD ["npm", "start"]


