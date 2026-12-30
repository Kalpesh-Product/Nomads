const partnersPanelApiBaseUrl = () => {
  const configured =
    process.env.PARTNERS_PANEL_API_URL ||
    (process.env.NODE_ENV === "production"
      ? process.env.PARTNERS_PANEL_API_URL_PROD
      : process.env.PARTNERS_PANEL_API_URL_DEV);

  return String(configured || "http://localhost:5008/api")
    .trim()
    .replace(/\/+$/, "");
};

const integrationError = (message, status = 503, cause) => {
  const error = new Error(message);
  error.status = status;
  error.cause = cause;
  return error;
};

export const requestPartnersPanelCase = async (path, { method = "GET", body, query } = {}) => {
  const url = new URL(`${partnersPanelApiBaseUrl()}/admin${path}`);
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  });

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-admin-api-key": String(process.env.PARTNERS_PANEL_ADMIN_API_KEY || ""),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(10_000) : undefined,
    });
  } catch (cause) {
    throw integrationError("Partners Panel case service is unavailable", 503, cause);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw integrationError(payload?.message || "Partners Panel case request failed", response.status);
  }

  return payload;
};
