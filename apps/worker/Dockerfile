FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm db:generate
RUN pnpm build
ENV NODE_ENV=production
RUN chown -R node:node /app
USER node
CMD ["node", "apps/worker/dist/main.js"]
