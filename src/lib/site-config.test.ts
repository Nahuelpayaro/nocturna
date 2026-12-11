// Se corre con `node --test src/lib/site-config.test.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";

const c: typeof import("./site-config") = await import("./site-config" + ".ts");

test("sin dominio propio, la URL del sitio es la de Vercel", () => {
  assert.equal(c.siteConfig.domain, "TODO");
  assert.equal(c.FALLBACK_SITE_URL, "https://nocturna-six.vercel.app");
  assert.equal(c.siteUrl, "https://nocturna-six.vercel.app");
});

test("la URL del sitio es absoluta y no apunta al dominio que no existe", () => {
  const url = new URL(c.siteUrl);
  assert.equal(url.protocol, "https:");
  assert.notEqual(url.hostname, "nocturna.studio");
});
