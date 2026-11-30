import { redirect } from "next/navigation";

type SearchParams = {
  [key: string]: string | string[] | undefined;
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  const shop = params.shop;

  if (
    typeof shop === "string" &&
    /^[a-z0-9-]+\.myshopify\.com$/i.test(shop)
  ) {
    const query = new URLSearchParams();

    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string") {
        query.append(key, value);
      } else if (Array.isArray(value)) {
        value.forEach((v) => query.append(key, v));
      }
    }

   redirect(`/api/shopify/install?${query.toString()}`);
  }

  redirect("/login");
}