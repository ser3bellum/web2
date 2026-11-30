import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = req.cookies.get("__Host-sb_auth")?.value;

  if (!session) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const installationId = req.cookies.get(
    "sb_shopify_installation"
  )?.value;

  const response = NextResponse.redirect(
    new URL("/settings/integrations", req.url)
  );

  response.cookies.set("sb_shopify_installation", "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  if (
    !installationId ||
    !/^[a-f0-9]{64}$/.test(installationId)
  ) {
    return response;
  }

  const { uid, user, company } =
    await getUserCompanyContext(session);

  if (!user || !company || company.ownerUid !== uid) {
    return NextResponse.json(
      { error: "Unauthorized workspace" },
      { status: 403 }
    );
  }

  const pendingRef = adminDb
    .collection("shopify_pending_installations")
    .doc(installationId);

  await adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(pendingRef);
    const installation = snapshot.data();

    if (
      !installation ||
      installation.status !== "pending_onboarding" ||
      !installation.expiresAt ||
      installation.expiresAt.toMillis() <= Date.now()
    ) {
      return;
    }

    const installationRef = adminDb
      .collection("workspaces")
      .doc(company.id)
      .collection("shopify_authorizations")
      .doc(installation.shopDomain);

    transaction.set(
      installationRef,
      {
        shopDomain: installation.shopDomain,
        scope: installation.scope ?? "",
        userId: uid,
        workspaceId: company.id,
        status: "authorized",
        authorizedAt: new Date(),
      },
      { merge: true }
    );

    transaction.delete(pendingRef);
  });

  return response;
}