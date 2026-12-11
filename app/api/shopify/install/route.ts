import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { getShopifyOAuthConfig } from "@/lib/integrations/shopify/oauthConfig";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const config = getShopifyOAuthConfig();

  if (!config) {
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  const params = new URLSearchParams(req.nextUrl.searchParams);
  const shop = params.get("shop");
  const hmac = params.get("hmac");
  const timestamp = params.get("timestamp");

  if (
    !shop ||
    !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(shop)
  ) {
    return NextResponse.json(
      { error: "Invalid Shopify store" },
      { status: 400 }
    );
  }

  if (!hmac || !/^[a-f0-9]{64}$/i.test(hmac)) {
    return NextResponse.json(
      { error: "Missing or invalid HMAC" },
      { status: 401 }
    );
  }

  params.delete("hmac");
  params.sort();

  const message = [...params.entries()]
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

  const expected = crypto
    .createHmac("sha256", config.clientSecret)
    .update(message)
    .digest();

  const received = Buffer.from(hmac, "hex");

  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  ) {
    return NextResponse.json(
      { error: "Invalid Shopify signature" },
      { status: 401 }
    );
  }

  const now = Math.floor(Date.now() / 1000);

  if (
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(now - Number(timestamp)) > 300
  ) {
    return NextResponse.json(
      { error: "Expired installation request" },
      { status: 401 }
    );
  }

  // Initiate Shopify OAuth authorization
  const state = crypto.randomBytes(32).toString("hex");

  const authorizationUrl = new URL(
    `https://${shop}/admin/oauth/authorize`
  );

  authorizationUrl.searchParams.set(
    "client_id",
    config.clientId
  );

  authorizationUrl.searchParams.set(
    "scope",
    "read_orders,read_products"
  );

  authorizationUrl.searchParams.set(
    "redirect_uri",
    new URL("/api/shopify/callback", config.origin).href
  );

  authorizationUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizationUrl);

  response.cookies.set("sb_shopify_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/api/shopify/callback",
  });

  response.cookies.set("sb_shopify_oauth_shop", shop, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/api/shopify/callback",
  });

  return response;
}