import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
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
  const code = params.get("code");
  const state = params.get("state");
  const hmac = params.get("hmac");

  const savedState = req.cookies.get(
    "sb_shopify_oauth_state"
  )?.value;

  const savedShop = req.cookies.get(
    "sb_shopify_oauth_shop"
  )?.value;

  if (
    !shop ||
    !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(shop) ||
    !code ||
    !state ||
    !hmac ||
    !/^[a-f0-9]{64}$/i.test(hmac)
  ) {
    return NextResponse.json(
      { error: "Invalid Shopify OAuth parameters" },
      { status: 400 }
    );
  }

  if (!savedState || state !== savedState || shop !== savedShop) {
    return NextResponse.json(
      { error: "Invalid OAuth session" },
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

  const tokenResponse = await fetch(
  `https://${shop}/admin/oauth/access_token`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: "f30786d62e574ac4ad4747b7841ebc4e",
      client_secret: secret,
      code,
    }),
    cache: "no-store",
  }
);

if (!tokenResponse.ok) {
  return NextResponse.json(
    { error: "Shopify token exchange failed" },
    { status: 502 }
  );
}

const tokenData = (await tokenResponse.json()) as {
  access_token?: string;
  scope?: string;
};

if (!tokenData.access_token) {
  return NextResponse.json(
    { error: "Missing Shopify access token" },
    { status: 502 }
  );
}
    const encryptionKey =
    process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY;

  if (
    !encryptionKey ||
    !/^[a-f0-9]{64}$/i.test(encryptionKey)
  ) {
    return NextResponse.json(
      { error: "Invalid encryption configuration" },
      { status: 500 }
    );
  }

  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    Buffer.from(encryptionKey, "hex"),
    iv
  );

  cipher.setAAD(Buffer.from(shop));

  const encryptedToken = Buffer.concat([
    cipher.update(tokenData.access_token, "utf8"),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  const installationId = crypto.randomBytes(32).toString("hex");

  await adminDb
    .collection("shopify_pending_installations")
    .doc(installationId)
    .set({
      shopDomain: shop,
      encryptedToken: encryptedToken.toString("base64"),
      iv: iv.toString("base64"),
      authTag: authTag.toString("base64"),
      scope: tokenData.scope ?? "",
      status: "pending_onboarding",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

  const installUrl = new URL(
    "https://app.ser3bellum.com/shopify/install"
  );

  installUrl.searchParams.set("shop", shop);
  installUrl.searchParams.set("source", "shopify");

  const response = NextResponse.redirect(installUrl);

  response.cookies.set(
    "sb_shopify_installation",
    installationId,
    {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 1800,
      path: "/",
    }
  );

  for (const name of [
    "sb_shopify_oauth_state",
    "sb_shopify_oauth_shop",
  ]) {
    response.cookies.set(name, "", {
      path: "/api/shopify/callback",
      maxAge: 0,
    });
  }

  return response;
}