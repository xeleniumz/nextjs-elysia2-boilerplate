import { Elysia } from "elysia";

// elysia-helmet's default headers (it targets Elysia 1, and on v2 it sent
// `cross-origin-resource-policy: ?1`). Set in onRequest so errors get them too.
const HEADERS = {
  "content-security-policy":
    "default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' https: 'unsafe-inline';upgrade-insecure-requests",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=15552000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-dns-prefetch-control": "off",
  "x-download-options": "noopen",
  "x-frame-options": "SAMEORIGIN",
  "x-permitted-cross-domain-policies": "none",
  "x-xss-protection": "0",
};

export const securityHeaders = new Elysia({ name: "security-headers" }).onRequest(
  ({ set }) => {
    Object.assign(set.headers, HEADERS);
  },
);
