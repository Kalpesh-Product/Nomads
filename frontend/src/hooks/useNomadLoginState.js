import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";

const STORAGE_KEY = "nomad-login-query";

const canUseStorage = () => typeof window !== "undefined";

// The property access itself throws when a browser blocks storage.
const storageValueIsTrue = (name) => {
  try {
    return window[name].getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

const setStorageLoginState = (name) => {
  try {
    window[name].setItem(STORAGE_KEY, "true");
  } catch {
    // Storage can be unavailable in restricted browser modes.
  }
};

const removeStorageLoginState = (name) => {
  try {
    window[name].removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in restricted browser modes.
  }
};

export const readStoredLoginState = () => {
  if (!canUseStorage()) {
    return false;
  }

  return (
    storageValueIsTrue("localStorage") ||
    storageValueIsTrue("sessionStorage")
  );
};

export const storeLoginState = () => {
  if (!canUseStorage()) {
    return;
  }

  setStorageLoginState("localStorage");
  setStorageLoginState("sessionStorage");
};

export const clearStoredLoginState = () => {
  if (!canUseStorage()) {
    return;
  }

  removeStorageLoginState("localStorage");
  removeStorageLoginState("sessionStorage");
};

export default function useNomadLoginState() {
  const location = useLocation();

  const hasLoginQuery = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("login") === "true";
  }, [location.search]);

  useEffect(() => {
    if (!canUseStorage()) {
      return;
    }

    if (hasLoginQuery) {
      storeLoginState();
    }
  }, [hasLoginQuery]);

  return hasLoginQuery || readStoredLoginState();
}
