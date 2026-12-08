# ---------- dev: folosit de docker-compose ----------
FROM node:22-alpine AS dev
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV API_TARGET=http://server:3000
EXPOSE 4200
CMD ["npx", "ng", "serve", "--host", "0.0.0.0", "--port", "4200", "--poll", "1000"]

# ---------- build ----------
FROM dev AS build
RUN npx ng build

# ---------- prod: fișiere statice servite de nginx, /api trimis către server ----------
FROM nginx:1.27-alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/client/browser /usr/share/nginx/html
EXPOSE 80
