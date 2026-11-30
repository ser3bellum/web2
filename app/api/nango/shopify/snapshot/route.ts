import { NextResponse } from "next/server";
import { getNango } from "@/lib/nango/server";
import { findNangoConnectionId } from "@/lib/nango/findConnectionId";
import {
  buildShopifySnapshot,
  type ShopifyOrder,
} from "@/lib/integrations/shopify/normalize";

type ShopifySnapshotResponse = {
  errors?: { message: string }[];
  data?: {
    orders?: {
      nodes: {
        id: string;
        createdAt: string;
        displayFinancialStatus: string | null;
        displayFulfillmentStatus: string | null;
        totalPriceSet: {
          shopMoney: {
            amount: string;
            currencyCode: string;
          };
        };
      }[];
    };
  };
};

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const endUserId = body?.endUserId;

    if (!endUserId) {
      return NextResponse.json(
        { error: "Missing endUserId" },
        { status: 400 }
      );
    }

    const nango = getNango();

    const connectionId = await findNangoConnectionId({
      providerConfigKey: "shopify",
      endUserId,
    });

    const query = `
      query ShopifySnapshot {
        orders(
          first: 50
          sortKey: CREATED_AT
          reverse: true
        ) {
          nodes {
            id
            createdAt
            displayFinancialStatus
            displayFulfillmentStatus
            totalPriceSet {
              shopMoney {
                amount
                currencyCode
              }
            }
          }
        }
      }
    `;

    const result: { data: ShopifySnapshotResponse } =
      await nango.post({
        providerConfigKey: "shopify",
        connectionId,
        endpoint: "/admin/api/2026-10/graphql.json",
        data: { query },
      });

    if (result.data?.errors?.length) {
      throw new Error(
        "Shopify snapshot GraphQL request failed"
      );
    }

    const nodes = result.data?.data?.orders?.nodes;

    if (!Array.isArray(nodes)) {
      throw new Error("Invalid Shopify snapshot response");
    }

    const orders: ShopifyOrder[] = nodes.map((order) => ({
      id: order.id,
      created_at: order.createdAt,
      financial_status:
        order.displayFinancialStatus?.toLowerCase(),
      fulfillment_status:
        order.displayFulfillmentStatus?.toLowerCase(),
      total_price: order.totalPriceSet.shopMoney.amount,
      currency: order.totalPriceSet.shopMoney.currencyCode,
    }));

    const snapshot = buildShopifySnapshot(orders);

    return NextResponse.json({
      success: true,
      connectionId,
      snapshot,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Unknown error";

    console.error("Shopify snapshot error", message);

    return NextResponse.json(
      {
        error: "Failed to build Shopify snapshot",
        details: message,
      },
      { status: 500 }
    );
  }
}