import { Buffer } from "node:buffer";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";

const getSessionTokenDiagnostics = (request, apiKey) => {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const encodedPayload = token?.split(".")[1];

  if (!encodedPayload) {
    return { bearerTokenPresent: Boolean(token), payloadReadable: false };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
    const destination =
      typeof payload.dest === "string" && URL.canParse(payload.dest)
        ? new URL(payload.dest)
        : null;
    const now = Math.floor(Date.now() / 1000);
    const audienceMatchesApiKey =
      payload.aud === apiKey ||
      (Array.isArray(payload.aud) && payload.aud.includes(apiKey));

    return {
      bearerTokenPresent: true,
      payloadReadable: true,
      audienceMatchesApiKey,
      tokenExpired: typeof payload.exp === "number" && payload.exp <= now,
      destinationValid:
        destination?.protocol === "https:" &&
        (payload.dest === destination.origin ||
          payload.dest === `${destination.origin}/`),
      issuerMatchesDestination:
        Boolean(destination) &&
        (payload.iss === `${destination.origin}/admin` ||
          payload.iss === `${destination.host}/admin`),
    };
  } catch {
    return { bearerTokenPresent: true, payloadReadable: false };
  }
};

export const loader = async ({ request }) => {
  try {
    await authenticate.admin(request);
  } catch (error) {
    const requestUrl = new URL(request.url);
    // eslint-disable-next-line no-undef
    const apiKeyConfigured = Boolean(process.env.SHOPIFY_API_KEY);
    // eslint-disable-next-line no-undef
    const apiSecretConfigured = Boolean(process.env.SHOPIFY_API_SECRET);
    // eslint-disable-next-line no-undef
    const apiKey = process.env.SHOPIFY_API_KEY;
    const requestDetails = {
      method: request.method,
      path: requestUrl.pathname,
      hasAuthorizationHeader: request.headers.has("authorization"),
      hasSessionTokenParam: requestUrl.searchParams.has("id_token"),
      apiKeyConfigured,
      apiSecretConfigured,
      sessionToken: getSessionTokenDiagnostics(request, apiKey),
    };

    if (error instanceof Response) {
      console.error("[admin] Shopify authentication failed:", {
        ...requestDetails,
        status: error.status,
        statusText: error.statusText,
        reauthorize: error.headers.get(
          "X-Shopify-API-Request-Failure-Reauthorize",
        ),
        retryInvalidSession: error.headers.get(
          "X-Shopify-Retry-Invalid-Session-Request",
        ),
      });
    } else {
      console.error(
        "[admin] Shopify authentication failed:",
        requestDetails,
        error,
      );
    }
    throw error;
  }

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Home</s-link>
        <s-link href="/app/wishlist">Wishlist</s-link>
        <s-link href="/app/additional">Additional page</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
