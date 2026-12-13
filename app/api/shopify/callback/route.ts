import { encryptToken, type OfflineToken } from "@/lib/integrations/shopify/billingToken";
import { type NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { getShopifyOAuthConfig } from "@/lib/integrations/shopify/oauthConfig";
import { adminDb } from "@/lib/firebase/admin";
import { SHOPIFY_INSTALLATION_COOKIE } from "@/lib/integrations/shopify/appPricing";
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

  const tokenResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      expiring: "1",
    }),
    cache: "no-store",
  });

  if (!tokenResponse.ok) {
    return NextResponse.json(
      { error: "Shopify token exchange failed" },
      { status: 502 },
    );
  }

  const tokenData = (await tokenResponse.json()) as OfflineToken;

  if (!tokenData.access_token) {
    return NextResponse.json(
      { error: "Missing Shopify access token" },
      { status: 502 },
    );
  }

  type ShopIdentity = {
    data?: { shop?: { id?: string; myshopifyDomain?: string } };
    errors?: { extensions?: { code?: string } }[];
  };

  let identityResponse: Response | undefined;
  let identity: ShopIdentity | undefined;
  try {
    identityResponse = await fetch(`https://${shop}/admin/api/2026-10/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": tokenData.access_token,
      },
      body: JSON.stringify({ query: "{ shop { id myshopifyDomain } }" }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (identityResponse.ok) identity = await identityResponse.json() as ShopIdentity;
  } catch (error) {
    console.error("SHOPIFY_STORE_IDENTITY_REQUEST_FAILED", {
      shop,
      status: identityResponse?.status,
      requestId: identityResponse?.headers.get("x-request-id"),
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  const shopId = identity?.data?.shop?.id;
  const returnedDomain = identity?.data?.shop?.myshopifyDomain?.toLowerCase();
  const validShopId = Boolean(shopId && /^gid:\/\/shopify\/Shop\/\d+$/.test(shopId));
  if (!shopId || identity?.errors?.length || !validShopId || returnedDomain !== shop.toLowerCase()) {
    console.error("SHOPIFY_STORE_IDENTITY_REJECTED", {
      shop,
      status: identityResponse?.status,
      requestId: identityResponse?.headers.get("x-request-id"),
      graphqlErrorCodes: identity?.errors?.map((error) => error.extensions?.code ?? "UNKNOWN"),
      receivedExpiringToken: typeof tokenData.expires_in === "number" && tokenData.expires_in > 0,
      validShopId,
      hasShopDomain: Boolean(returnedDomain),
      domainMatches: returnedDomain === shop.toLowerCase(),
    });
    return NextResponse.json({ error: "Could not verify Shopify store identity" }, { status: 502 });
  }

  const adminHost = Buffer.from(params.get("host") ?? "", "base64url").toString("utf8");
  const storeHandle = /^admin\.shopify\.com\/store\/([a-z0-9-]+)$/.exec(adminHost)?.[1] ??
    shop.toLowerCase().split(".")[0];

  const installationId = crypto.randomBytes(32).toString("hex");

  await adminDb
    .collection("shopify_pending_installations")
    .doc(installationId)
    .set({
      billingToken: encryptToken(shopId, tokenData),
      shopDomain: shop,
      shopId,
      storeHandle,
      scope: tokenData.scope ?? "",
      status: "pending_onboarding",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

  const installUrl = new URL("/shopify/install", config.origin);

  installUrl.searchParams.set("shop", shop);
  installUrl.searchParams.set("source", "shopify");

  const response = NextResponse.redirect(installUrl);

  response.cookies.set(
    SHOPIFY_INSTALLATION_COOKIE,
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