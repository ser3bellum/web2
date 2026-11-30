import { NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  saveShopifyComplianceRequest,
  type ShopifyComplianceTopic,
} from "@/lib/firestore/shopifyCompliance";

export const runtime = "nodejs";

const COMPLIANCE_TOPICS = new Set([
  "customers/data_request",
  "customers/redact",
  "shop/redact",
]);

function normalizeId(value: unknown): string | null {
  if (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  ) {
    return String(value);
  }

  if (
    typeof value === "string" &&
    /^\d+$/.test(value)
  ) {
    return value;
  }

  return null;
}

export async function POST(req: Request) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET;

  const signature = req.headers.get(
    "x-shopify-hmac-sha256"
  );

  const topic = req.headers.get("x-shopify-topic");

  if (!secret) {
    console.error("Shopify webhook secret is missing");

    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  if (!signature) {
    return NextResponse.json(
      { error: "Missing signature" },
      { status: 401 }
    );
  }

  const rawBody = Buffer.from(
    await req.arrayBuffer()
  );

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest();

  const received = Buffer.from(signature, "base64");

  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  ) {
    return NextResponse.json(
      { error: "Invalid signature" },
      { status: 401 }
    );
  }

  if (!topic || !COMPLIANCE_TOPICS.has(topic)) {
    return NextResponse.json(
      { error: "Unsupported webhook topic" },
      { status: 400 }
    );
  }

  let payload: any;

  try {
    payload = JSON.parse(rawBody.toString("utf8"));

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      throw new Error("Invalid payload");
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid payload" },
      { status: 400 }
    );
  }

  const shopId = normalizeId(payload.shop_id);

  const shopDomain =
    typeof payload.shop_domain === "string"
      ? payload.shop_domain.toLowerCase()
      : null;

  if (
    !shopId ||
    !shopDomain ||
    !/^[a-z0-9-]+\.myshopify\.com$/.test(shopDomain)
  ) {
    return NextResponse.json(
      { error: "Invalid Shopify store identity" },
      { status: 400 }
    );
  }

  const customerId = normalizeId(
    payload.customer?.id
  );

  const dataRequestId = normalizeId(
    payload.data_request?.id
  );

  const rawOrderIds =
    topic === "customers/data_request"
      ? payload.orders_requested
      : payload.orders_to_redact;

  const orderIds: string[] = Array.isArray(rawOrderIds)
    ? rawOrderIds
        .map(normalizeId)
        .filter(
          (id: string | null): id is string =>
            id !== null
        )
    : [];

  const webhookId =
    req.headers.get("x-shopify-event-id") ??
    req.headers.get("x-shopify-webhook-id");

  const eventId = crypto
    .createHash("sha256")
    .update(`${topic}:${shopId}:`)
    .update(webhookId ?? rawBody)
    .digest("hex");

  try {
    await saveShopifyComplianceRequest({
      eventId,
      topic: topic as ShopifyComplianceTopic,
      shopId,
      shopDomain,
      customerId,
      orderIds,
      dataRequestId,
    });

    return NextResponse.json(
      { received: true },
      { status: 200 }
    );
  } catch {
    console.error(
      "SHOPIFY_COMPLIANCE_PERSISTENCE_FAILED"
    );

    return NextResponse.json(
      { error: "Unable to record compliance request" },
      { status: 503 }
    );
  }
}