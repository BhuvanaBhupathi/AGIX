import { NextRequest, NextResponse } from "next/server";
import dnsSync from "node:dns";
import dns from "node:dns/promises";
import net from "node:net";
import { resolveAuthenticatedUser, unauthorizedResponse } from "@/lib/api-auth";
import {
  analyzeWebsiteHtml,
  extractStylesheetLinks,
} from "@/lib/intelligence/website-analyzer";

export const runtime = "nodejs";

// Prefer IPv4 on Windows/NAT64 networks where IPv6 NAT64 stalls Happy Eyeballs
try {
  dnsSync.setDefaultResultOrder("ipv4first");
  net.setDefaultAutoSelectFamilyAttemptTimeout(500);
} catch {
  // Ignore if unsupported by runtime
}

function isPrivateIpAddress(ip: string): boolean {
  if (!net.isIP(ip)) return false;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const normalized = ip.toLowerCase().startsWith("::ffff:") ? ip.slice(7) : ip.toLowerCase();

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((n) => Number(n));
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }

  // IPv6 loopback, unspecified, ULA (fc00::/7), link-local (fe80::/10)
  if (normalized === "::1" || normalized === "::") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
    return true;
  }
  return false;
}

async function assertSafePublicUrl(rawInput: string): Promise<URL> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Please enter a website URL or domain (e.g. https://stripe.com).");
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("Invalid URL format. Please enter a valid website address.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// website URLs are supported.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    isPrivateIpAddress(host)
  ) {
    throw new Error("Private or local network URLs cannot be scanned.");
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (resolved.some((entry) => isPrivateIpAddress(entry.address))) {
      throw new Error("Resolved host points to a restricted private IP address.");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("restricted private")) {
      throw err;
    }
    throw new Error(`Could not resolve domain "${host}". Check the URL and try again.`);
  }

  return parsed;
}

async function readTextWithLimit(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        const excess = total - maxBytes;
        chunks.push(value.subarray(0, value.byteLength - excess));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(chunks.reduce((acc, c) => acc + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

export async function POST(req: NextRequest) {
  const authUser = await resolveAuthenticatedUser(req);
  if (!authUser) {
    return unauthorizedResponse();
  }

  let body: {
    url?: string;
    activeProjectName?: string;
    activeProjectPalette?: string[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  let targetUrl: URL;
  try {
    targetUrl = await assertSafePublicUrl(body.url || "");
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Invalid website URL.",
      },
      { status: 400 }
    );
  }

  try {
    const response = await fetch(targetUrl.toString(), {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 AGIX-BrandAuditor/1.0",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Remote website returned HTTP ${response.status} (${response.statusText || "Request rejected"}).`,
        },
        { status: 502 }
      );
    }

    const finalUrl = response.url || targetUrl.toString();
    // Verify redirected destination is also public
    await assertSafePublicUrl(finalUrl);

    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
      return NextResponse.json(
        {
          success: false,
          error: `Target URL returned unsupported content-type (${contentType || "unknown"}) instead of an HTML webpage.`,
        },
        { status: 422 }
      );
    }

    const html = await readTextWithLimit(response, 1_500_000);
    if (!html.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: "Remote website returned an empty HTML response.",
        },
        { status: 422 }
      );
    }

    // Fetch up to 4 linked CSS stylesheets concurrently for real design tokens & @font-face rules
    const stylesheetUrls = extractStylesheetLinks(html, finalUrl).slice(0, 4);
    const cssTexts = await Promise.all(
      stylesheetUrls.map(async (cssUrl) => {
        try {
          await assertSafePublicUrl(cssUrl);
          const cssRes = await fetch(cssUrl, {
            method: "GET",
            redirect: "follow",
            signal: AbortSignal.timeout(5000),
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 AGIX-BrandAuditor/1.0",
              Accept: "text/css,*/*;q=0.1",
            },
          });
          if (!cssRes.ok) return "";
          return await readTextWithLimit(cssRes, 450_000);
        } catch {
          return "";
        }
      })
    );

    const analysis = analyzeWebsiteHtml({
      url: body.url || targetUrl.toString(),
      finalUrl,
      html,
      cssTexts: cssTexts.filter(Boolean),
      stylesheetUrls,
      activeProjectName: body.activeProjectName,
      activeProjectPalette: Array.isArray(body.activeProjectPalette)
        ? body.activeProjectPalette
        : undefined,
    });

    return NextResponse.json({ success: true, analysis });
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "TimeoutError"
        ? `Timed out waiting for ${targetUrl.hostname} to respond.`
        : err instanceof Error
        ? err.message
        : "Failed to fetch and analyze target website.";
    return NextResponse.json({ success: false, error: msg }, { status: 502 });
  }
}
