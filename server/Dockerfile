# Stage 1: Build
FROM node:18-bullseye-slim AS builder
WORKDIR /app
# Install C++ build tools for Mediasoup
RUN apt-get update && apt-get install -y python3 python3-pip build-essential
COPY package*.json ./
RUN npm install
COPY . .

# Stage 2: Run
FROM node:18-bullseye-slim
WORKDIR /app
# Mediasoup needs python runtime
RUN apt-get update && apt-get install -y python3
COPY --from=builder /app ./
# Expose API and UDP ports
EXPOSE 5000
EXPOSE 2000-2020/udp
EXPOSE 2000-2020/tcp
CMD ["node", "server.js"]