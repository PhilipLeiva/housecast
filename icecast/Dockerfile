# Icecast for the live stream. Only the app container talks to it; its port is never published.
FROM alpine:3.25
RUN apk add --no-cache icecast
COPY start.sh /start.sh
USER icecast
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s \
  CMD wget -q -O /dev/null http://127.0.0.1:8000/status-json.xsl
CMD ["sh", "/start.sh"]
