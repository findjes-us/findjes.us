FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS serve

RUN npm install -g serve@14

WORKDIR /app
COPY --from=builder /app/dist ./dist
# Kept outside dist/ so it is never served at /serve.json
COPY serve.json /app/serve.json

EXPOSE 3000

CMD ["serve", "dist", "-l", "3000", "--config", "/app/serve.json"]
