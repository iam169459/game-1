FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY worker ./worker
CMD ["npm", "run", "worker"]
