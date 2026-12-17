import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export const CURRENCIES = [
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "AED", name: "UAE Dirham", symbol: "د.إ" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "SGD", name: "Singapore Dollar", symbol: "$" },
];

const STORAGE_KEY = "wono-currency";
const RATES_KEY = "wono-fx-rates-usd";
const RATES_TTL_MS = 24 * 60 * 60 * 1000; // refresh FX rates once a day

// Kept only as a fallback for the brief window before the live rates load
// (or if the API is unreachable) — AED has been pegged to the US dollar by
// the UAE central bank since 1997, so this one won't go stale.
const FALLBACK_RATES = { AED: 3.6725 };

function loadCachedRates() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RATES_KEY));
    if (!parsed?.rates || Date.now() - parsed.at > RATES_TTL_MS) return null;
    return parsed.rates;
  } catch {
    return null;
  }
}

const CurrencyContext = createContext({
  currency: CURRENCIES[0],
  currencies: CURRENCIES,
  setCurrency: () => {},
  convert: (usd) => Number(usd) || 0,
  format: (usd) => `$${Number(usd) || 0}`,
});

export default function CurrencyContextProvider({ children }) {
  const [currency, setCurrencyState] = useState(() => {
    const savedCode = window.localStorage.getItem(STORAGE_KEY);
    return CURRENCIES.find((c) => c.code === savedCode) || CURRENCIES[0];
  });
  const [rates, setRates] = useState(() => ({
    USD: 1,
    ...FALLBACK_RATES,
    ...loadCachedRates(),
  }));

  useEffect(() => {
    if (loadCachedRates()) return; // cache still fresh
    let cancelled = false;
    // Free, no-key FX API covering every currency we offer (including AED,
    // which ECB-sourced feeds like Frankfurter omit since it's a Gulf peg).
    fetch("https://open.er-api.com/v6/latest/USD")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || data?.result !== "success" || !data?.rates) return;
        const nextRates = { ...data.rates, USD: 1 };
        setRates(nextRates);
        window.localStorage.setItem(RATES_KEY, JSON.stringify({ rates: nextRates, at: Date.now() }));
      })
      .catch(() => {}); // offline/blocked: keep showing the fallback rates
    return () => {
      cancelled = true;
    };
  }, []);

  const setCurrency = useCallback((next) => {
    setCurrencyState(next);
    window.localStorage.setItem(STORAGE_KEY, next.code);
  }, []);

  const convert = useCallback(
    (usdAmount) => {
      const rate = rates[currency.code];
      const amount = Number(usdAmount) || 0;
      return typeof rate === "number" ? amount * rate : amount;
    },
    [rates, currency],
  );

  const format = useCallback(
    (usdAmount, options = {}) => {
      const converted = convert(usdAmount);
      try {
        return new Intl.NumberFormat("en", {
          style: "currency",
          currency: currency.code,
          maximumFractionDigits: converted >= 100 ? 0 : 2,
          ...options,
        }).format(converted);
      } catch {
        return `${currency.symbol}${Math.round(converted).toLocaleString()}`;
      }
    },
    [convert, currency],
  );

  const value = useMemo(
    () => ({ currency, currencies: CURRENCIES, setCurrency, convert, format }),
    [currency, setCurrency, convert, format],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
