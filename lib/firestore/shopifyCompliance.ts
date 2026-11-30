import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebase/admin";

export type ShopifyComplianceTopic =
  | "customers/data_request"
  | "customers/redact"
  | "shop/redact";

type ComplianceRequest = {
  eventId: string;
  topic: ShopifyComplianceTopic;
  shopId: string;
  shopDomain: string;
  customerId: string | null;
  orderIds: string[];
  dataRequestId: string | null;
};

export async function saveShopifyComplianceRequest(
  params: ComplianceRequest
) {
  const reference = db
    .collection("shopify_compliance_requests")
    .doc(params.eventId);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);

    // Prevent duplicate webhook processing.
    if (snapshot.exists) {
      return;
    }

    transaction.create(reference, {
      ...params,
      status: "pending",
      receivedAt: FieldValue.serverTimestamp(),
      processedAt: null,
    });
  });
}