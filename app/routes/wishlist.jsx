import db from "../db.server";
import { authenticate } from "../shopify.server";

const jsonResponse = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

const logWishlistFailure = (stage, error) => {
  const details =
    error instanceof Response
      ? `Response ${error.status} ${error.statusText}`
      : error instanceof Error
        ? `${error.name}: ${error.message}`
        : error;
  console.error(`[wishlist] ${stage}:`, details);
};

const authenticateWishlistRequest = async (request) => {
  try {
    await authenticate.public.appProxy(request);
  } catch (error) {
    logWishlistFailure("App proxy authentication failed", error);
    throw error;
  }

  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  const customerId = url.searchParams.get("logged_in_customer_id");

  if (!shop) {
    throw jsonResponse({ error: "Missing shop information." }, 400);
  }
  if (!customerId) {
    throw jsonResponse({ error: "Sign in to use your wishlist." }, 401);
  }

  return { shop, customerId };
};

export const loader = async ({ request }) => {
  const { shop, customerId } = await authenticateWishlistRequest(request);
  let items;
  try {
    items = await db.wishlistItem.findMany({
      where: { shop, customerId },
      select: { productHandle: true },
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    logWishlistFailure("Failed to load items", error);
    return jsonResponse({ error: "Could not load wishlist." }, 500);
  }

  return jsonResponse({
    productHandles: items.map((item) => item.productHandle),
  });
};

export const action = async ({ request }) => {
  const { shop, customerId } = await authenticateWishlistRequest(request);

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  const { operation, productHandle } = body ?? {};
  if (
    !["add", "remove"].includes(operation) ||
    typeof productHandle !== "string" ||
    productHandle.length === 0 ||
    productHandle.length > 255 ||
    /[/?#\s]/.test(productHandle)
  ) {
    return jsonResponse({ error: "Invalid wishlist item." }, 400);
  }

  try {
    if (operation === "add") {
      await db.wishlistItem.upsert({
        where: {
          shop_customerId_productHandle: { shop, customerId, productHandle },
        },
        update: {},
        create: { shop, customerId, productHandle },
      });
    } else {
      await db.wishlistItem.deleteMany({
        where: { shop, customerId, productHandle },
      });
    }
  } catch (error) {
    logWishlistFailure("Failed to update item", error);
    return jsonResponse({ error: "Could not update wishlist." }, 500);
  }

  return jsonResponse({ saved: operation === "add" });
};
