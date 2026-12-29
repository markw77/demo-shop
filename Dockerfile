FROM python:3-alpine AS build
WORKDIR /build
COPY site ./site
COPY scripts/stamp-assets.py ./scripts/
RUN python scripts/stamp-assets.py site /out

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /out /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
