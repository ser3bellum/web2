import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebase/admin";
import {
  getShopifyInstallations,
} from "@/lib/firestore/shopifyInstallations";

type ProcessingResult = {
  total: number;
  processed: number;
  awaitingReview: number;
  skipped: number;
  failed: number;
};

export async function processShopifyComplianceRequests():
  Promise<ProcessingResult> {
  const snapshot = await db
    .collection("shopify_compliance_requests")
    .where("status", "==", "pending")
    .limit(50)
    .get();

  const results: ProcessingResult = {
    total: snapshot.size,
    processed: 0,
    awaitingReview: 0,
    skipped: 0,
    failed: 0,
  };

  for (const document of snapshot.docs) {
    try {
      const request = document.data();

      const installations =
        await getShopifyInstallations(request.shopId);

      const workspaceIds = [
        ...new Set(
          installations.map(
            (installation) => installation.workspaceId
          )
        ),
      ];

      let reviewReason: string;

      switch (request.topic) {
        case "customers/data_request":
          reviewReason =
            "Verify retained customer data and fulfill data request.";
          break;

        case "customers/redact":
          reviewReason =
            "Verify and remove retained customer-specific data.";
          break;

        case "shop/redact":
          reviewReason =
            "Remove applicable Shopify data and installation records.";
          break;

        default:
          throw new Error(
            "Unsupported Shopify compliance topic"
          );
      }

      const updated = await db.runTransaction(
        async (transaction) => {
          const current = await transaction.get(
            document.ref
          );

          if (
            !current.exists ||
            current.data()?.status !== "pending"
          ) {
            return false;
          }

          transaction.update(document.ref, {
            status: "awaiting_review",
            workspaceIds,
            installationCount: installations.length,
            reviewReason,
            reviewedAt: null,
            preparedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });

          return true;
        }
      );

      if (updated) {
        results.awaitingReview++;
      } else {
        results.skipped++;
      }
    } catch {
      results.failed++;

      console.error(
        "SHOPIFY_COMPLIANCE_REQUEST_FAILED",
        document.id
      );
    }
  }

  return results;
}