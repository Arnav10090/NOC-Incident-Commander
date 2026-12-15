# ABOUTME: Docker image for the frontend dev server.
# ABOUTME: Runs Vite dev server with hot reload, proxying API calls to the backend service.

FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
