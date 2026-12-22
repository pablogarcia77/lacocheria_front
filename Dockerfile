FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install -g npm@11.5.2 && npm ci
COPY angular.json tsconfig*.json .postcssrc.json ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts
ENV BACKEND_API_URL=/api
RUN npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/lacocheria-front/browser/ /usr/share/nginx/html/
EXPOSE 80
