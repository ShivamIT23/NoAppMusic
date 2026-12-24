# Stage 1: Build static Go binary (zero external dependencies)
FROM golang:1.22-alpine AS builder

WORKDIR /app
COPY go.mod ./
COPY cmd ./cmd
COPY internal ./internal

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /app/server ./cmd/server

# Stage 2: Minimal runtime image with CA certs for Cloudflare D1/R2 & Audius HTTPS
FROM alpine:3.20

RUN apk add --no-cache ca-certificates wget \
    && adduser -D -H -u 10001 appuser

WORKDIR /app
COPY --from=builder /app/server /app/server

USER appuser

ENV GO_BACKEND_HOST=0.0.0.0
ENV GO_BACKEND_PORT=8080
ENV NODE_ENV=production

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health || exit 1

ENTRYPOINT ["/app/server"]
