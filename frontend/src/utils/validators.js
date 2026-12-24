import {
  getCountries,
  getCountryCallingCode,
  getExampleNumber,
  parsePhoneNumberFromString,
} from "libphonenumber-js";
import mobilePhoneExamples from "libphonenumber-js/mobile/examples";

const maxNationalLengthByCallingCode = getCountries().reduce((map, country) => {
  const code = `+${getCountryCallingCode(country)}`;
  const example = getExampleNumber(country, mobilePhoneExamples);
  const exampleLength = example?.nationalNumber?.length || 0;
  if (exampleLength) {
    map.set(code, Math.max(map.get(code) || 0, exampleLength));
  }
  return map;
}, new Map());

export const normalizeCallingCode = (phonecode) => {
  const digits = String(phonecode || "")
    .replace(/^\+/, "")
    .split("-")[0]
    .replace(/\D/g, "");

  return digits ? `+${digits}` : "";
};

export const phoneDigitsOnly = (value) => String(value || "").replace(/\D/g, "");

export const toInternationalPhone = (callingCode, nationalNumber) =>
  `${normalizeCallingCode(callingCode)}${phoneDigitsOnly(nationalNumber)}`;

export const isPhoneNumberTooLong = (
  callingCode,
  nationalNumber,
) => {
  const normalizedCode = normalizeCallingCode(callingCode);
  const digits = phoneDigitsOnly(nationalNumber);
  const callingCodeDigits = phoneDigitsOnly(normalizedCode);
  const maxNationalLength =
    maxNationalLengthByCallingCode.get(normalizedCode) ||
    Math.max(1, 15 - callingCodeDigits.length);

  return digits.length > maxNationalLength;
};

export const isValidPhoneForCallingCode = (nationalNumber, callingCode) => {
  const normalizedCode = normalizeCallingCode(callingCode);
  const digits = phoneDigitsOnly(nationalNumber);

  if (!normalizedCode) return "Select a country code";
  if (!digits) return "Phone number is required";

  try {
    const number = parsePhoneNumberFromString(`${normalizedCode}${digits}`);
    if (
      !number ||
      `+${number.countryCallingCode}` !== normalizedCode ||
      !number.isPossible() ||
      !number.isValid()
    ) {
      return `Enter a valid phone number for ${normalizedCode}`;
    }
    return true;
  } catch {
    return `Enter a valid phone number for ${normalizedCode}`;
  }
};

// International Phone No Format
export const isValidInternationalPhone = (value) => {
  if (!value) return "Phone number is required";

  try {
    const number = parsePhoneNumberFromString(value);
    if (!number || !number.isValid()) {
      return "Enter a valid phone number with country code";
    }
    return true;
  } catch {
    return "Enter a valid phone number";
  }
};

// No only whitespace
export const noOnlyWhitespace = (value) =>
  value.trim().length > 0 || "Field cannot be only whitespace";

// Alphanumeric with space, underscore, hyphen
export const isAlphanumeric = (value) =>
  /^[a-zA-Z0-9 _-]+$/.test(value) ||
  "Only alphanumeric characters, spaces, underscores, and hyphens are allowed.";

// Valid email
export const isValidEmail = (value) =>
  (() => {
    const email = String(value || "").trim();
    const [localPart = "", ...domainParts] = email.split("@");
    const domain = domainParts.join("@");
    const labels = domain.split(".");
    const hasValidLength =
      email.length <= 254 &&
      localPart.length <= 64 &&
      labels.every((label) => label.length > 0 && label.length <= 63);
    const hasValidFormat =
      /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(
        email,
      );

    return (domainParts.length === 1 && hasValidLength && hasValidFormat) ||
      "Enter a valid email address.";
  })();
// Valid 10-digit phone number (India, no start digit check)
export const isValidPhoneNumber = (value) =>
  /^\d{10}$/.test(value) || "Enter a valid 10-digit phone number.";
// Valid 6-digit Indian pincode (does not start with 0)
export const isValidPinCode = (value) =>
  /^[1-9][0-9]{5}$/.test(value) || "Enter a valid 6-digit pin code.";

// Valid GSTIN (15 characters, alphanumeric, India)
export const isValidGSTIN = (value) =>
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(value) ||
  "Enter a valid GSTIN. Example: 27AAPFU0939F1ZV";

// Valid IFSC Code (Indian bank code: 4 letters + 0 + 6 digits)
export const isValidIFSC = (value) =>
  /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value) ||
  "Enter a valid IFSC code. Example: SBIN0005943";

// Valid Bank Account Number (typically 9 to 18 digits)
export const isValidBankAccount = (value) =>
  /^\d{9,18}$/.test(value) ||
  "Enter a valid bank account number (9–18 digits). Example: 123456789012";
