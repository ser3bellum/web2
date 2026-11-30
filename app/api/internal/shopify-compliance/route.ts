import { NextResponse } from "next/server";
import { processShopifyComplianceRequests } from "@/lib/integrations/shopify/processCompliance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const authorization = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET is not configured.");

    return NextResponse.json(
      { ok: false, error: "Server configuration error." },
      { status: 500 }
    );
  }

  if (authorization !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  try {
    const results = await processShopifyComplianceRequests();
    return NextResponse.json(
  {
    ok: results.failed === 0,
    requiresReview: results.awaitingReview > 0,
    ...results,
  },
  {
    status: results.failed === 0 ? 200 : 503,
  }
);
  } catch {
    console.error("SHOPIFY_COMPLIANCE_JOB_FAILED");

    return NextResponse.json(
      { ok: false, error: "Compliance processing failed." },
      { status: 500 }
    );
  }
}