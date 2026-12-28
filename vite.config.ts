import path from "path";
import type { IncomingMessage, ServerResponse } from "http";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const __dirname = import.meta.dirname;

function honoApiDevMiddleware(): Plugin {
  return {
    name: "hono-api-dev-middleware",
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = req.url ?? "";
        const pathname = url.split("?")[0];
        const isApiRoute =
          pathname === "/api/trpc" ||
          pathname.startsWith("/api/trpc/") ||
          pathname === "/api/mt5/webhook" ||
          pathname === "/api/mt5/ea-template" ||
          pathname.startsWith("/api/oauth/");
        if (!isApiRoute) {
          return next();
        }

        try {
          const mod = await server.ssrLoadModule("/api/boot.ts");
          const app = mod.default as { fetch: (req: Request) => Promise<Response> | Response };

          const protocol = (req.headers["x-forwarded-proto"] as string) || "http";
          const host = (req.headers["x-forwarded-host"] as string) || req.headers.host || "localhost:3000";
          const fullUrl = new URL(url, `${protocol}://${host}`);

          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (value === undefined) continue;
            if (Array.isArray(value)) {
              for (const v of value) headers.append(key, v);
            } else {
              headers.set(key, value);
            }
          }

          const hasBody = req.method !== "GET" && req.method !== "HEAD";
          let body: Buffer | undefined;
          if (hasBody) {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            body = Buffer.concat(chunks);
          }

          const webReq = new Request(fullUrl.toString(), {
            method: req.method,
            headers,
            body,
          });

          const webRes = await app.fetch(webReq);

          res.statusCode = webRes.status;
          res.statusMessage = webRes.statusText;
          webRes.headers.forEach((value, key) => {
            if (key.toLowerCase() === "set-cookie" || key.toLowerCase() === "content-encoding") {
              return;
            }
            res.setHeader(key, value);
          });
          const setCookies =
            typeof (webRes.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie === "function"
              ? (webRes.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
              : [];
          if (setCookies.length > 0) {
            res.setHeader("set-cookie", setCookies);
          }

          const arrayBuffer = await webRes.arrayBuffer();
          res.end(Buffer.from(arrayBuffer));
        } catch (err) {
          server.ssrFixStacktrace(err as Error);
          console.error("[API Dev Middleware Error]", err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "Internal Server Error" }));
          }
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [honoApiDevMiddleware(), react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@contracts": path.resolve(__dirname, "./contracts"),
      "@db": path.resolve(__dirname, "./db"),
      db: path.resolve(__dirname, "./db"),
    },
  },
  envDir: path.resolve(__dirname),
  build: {
    outDir: path.resolve(__dirname, "dist/public"),
    emptyOutDir: true,
    // Preserve Tailwind v3 arbitrary-value handling under Vite 8.
    cssMinify: "esbuild",
  },
});
