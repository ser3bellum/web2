import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET;

  if (!secret) {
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
    .createHmac("sha256", secret)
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
    "f30786d62e574ac4ad4747b7841ebc4e"
  );

  authorizationUrl.searchParams.set(
    "scope",
    "read_orders,read_products"
  );

  authorizationUrl.searchParams.set(
    "redirect_uri",
    "https://app.ser3bellum.com/api/shopify/callback"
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