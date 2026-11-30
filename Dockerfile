FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY web ./web
COPY src ./src
RUN npm run web:build

FROM node:22-slim
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /app/web/dist ./web/dist
COPY server ./server
EXPOSE 3000
CMD ["node", "server/index.mjs"]
