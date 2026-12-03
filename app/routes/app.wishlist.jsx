import { useFetcher, useLoaderData } from "react-router";
import db from "../db.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const products = await db.wishlistItem.groupBy({
    by: ["productHandle"],
    where: { shop: session.shop },
    _count: { productHandle: true },
    orderBy: { _count: { productHandle: "desc" } },
  });

  const wishlistProducts = products.map(({ productHandle, _count }) => ({
    productHandle,
    count: _count.productHandle,
  }));

  return {
    products: wishlistProducts,
    totalSavedItems: wishlistProducts.reduce(
      (total, product) => total + product.count,
      0,
    ),
  };
};

export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");
  const productHandle = formData.get("productHandle");

  if (
    intent !== "clear-product" ||
    typeof productHandle !== "string" ||
    productHandle.length === 0 ||
    productHandle.length > 255 ||
    /[/?#\s]/.test(productHandle)
  ) {
    return Response.json({ error: "Invalid wishlist product." }, { status: 400 });
  }

  const { count } = await db.wishlistItem.deleteMany({
    where: { shop: session.shop, productHandle },
  });

  return {
    message:
      count > 0
        ? `Removed ${count} wishlist save${count === 1 ? "" : "s"} for ${productHandle}.`
        : `No wishlist saves were found for ${productHandle}.`,
  };
};

export default function WishlistAdminPage() {
  const { products, totalSavedItems } = useLoaderData();
  const fetcher = useFetcher();
  const isPending = fetcher.state !== "idle";
  const pendingProductHandle = fetcher.formData?.get("productHandle");

  const clearProductSaves = (productHandle, count) => {
    const confirmed = window.confirm(
      `Remove all ${count} wishlist saves for "${productHandle}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    fetcher.submit(
      { intent: "clear-product", productHandle },
      { method: "post" },
    );
  };

  return (
    <s-page heading="Wishlist">
      <s-section heading="Wishlist overview">
        <s-paragraph>
          {totalSavedItems} saved item{totalSavedItems === 1 ? "" : "s"} across{" "}
          {products.length} product{products.length === 1 ? "" : "s"}.
        </s-paragraph>

        {fetcher.data?.message && (
          <p role="status" aria-live="polite">
            {fetcher.data.message}
          </p>
        )}

        {products.length === 0 ? (
          <s-paragraph>No wishlist items have been saved yet.</s-paragraph>
        ) : (
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              textAlign: "left",
            }}
          >
            <thead>
              <tr>
                <th scope="col" style={{ padding: "12px 8px" }}>
                  Product handle
                </th>
                <th scope="col" style={{ padding: "12px 8px" }}>
                  Wishlist saves
                </th>
                <th scope="col" style={{ padding: "12px 8px" }}>
                  Manage
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map(({ productHandle, count }) => {
                const isProductPending =
                  isPending && pendingProductHandle === productHandle;

                return (
                  <tr key={productHandle}>
                    <td
                      style={{
                        padding: "12px 8px",
                        borderTop: "1px solid #e1e3e5",
                      }}
                    >
                      {productHandle}
                    </td>
                    <td
                      style={{
                        padding: "12px 8px",
                        borderTop: "1px solid #e1e3e5",
                      }}
                    >
                      {count}
                    </td>
                    <td
                      style={{
                        padding: "12px 8px",
                        borderTop: "1px solid #e1e3e5",
                      }}
                    >
                      <s-button
                        variant="secondary"
                        disabled={isPending}
                        onClick={() =>
                          clearProductSaves(productHandle, count)
                        }
                      >
                        {isProductPending ? "Clearing…" : "Clear saves"}
                      </s-button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </s-section>
    </s-page>
  );
}
