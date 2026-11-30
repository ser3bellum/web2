import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebase/admin";

type ShopifyInstallation = {
  shopId: string;
  shopDomain: string;
  workspaceId: string;
  userId: string;
  connectionId: string;
};

const COLLECTION = "shopify_installations";

export async function saveShopifyInstallation(
  params: ShopifyInstallation
) {
  const {
    shopId,
    shopDomain,
    workspaceId,
    userId,
    connectionId,
  } = params;

  if (
    !/^\d+$/.test(shopId) ||
    !workspaceId ||
    !userId ||
    !connectionId
  ) {
    throw new Error("Invalid Shopify installation");
  }

  const reference = db
    .collection(COLLECTION)
    .doc(shopId)
    .collection("connections")
    .doc(connectionId);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const existing = snapshot.data();

    if (
      snapshot.exists &&
      (
        existing?.workspaceId !== workspaceId ||
        existing?.userId !== userId
      )
    ) {
      throw new Error(
        "Shopify installation ownership mismatch"
      );
    }

    transaction.set(
      reference,
      {
        shopId,
        shopDomain,
        workspaceId,
        userId,
        connectionId,
        createdAt:
          existing?.createdAt ??
          FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  });
}

export async function getShopifyInstallations(
  shopId: string
): Promise<ShopifyInstallation[]> {
  if (!/^\d+$/.test(shopId)) {
    throw new Error("Invalid Shopify shop ID");
  }

  const snapshot = await db
    .collection(COLLECTION)
    .doc(shopId)
    .collection("connections")
    .get();

  return snapshot.docs.map(
    (doc) => doc.data() as ShopifyInstallation
  );
}