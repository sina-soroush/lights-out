# Development image: Node and the packages. docker-compose.yml shares the code with it.
FROM node:26-alpine

WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

CMD ["npm", "run", "dev", "--", "--host"]
