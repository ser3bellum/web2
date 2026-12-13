import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import type { ShopifyBillingShop } from "./appPricing";
import { getShopifyOAuthConfig } from "./oauthConfig";

export type OfflineToken = {
	access_token?: string;
	refresh_token?: string;
	expires_in?: number;
	scope?: string;
};

function key() {
	const value = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY ?? "";
	const bytes = Buffer.from(
		value,
		/^[a-f0-9]{64}$/i.test(value) ? "hex" : "base64",
	);
	if (bytes.length !== 32) throw new Error("Invalid Shopify encryption key");
	return bytes;
}

export function encryptToken(shopId: string, token: OfflineToken) {
	if (!token.access_token || !token.refresh_token || !token.expires_in)
		throw new Error("Incomplete Shopify offline token");
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key(), iv);
	cipher.setAAD(Buffer.from(shopId));
	const data = cipher.update(
		JSON.stringify({
			access: token.access_token,
			refresh: token.refresh_token,
			expires: Date.now() + token.expires_in * 1000,
		}),
	);
	return Buffer.concat([
		iv,
		data,
		cipher.final(),
		cipher.getAuthTag(),
	]).toString("base64");
}

function decryptToken(shopId: string, value: string) {
	const data = Buffer.from(value, "base64");
	const cipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
	cipher.setAAD(Buffer.from(shopId));
	cipher.setAuthTag(data.subarray(-16));
	return JSON.parse(
		Buffer.concat([
			cipher.update(data.subarray(12, -16)),
			cipher.final(),
		]).toString(),
	) as { access: string; refresh: string; expires: number };
}

export class ReconnectRequired extends Error {}

export async function billingToken({ shopId, shopDomain }: ShopifyBillingShop) {
	const id = /^gid:\/\/shopify\/Shop\/(\d+)$/.exec(shopId)?.[1];
	const config = getShopifyOAuthConfig();
	if (
		!config ||
		!id ||
		!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopDomain)
	)
		throw new Error("Invalid Shopify configuration");
	const ref = adminDb.collection("shopify_billing_tokens").doc(id);
	function read(value?: string) {
		if (!value) throw new ReconnectRequired();
		return decryptToken(shopId, value);
	}
	const current = read((await ref.get()).get("token"));
	if (current.expires > Date.now() + 60000) return current.access;
	// Serialize rotation. Never replay a refresh request on transaction retry.
	return adminDb.runTransaction(
		async (tx) => {
			const token = read((await tx.get(ref)).get("token"));
			if (token.expires > Date.now() + 60000) return token.access;
			const response = await fetch(
				`https://${shopDomain}/admin/oauth/access_token`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						client_id: config.clientId,
						client_secret: config.clientSecret,
						grant_type: "refresh_token",
						refresh_token: token.refresh,
					}),
					redirect: "error",
					cache: "no-store",
					signal: AbortSignal.timeout(8000),
				},
			);
			if (response.status === 400 || response.status === 401)
				throw new ReconnectRequired();
			if (!response.ok) throw new Error("Shopify refresh failed");
			const next: OfflineToken = await response.json();
			if (!next.access_token) throw new ReconnectRequired();
			tx.update(ref, { token: encryptToken(shopId, next) });
			return next.access_token;
		},
		{ maxAttempts: 1 },
	);
}
