import React, { useEffect, useMemo, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import {
  TextField,
  Button,
  Box,
  FormControl,
  FormControlLabel,
  Checkbox,
  FormHelperText,
  InputLabel,
  Select,
  ListItemText,
  ListSubheader,
  MenuItem,
} from "@mui/material";
import GetStartedButton from "../../components/GetStartedButton";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import axios from "../../utils/axios";
import { showErrorAlert, showSuccessAlert } from "../../utils/alerts";
import { api as publicApi } from "../../utils/axios";
import { useFieldArray } from "react-hook-form";
import { FaCheck } from "react-icons/fa";
import useAuth from "../../hooks/useAuth";
import AiStickyBackBreadcrumb from "../../components/AiStickyBackBreadcrumb";
import { navigateBackWithinApp } from "../../utils/navigationHistory";

const AiHostPricing = React.lazy(() => import("./AiHostPricing"));
const UploadFileInput = React.lazy(
  () => import("../../components/UploadFileInput"),
);
const UploadMultipleFilesInput = React.lazy(
  () => import("../../components/UploadMultipleFilesInput"),
);

const steps = ["GOAL", "BASIC DETAILS"];
const DEFAULT_ACTIVATION_TITLE = "Your goal is set... let's get you activated";
const VERIFY_ACTIVATION_TITLE = "Get Yourself Activated...";
const ACTIVATION_TITLE_TYPING_DURATION_MS = 420;
const ACTIVATION_TITLE_INITIAL_CHARS = 4;
const COUNTRIES_NOW_ENDPOINT = "https://countriesnow.space/api/v0.1/countries";
const STATE_CITY_FALLBACK_RADIUS_KM = 25;

const serviceOptions = [
  {
    category: "Addon Apps (Coming Soon)",
    items: [
      "Tickets",
      "Meetings",
      "Tasks",
      "Performance",
      "Visitors",
      "Assets",

      // "Cafe",
    ],
  },
  {
    category: "Addon Modules (Coming Soon)",
    items: [
      "Finance",
      "Sales",
      "HR",

      "Admin",
      "Maintenance",
      "IT",
      // "Cafe",
    ],
  },
  // {
  //   category: "General",
  //   items: ["Calendar", "Access", "Profile"],
  // },
];

const verticalTypeOptions = [
  "Co-working",
  "Co-living",
  "Hostel",
  // "Workation",
  "Meetings",
  "Cafe",
];

const roleOptions = ["Founder", "Manager", "Other"];

const floatingLabelSx = {
  color: "black",
  "&.Mui-focused": { color: "#1976d2" },
  "&.MuiInputLabel-shrink": { color: "#1976d2" },
};

const compactStepFieldSx = {
  position: "relative",
  my: 0,
  "& .MuiFormHelperText-root": {
    position: "absolute",
    top: "100%",
    left: 0,
    mt: "3px",
    mx: 0,
    lineHeight: 1.25,
  },
};

const checkedMenuItemSx = {
  gap: 1,
  px: 2,
  "& .select-option-check": {
    opacity: 0,
    color: "#0BA9EF",
    transition: "opacity 150ms ease",
  },
  "&:hover": {
    bgcolor: "rgba(15, 23, 42, 0.04)",
  },
  "&:hover .select-option-check, &.Mui-selected .select-option-check": {
    opacity: 1,
  },
  "&.Mui-selected": {
    bgcolor: "rgba(14, 165, 233, 0.08)",
    color: "#0284c7",
    fontWeight: 500,
  },
  "&.Mui-selected:hover": {
    bgcolor: "rgba(14, 165, 233, 0.12)",
  },
};

const getFlagIconUrl = (isoCode) =>
  `https://flagcdn.com/24x18/${isoCode.toLowerCase()}.png`;

// country-state-city's phonecode is inconsistent ("355", "+1-684", "+358-18"
// ...) — normalize to a plain "+<callingCode>" for display and comparison.
const getCallingCode = (phonecode) => {
  const raw = String(phonecode || "").replace(/^\+/, "").split("-")[0];
  return raw ? `+${raw}` : "";
};

const isValidSignupEmail = (value = "") => {
  const email = value.trim();
  const invalidMessage = "Enter a valid email address";

  if (!email) return "Email is required";
  if (email.length > 254) return invalidMessage;
  if (!/^[\x21-\x7E]+$/.test(email)) return invalidMessage;

  const emailParts = email.split("@");
  if (emailParts.length !== 2) return invalidMessage;

  const [localPart, domain] = emailParts;
  if (!localPart || !domain) return invalidMessage;
  if (localPart.length > 64 || domain.length > 253) return invalidMessage;
  if (
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    domain.includes("..")
  ) {
    return invalidMessage;
  }
  if (!/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(localPart)) {
    return invalidMessage;
  }

  const domainLabels = domain.split(".");
  if (domainLabels.length < 2) return invalidMessage;

  const labelsAreValid = domainLabels.every((label) =>
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label),
  );
  if (!labelsAreValid) return invalidMessage;

  const tld = domainLabels[domainLabels.length - 1];
  if (!/^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{2,59})$/.test(tld)) {
    return invalidMessage;
  }

  return true;
};

const normalizeLocationName = (value = "") =>
  value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const sortLocationNames = (locations = []) =>
  Array.from(new Set(locations.filter(Boolean).map((item) => item.trim()))).sort(
    (locationA, locationB) => locationA.localeCompare(locationB),
  );

const toNumber = (value) => {
  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) ? parsedValue : null;
};

const getDistanceInKm = (from, to) => {
  const fromLat = toNumber(from?.latitude);
  const fromLng = toNumber(from?.longitude);
  const toLat = toNumber(to?.latitude);
  const toLng = toNumber(to?.longitude);

  if ([fromLat, fromLng, toLat, toLng].some((value) => value === null)) {
    return null;
  }

  const earthRadiusKm = 6371;
  const degreesToRadians = (degrees) => (degrees * Math.PI) / 180;
  const latDistance = degreesToRadians(toLat - fromLat);
  const lngDistance = degreesToRadians(toLng - fromLng);
  const a =
    Math.sin(latDistance / 2) ** 2 +
    Math.cos(degreesToRadians(fromLat)) *
      Math.cos(degreesToRadians(toLat)) *
      Math.sin(lngDistance / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getStateCityNameCandidates = (stateName = "") => {
  const cleanedStateName = stateName.trim();
  if (!cleanedStateName) return [];

  return sortLocationNames([
    cleanedStateName,
    cleanedStateName.replace(/^City of\s+/i, ""),
    cleanedStateName.replace(/^County of\s+/i, ""),
    cleanedStateName.replace(/\s+County Borough$/i, ""),
    cleanedStateName.replace(/\s+Borough Council$/i, ""),
    cleanedStateName.replace(/\s+District Council$/i, ""),
    cleanedStateName.replace(/\s+District$/i, ""),
    cleanedStateName.replace(/\s+County$/i, ""),
  ]);
};

const normalizePlanFromQuery = (plan) => {
  if (!plan || typeof plan !== "string") return "BASIC";

  const normalized = plan.trim().toLowerCase();
  const planMap = {
    basic: "BASIC",
    professional: "PROFESSIONAL",
    customise: "CUSTOMISE",
    customized: "CUSTOMISE",
    customised: "CUSTOMISE",
  };

  return planMap[normalized] || "BASIC";
};

const normalizeBillingCycleFromQuery = (value) =>
  ["monthly", "annual"].includes(String(value || "").trim().toLowerCase())
    ? String(value).trim().toLowerCase()
    : "monthly";

const AiHostSignup = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { auth } = useAuth();
  const onBack = () => {
    // Prefer real in-app history (e.g. moving between steps).
    if (navigateBackWithinApp(navigate)) return;

    // Visitors who arrive via the "Verify Business" redirect land here as a
    // fresh page load, but the listing they clicked from is the previous entry
    // in the browser history. Go back the browser's way so that listing is
    // restored together with its own navigation state (returnTo/breadcrumb) —
    // loading its URL would land on a clean copy whose back button is dead.
    if (cameFromVerify && window.history.length > 1) {
      navigate(-1);
      return;
    }

    // Fallback: the recorded listing, else the host home.
    if (verifyClick?.listingUrl) {
      window.location.href = verifyClick.listingUrl;
      return;
    }
    navigate("/");
  };
  const hostRedirectUrl = `${window.location.origin}/`;

  const signupParams = new URLSearchParams(location.search);
  const requestedStep = signupParams.has("step")
    ? Number(signupParams.get("step"))
    : 1;
  const initialStep = Number.isFinite(requestedStep)
    ? Math.max(0, Math.min(1, requestedStep))
    : 1;
  const [activeStep, setActiveStep] = useState(initialStep);
  // Set when the visitor arrived via "Verify Business" on a wono.co listing:
  // the click id in ?vc= pre-fills (and locks) the company they asked to verify.
  const [activeClickId, setActiveClickId] = useState(
    () => signupParams.get("vc") || "",
  );
  const [verifyClick, setVerifyClick] = useState(null);
  // Fixed at arrival so the title doesn't change if the company is unlocked later.
  const [cameFromVerify] = useState(() => Boolean(signupParams.get("vc")));
  const ACTIVATION_TITLE = cameFromVerify
    ? VERIFY_ACTIVATION_TITLE
    : DEFAULT_ACTIVATION_TITLE;
  const [verticalTypeOpen, setVerticalTypeOpen] = useState(false);
  const [typedActivationTitle, setTypedActivationTitle] = useState(() =>
    initialStep === 1
      ? ACTIVATION_TITLE.slice(0, ACTIVATION_TITLE_INITIAL_CHARS)
      : "",
  );
  const [countriesNowData, setCountriesNowData] = useState([]);
  const [isCountriesNowLoading, setIsCountriesNowLoading] = useState(false);
  const [countriesNowError, setCountriesNowError] = useState("");
  const [emailCheckState, setEmailCheckState] = useState({
    checking: false,
    exists: false,
    error: "",
  });
  const [locationApi, setLocationApi] = useState(null);
  const selectedPlanFromQuery = normalizePlanFromQuery(
    signupParams.get("plan"),
  );
  const [selectedPlan, setSelectedPlan] = useState(selectedPlanFromQuery);
  const [billingCycle, setBillingCycle] = useState(() =>
    normalizeBillingCycleFromQuery(signupParams.get("billingCycle")),
  );
  const countriesNowLoadStartedRef = React.useRef(false);

  // Same live prices shown on the AiHostPricing card (step 0 of this flow) —
  // shares the "publicPlanPricing" query key/cache with it. Returns both the
  // monthly rate and the full yearly (annual) rate.
  const { data: planPricing } = useQuery({
    queryKey: ["publicPlanPricing"],
    queryFn: async () => {
      const response = await publicApi.get("/forms/plan-pricing");
      return response?.data || {};
    },
    staleTime: 5 * 60 * 1000,
  });
  const professionalPlanPriceUsd = planPricing?.professionalPlanPriceUsd;
  const professionalAnnualPlanPriceUsd =
    planPricing?.professionalAnnualPlanPriceUsd;
  const countries = useMemo(
    () => locationApi?.Country?.getAllCountries() || [],
    [locationApi],
  );
  const phoneCodeOptions = useMemo(() => {
    const seen = new Set();
    const options = [];
    countries.forEach((country) => {
      const code = getCallingCode(country.phonecode);
      if (!code || seen.has(code)) return;
      seen.add(code);
      options.push({ code, isoCode: country.isoCode, name: country.name });
    });
    return options.sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1)));
  }, [countries]);

  useEffect(() => {
    let isMounted = true;

    import("country-state-city").then((module) => {
      if (isMounted) {
        setLocationApi(module);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const { control, handleSubmit, trigger, reset, watch, setValue } =
    useForm({
      defaultValues: {
        Goals: selectedPlanFromQuery,
        billingCycle: normalizeBillingCycleFromQuery(
          signupParams.get("billingCycle"),
        ),
        name: "",
        email: "",
        mobile: "",
        contactCode: "",
        country: "",
        role: "",
        state: "",
        city: "",
        companyName: "",
        industry: "",
        verticalType: [],
        companyCountry: "",
        companyState: "",
        companyCity: "",
        // websiteUrl: "",
        // linkedInUrl: "",
        title: "",
        subTitle: "",
        companyLogo: null,
        heroImages: [],
        // CTAButtonText: "",
        // about: [{ text: "" }],
        about: [{ text: "" }, { text: "" }], // 👈 two default paragraphs
        // productTitle: "",
        // galleryTitle: "",
        products: [
          { type: "", name: "", cost: "", description: "", files: [] },
        ],
        gallery: [],
        // testimonialTitle: "",
        contactTitle: "",
        mapUrl: "",
        websiteEmail: "",
        phone: "",
        address: "",
        registeredCompanyName: "",
        copyrightText: "",
        selectedServices: [],
        acceptTerms: false,
      },
    });

  useEffect(() => {
    setValue("Goals", selectedPlan);
  }, [selectedPlan, setValue]);

  useEffect(() => {
    if (!activeClickId) return undefined;
    let active = true;
    const loadVerifyClick = async () => {
      try {
        const response = await publicApi.get(
          `/forms/verify-click/${encodeURIComponent(activeClickId)}`,
        );
        if (!active) return;
        const data = response.data || {};
        setVerifyClick(data);
        setValue("companyName", data.companyName || "");
        if (Array.isArray(data.verticalType) && data.verticalType.length) {
          setValue("verticalType", data.verticalType);
        }
        setValue("companyCountry", data.country || "");
        setValue("companyState", data.state || "");
        setValue("companyCity", data.city || "");
      } catch {
        // Invalid or stale link: carry on as a normal signup.
        if (active) setActiveClickId("");
      }
    };
    loadVerifyClick();
    return () => {
      active = false;
    };
  }, [activeClickId, setValue]);

  const clearVerifyClick = () => {
    setVerifyClick(null);
    setActiveClickId("");
    setValue("companyName", "");
    setValue("verticalType", []);
    setValue("companyCountry", "");
    setValue("companyState", "");
    setValue("companyCity", "");
  };

  useEffect(() => {
    setValue("billingCycle", billingCycle);
  }, [billingCycle, setValue]);

  useEffect(() => {
    if (activeStep !== 1) {
      setTypedActivationTitle("");
      return undefined;
    }

    const initialChars = Math.min(
      ACTIVATION_TITLE_INITIAL_CHARS,
      ACTIVATION_TITLE.length,
    );
    const startTime = performance.now();
    let animationFrameId;

    setTypedActivationTitle(ACTIVATION_TITLE.slice(0, initialChars));

    const animateTyping = (currentTime) => {
      const elapsedTime = currentTime - startTime;
      const progress = Math.min(
        elapsedTime / ACTIVATION_TITLE_TYPING_DURATION_MS,
        1,
      );
      const visibleChars =
        initialChars +
        Math.round((ACTIVATION_TITLE.length - initialChars) * progress);

      setTypedActivationTitle(ACTIVATION_TITLE.slice(0, visibleChars));

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animateTyping);
      }
    };

    animationFrameId = requestAnimationFrame(animateTyping);

    return () => cancelAnimationFrame(animationFrameId);
  }, [activeStep, ACTIVATION_TITLE]);

  useEffect(() => {
    if (!auth?.user) return;

    const {
      fullName,
      name,
      email,
      mobile,
      contactCode,
      contactNumber,
      country,
      countryOfResidence,
      state,
      city,
    } = auth.user;

    setValue("name", fullName || name || "");
    const resolvedEmail = email || "";
    const resolvedContactCode = contactCode || "";
    const resolvedMobile = contactNumber || mobile || "";

    setValue("email", resolvedEmail);
    setValue("contactCode", resolvedContactCode);
    setValue("mobile", resolvedMobile);
    setValue("country", country || countryOfResidence || "");
    setValue("state", state || "");
    setValue("city", city || "");
    setValue("websiteEmail", resolvedEmail);
    setValue(
      "phone",
      [resolvedContactCode, resolvedMobile].filter(Boolean).join(" ").trim(),
    );
  }, [auth, setValue]);

  useEffect(() => {
    return () => {
      if (emailCheckTimerRef.current) {
        clearTimeout(emailCheckTimerRef.current);
      }
    };
  }, []);

  const selectedCountryName = watch("country");
  const selectedStateName = watch("state");
  const contactCode = watch("contactCode");
  const selectedCountry = useMemo(
    () =>
      countries.find((country) => country.name === selectedCountryName) || null,
    [countries, selectedCountryName],
  );
  const selectedState = useMemo(() => {
    if (!selectedCountry || !selectedStateName) return null;

    const states =
      locationApi?.State?.getStatesOfCountry(selectedCountry.isoCode) || [];

    return states.find((state) => state.name === selectedStateName) || null;
  }, [locationApi, selectedCountry, selectedStateName]);

  useEffect(() => {
    if (!selectedCountry || countriesNowLoadStartedRef.current) return;

    countriesNowLoadStartedRef.current = true;
    const controller = new AbortController();

    const fetchCountriesNowData = async () => {
      setIsCountriesNowLoading(true);
      setCountriesNowError("");

      try {
        const response = await fetch(COUNTRIES_NOW_ENDPOINT, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Unable to load city options");
        }

        const payload = await response.json();
        setCountriesNowData(Array.isArray(payload?.data) ? payload.data : []);
      } catch (error) {
        if (error?.name !== "AbortError") {
          setCountriesNowError("City options could not be loaded");
          setCountriesNowData([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsCountriesNowLoading(false);
        }
      }
    };

    fetchCountriesNowData();

    return () => controller.abort();
  }, [selectedCountry]);

  const countriesNowCountryCities = useMemo(() => {
    if (!selectedCountry) return [];

    const matchedCountry = countriesNowData.find((country) => {
      const matchesIsoCode =
        country.iso2?.toUpperCase() === selectedCountry.isoCode;
      const matchesCountryName =
        normalizeLocationName(country.country) ===
        normalizeLocationName(selectedCountry.name);

      return matchesIsoCode || matchesCountryName;
    });

    if (!Array.isArray(matchedCountry?.cities)) return [];

    return sortLocationNames(matchedCountry.cities);
  }, [countriesNowData, selectedCountry]);
  const selectedStateCities = useMemo(() => {
    if (!locationApi || !selectedCountry || !selectedState) return [];

    const stateCities = locationApi.City.getCitiesOfState(
      selectedCountry.isoCode,
      selectedState.isoCode,
    );

    if (stateCities.length) {
      return sortLocationNames(stateCities.map((city) => city.name));
    }

    const countryCities =
      locationApi.City.getCitiesOfCountry(selectedCountry.isoCode) || [];
    const countriesNowCityNames = new Set(
      countriesNowCountryCities.map((city) => normalizeLocationName(city)),
    );
    const nearbyCities = countryCities
      .map((city) => ({
        name: city.name,
        distance: getDistanceInKm(selectedState, city),
      }))
      .filter(({ name, distance }) => {
        if (distance === null || distance > STATE_CITY_FALLBACK_RADIUS_KM) {
          return false;
        }

        return (
          countriesNowCityNames.size === 0 ||
          countriesNowCityNames.has(normalizeLocationName(name))
        );
      })
      .sort((cityA, cityB) => cityA.distance - cityB.distance)
      .map((city) => city.name);

    if (nearbyCities.length) {
      return sortLocationNames(nearbyCities);
    }

    const stateNameCandidates = getStateCityNameCandidates(selectedState.name);
    const countriesNowStateMatches = stateNameCandidates.filter((city) =>
      countriesNowCityNames.has(normalizeLocationName(city)),
    );

    return countriesNowStateMatches.length
      ? countriesNowStateMatches
      : stateNameCandidates;
  }, [countriesNowCountryCities, locationApi, selectedCountry, selectedState]);

  const handleCountryChange = (countryName, onChange) => {
    const country = countries.find((item) => item.name === countryName);
    const phonePrefix = getCallingCode(country?.phonecode);

    onChange(countryName);
    setValue("contactCode", phonePrefix, {
      shouldDirty: true,
      shouldTouch: true,
    });
    setValue("mobile", "", {
      shouldDirty: true,
      shouldTouch: true,
    });
    setValue("state", "");
    setValue("city", "");
  };

  const handleMobileChange = (event, onChange) => {
    const digits = event.target.value.replace(/\D/g, "");

    if (contactCode === "+91" && digits.length > 10) return;
    if (digits.length > 15) return;

    onChange(digits);
  };

  const handlePhoneCodeChange = (code, onChange) => {
    onChange(code);
    setValue("mobile", "", { shouldDirty: true, shouldTouch: true });
  };

  const emailCheckTimerRef = React.useRef(null);
  const emailCheckRequestRef = React.useRef(0);

  const handleEmailChange = (event, onChange) => {
    const value = event.target.value;
    onChange(value);
    const requestId = ++emailCheckRequestRef.current;

    if (emailCheckTimerRef.current) {
      clearTimeout(emailCheckTimerRef.current);
    }

    if (
      !value ||
      !/^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(
        value,
      )
    ) {
      setEmailCheckState({ checking: false, exists: false, error: "" });
      return;
    }

    setEmailCheckState({ checking: true, exists: false, error: "" });

    emailCheckTimerRef.current = setTimeout(async () => {
      try {
        const response = await publicApi.get("/forms/check-host-user-email", {
          params: { email: value },
        });
        if (requestId !== emailCheckRequestRef.current) return;

        setEmailCheckState({
          checking: false,
          exists: Boolean(response.data?.exists),
          error: "",
        });
      } catch {
        if (requestId !== emailCheckRequestRef.current) return;
        setEmailCheckState({
          checking: false,
          exists: false,
          error: "Unable to verify this email right now. Please try again.",
        });
      }
    }, 500);
  };

  // inside your HostSignup or CreateWebsite component:
  const {
    fields: aboutFields,
    append: appendAbout,
    remove: removeAbout,
  } = useFieldArray({ control, name: "about" });

  const {
    fields: productFields,
    append: appendProduct,
    remove: removeProduct,
  } = useFieldArray({ control, name: "products" });

  // const { mutate: register, isLoading: isRegisterLoading } = useMutation({
  //   mutationFn: async (data) => {
  //     const response = await axios.post("form/add-new-b2b-form-submission", {
  //       ...data,
  //       formName: "register",
  //     });

  //     return response.data;
  //   },
  //   onSuccess: (data) => {
  //     toast.success("Form submitted successfully");
  //     reset();
  //   },
  //   onError: (error) => {
  //     toast.error(error.response.data.message);
  //     reset();
  //   },
  // });
  // const { mutate: register, isLoading: isRegisterLoading } = useMutation({
  //   mutationFn: async (fd) => {
  //     const response = await axios.post("forms/register-form-submission", fd, {
  //       headers: { "Content-Type": "multipart/form-data" },
  //     });
  //     return response.data;
  //   },
  //   onSuccess: (data) => {
  //     toast.success("Form submitted successfully");
  //     reset();
  //   },
  //   onError: (error) => {
  //     toast.error(error.response?.data?.message || "Something went wrong");
  //     reset();
  //   },
  // });

  const { mutate: register, isPending: isRegisterLoading } = useMutation({
    mutationFn: async (fd) => {
      const response = await axios.post("forms/register-form-submission", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.data;
    },
    onSuccess: (data) => {
      showSuccessAlert(
        "We've emailed you a link — use the Verify Email button in it to verify your email address.",
        {
          title: "Thank You for Submitting!",
          titleClassName: "swal2-title--activation-request",
        },
      ).then(() => {
        window.location.href = hostRedirectUrl;
      });
      reset();
    },
    // onError: (error) => {
    //   // toast.error(error.response?.data?.message || "Something went wrong");
    //   toast.error(
    //     typeof error.response?.data?.message === "string"
    //       ? error.response.data.message
    //       : error.response?.data?.message?.message || "Something went wrong"
    //   );

    //   reset();
    //   setActiveStep((prev) => prev + 1); // 👈 go to Step 5 after submit (To be removed later)
    // },
    onError: (error) => {
      let message;

      if (error?.response?.status === 413) {
        message =
          "Your upload is too large. Please ensure that upload size is below 4.5 MB and try again.";
      } else if (typeof error?.response?.data?.message === "string") {
        message = error.response.data.message;
      } else {
        message =
          error?.response?.data?.message?.message || "Something went wrong";
      }

      showErrorAlert(message);
      reset();
    },
  });

  const stepFields = [
    [], // Step 1
    [
      "companyName",
      "industry",
      "verticalType",
      "companyCountry",
      "companyState",
      "companyCity",
      // "websiteUrl",
      // "linkedInUrl",
      "Goals",
      "name",
      "email",
      "country",
      "mobile",
      "role",
      "state",
      "city",
    ], // Step 2
    [
      "title",
      "subTitle",
      // "CTAButtonText",
      "about",
      // "productTitle",
      // "galleryTitle",
      // "testimonialTitle",
      "contactTitle",
      "mapUrl",
      "websiteEmail",
      "phone",
      "address",
      "registeredCompanyName",
      "copyrightText",
    ], // Temporary Step 2.5 Website Info ✅
    [], // Step 3
    [], // Step 4
  ];

  const activeFlowStepFields = [
    [],
    [
      "Goals",
      "name",
      "email",
      "country",
      "mobile",
      "role",
      "state",
      "city",
      "companyName",
      "industry",
      "verticalType",
      "companyCountry",
      "companyState",
      "companyCity",
    ],
    [],
  ];

  const handleNext = async () => {
    const fieldsToValidate = activeFlowStepFields[activeStep];
    const isValid = await trigger(fieldsToValidate);
    if (!isValid) return; // stop if invalid

    if (
      emailCheckState.checking ||
      emailCheckState.exists ||
      emailCheckState.error
    ) return;

    setActiveStep((prev) => prev + 1);
  };

  const renderStepFields = () => {
    switch (activeStep) {
      case 0:
        return (
          <>
            <React.Suspense fallback={null}>
              <AiHostPricing
                compact
                startStep={1}
                initialBillingCycle={billingCycle}
                onSelectPlan={(plan) => {
                  const planTitle = plan?.title || "BASIC";
                  const normalizedPlan = normalizePlanFromQuery(planTitle);
                  const nextCycle = normalizeBillingCycleFromQuery(
                    plan?.billingCycle,
                  );
                  setSelectedPlan(normalizedPlan);
                  setBillingCycle(nextCycle);
                  setValue("Goals", normalizedPlan);
                  setValue("billingCycle", nextCycle);
                  const updatedParams = new URLSearchParams(location.search);
                  updatedParams.set("plan", normalizedPlan);
                  updatedParams.set("billingCycle", nextCycle);
                  navigate(
                    `${location.pathname}?${updatedParams.toString()}`,
                    { replace: true },
                  );
                  setActiveStep(1);
                }}
              />
            </React.Suspense>
          </>
        );
      case 1:
        return (
          <>
            <Controller
              name="Goals"
              control={control}
              rules={{ required: "Selected Plan is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  select
                  label="Selected Plan"
                  fullWidth
                  margin="none"
                  sx={compactStepFieldSx}
                  variant="standard"
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                  value={field.value || selectedPlan}
                  InputLabelProps={{ sx: floatingLabelSx }}
                >
                  <MenuItem value="BASIC">BASIC - FREE</MenuItem>
                  <MenuItem value="PROFESSIONAL">
                    {billingCycle === "annual"
                      ? `PROFESSIONAL - $${
                          professionalAnnualPlanPriceUsd ??
                          professionalPlanPriceUsd ??
                          199
                        } / Year`
                      : `PROFESSIONAL - $${professionalPlanPriceUsd ?? 199} / Month`}
                  </MenuItem>
                  <MenuItem value="CUSTOMISE">
                    CUSTOMISE - PERSONALISED
                  </MenuItem>
                </TextField>
              )}
            />
            {/* {selectedPlan === "PROFESSIONAL" && (
              <p className="mt-2 text-[10px] font-medium text-[#8a93a3]">
                {billingCycle === "annual"
                  ? `Billed annually — $${Math.round(
                      professionalAnnualPlanPriceUsd ??
                        (professionalPlanPriceUsd ?? 199) * 12,
                    ).toLocaleString()} for 12 months`
                  : "Billed monthly"}
              </p>
            )} */}
            <Controller
              name="name"
              control={control}
              rules={{ required: "Full Name is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label="Full Name"
                  fullWidth
                  margin="none"
                  sx={compactStepFieldSx}
                  variant="standard"
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                  InputLabelProps={{ sx: floatingLabelSx }}
                />
              )}
            />
            <Controller
              name="email"
              control={control}
              rules={{
                validate: isValidSignupEmail,
              }}
              render={({ field, fieldState }) => {
                const derivedHelperText =
                  fieldState.error?.message ||
                  (emailCheckState.checking
                    ? "Checking email availability..."
                    : emailCheckState.exists
                      ? "This email is already registered. Please use a different email."
                      : emailCheckState.error);

                return (
                  <TextField
                    {...field}
                    label="Email"
                    type="email"
                    fullWidth
                    variant="standard"
                    margin="none"
                    sx={compactStepFieldSx}
                    error={
                      !!fieldState.error ||
                      (!emailCheckState.checking && emailCheckState.exists) ||
                      Boolean(emailCheckState.error)
                    }
                    helperText={derivedHelperText}
                    InputLabelProps={{ sx: floatingLabelSx }}
                    onChange={(event) =>
                      handleEmailChange(event, field.onChange)
                    }
                    onBlur={(event) => {
                      const trimmedEmail = event.target.value.trim();
                      if (trimmedEmail !== event.target.value) {
                        handleEmailChange(
                          { target: { value: trimmedEmail } },
                          field.onChange,
                        );
                      }
                      field.onBlur();
                    }}
                  />
                );
              }}
            />
            <Controller
              name="role"
              control={control}
              rules={{ required: "Role is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  select
                  label="Select Role"
                  fullWidth
                  margin="none"
                  sx={compactStepFieldSx}
                  variant="standard"
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                  value={field.value}
                  InputLabelProps={{ sx: floatingLabelSx }}
                  SelectProps={{
                    renderValue: (value) => value,
                  }}
                >
                  {roleOptions.map((option) => (
                    <MenuItem key={option} value={option} sx={checkedMenuItemSx}>
                      <Box
                        component="span"
                        sx={{
                          width: 16,
                          display: "inline-flex",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <FaCheck
                          size={13}
                          className="select-option-check"
                          aria-hidden="true"
                        />
                      </Box>
                      <Box component="span">{option}</Box>
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Controller
              name="country"
              control={control}
              rules={{ required: "Country is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  select
                  label="Country"
                  fullWidth
                  margin="none"
                  sx={compactStepFieldSx}
                  variant="standard"
                  error={!!fieldState.error}
                  helperText={
                    fieldState.error?.message ||
                    (!countries.length ? "Loading countries..." : undefined)
                  }
                  disabled={!countries.length}
                  InputLabelProps={{ sx: floatingLabelSx }}
                  SelectProps={{
                    renderValue: (value) => {
                      const chosenCountry = countries.find(
                        (country) => country.name === value,
                      );
                      if (!chosenCountry) return value;

                      return (
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1,
                          }}
                        >
                          <img
                            src={getFlagIconUrl(chosenCountry.isoCode)}
                            alt={`${chosenCountry.name} flag`}
                            width={20}
                            height={15}
                            loading="lazy"
                          />
                          <span>{chosenCountry.name}</span>
                        </Box>
                      );
                    },
                  }}
                  onChange={(event) =>
                    handleCountryChange(event.target.value, field.onChange)
                  }
                >
                  {!countries.length && (
                    <MenuItem disabled value="">
                      Loading countries...
                    </MenuItem>
                  )}
                  {countries.map((c) => (
                    <MenuItem key={c.isoCode} value={c.name}>
                      <Box className="flex items-center gap-2">
                        <Box
                          component="img"
                          src={getFlagIconUrl(c.isoCode)}
                          alt={`${c.name} flag`}
                          sx={{ width: 20, height: 15, flexShrink: 0 }}
                          loading="lazy"
                        />
                        <span>{c.name}</span>
                      </Box>
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Box sx={{ display: "flex", gap: 2, width: "100%", mt: 0 }}>
              <Controller
                name="contactCode"
                control={control}
                rules={{ required: "Code is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    select
                    label="Code"
                    fullWidth
                    variant="standard"
                    sx={{ ...compactStepFieldSx, minWidth: 100, maxWidth: 140 }}
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                    InputLabelProps={{ sx: floatingLabelSx }}
                    SelectProps={{
                      renderValue: (value) => {
                        const option = phoneCodeOptions.find(
                          (item) => item.code === value,
                        );
                        if (!option) return value;

                        return (
                          <Box
                            sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                          >
                            <img
                              src={getFlagIconUrl(option.isoCode)}
                              alt={`${option.name} flag`}
                              width={18}
                              height={13}
                              loading="lazy"
                            />
                            <span>{option.code}</span>
                          </Box>
                        );
                      },
                    }}
                    onChange={(event) =>
                      handlePhoneCodeChange(event.target.value, field.onChange)
                    }
                  >
                    {phoneCodeOptions.map((option) => (
                      <MenuItem key={option.isoCode} value={option.code}>
                        <Box
                          component="img"
                          src={getFlagIconUrl(option.isoCode)}
                          alt={`${option.name} flag`}
                          sx={{ width: 18, height: 13, mr: 1, flexShrink: 0 }}
                          loading="lazy"
                        />
                        <span>
                          {option.code} {option.name}
                        </span>
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Controller
                name="mobile"
                control={control}
                rules={{
                  required: "Phone Number is required",
                  pattern: {
                    value: /^[0-9]{7,15}$/,
                    message: "Please enter a valid phone number",
                  },
                  validate: (value) =>
                    contactCode !== "+91" ||
                    value.length <= 10 ||
                    "Indian phone numbers cannot exceed 10 digits",
                }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    type="tel"
                    label="Phone Number"
                    fullWidth
                    variant="standard"
                    sx={compactStepFieldSx}
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                    InputLabelProps={{ sx: floatingLabelSx }}
                    inputProps={{
                      inputMode: "numeric",
                      maxLength: contactCode === "+91" ? 10 : 15,
                    }}
                    onChange={(event) =>
                      handleMobileChange(event, field.onChange)
                    }
                  />
                )}
              />
            </Box>
            <Controller
              name="companyName"
              control={control}
              rules={{ required: "Company Name is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  InputProps={{ readOnly: Boolean(verifyClick) }}
                  label="Company Name"
                  fullWidth
                  margin="none"
                  sx={compactStepFieldSx}
                  variant="standard"
                  error={!!fieldState.error}
                  helperText={
                    fieldState.error?.message ||
                    (verifyClick ? (
                      <>
                        From your wono.co listing ·{" "}
                        <button
                          type="button"
                          onClick={clearVerifyClick}
                          className="text-primary-blue underline"
                        >
                          Not your business?
                        </button>
                      </>
                    ) : undefined)
                  }
                  // While showing the wono.co note, float it under the field
                  // instead of adding a line, so the rows below don't shift.
                  FormHelperTextProps={
                    verifyClick && !fieldState.error
                      ? {
                          sx: {
                            position: "absolute",
                            top: "100%",
                            left: 0,
                            whiteSpace: "nowrap",
                          },
                        }
                      : undefined
                  }
                  InputLabelProps={{ sx: floatingLabelSx }}
                />
              )}
            />
            <Controller
              name="verticalType"
              control={control}
              rules={{
                validate: (value) =>
                  Array.isArray(value) && value.length > 0
                    ? true
                    : "Type of Vertical is required",
              }}
              render={({ field, fieldState }) => (
                <FormControl
                  fullWidth
                  margin="none"
                  sx={compactStepFieldSx}
                  variant="standard"
                  error={!!fieldState.error}
                >
                  <InputLabel sx={floatingLabelSx}>Type of Vertical</InputLabel>
                  <Select
                    multiple
                    name={field.name}
                    open={verticalTypeOpen}
                    onOpen={() => setVerticalTypeOpen(true)}
                    onClose={() => setVerticalTypeOpen(false)}
                    value={field.value || []}
                    onChange={(e) => field.onChange(e.target.value)}
                    onBlur={field.onBlur}
                    inputRef={field.ref}
                    renderValue={(selected) => selected.join(", ")}
                    MenuProps={{
                      PaperProps: {
                        sx: {
                          pb: 0,
                        },
                      },
                    }}
                  >
                    {verticalTypeOptions.map((option) => (
                      <MenuItem key={option} value={option}>
                        <Checkbox
                          checked={(field.value || []).includes(option)}
                        />
                        <ListItemText primary={option} />
                      </MenuItem>
                    ))}
                    <ListSubheader
                      disableSticky
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        px: 1.5,
                        pt: 1,
                        pb: 0,
                        lineHeight: "normal",
                        borderTop: "1px solid",
                        borderColor: "divider",
                        bgcolor: "background.paper",
                      }}
                    >
                      <Button
                        size="small"
                        variant="contained"
                        sx={{
                          minWidth: 72,
                          borderRadius: 999,
                          bgcolor: "#0BA9EF",
                          textTransform: "none",
                          "&:hover": { bgcolor: "#0BA9EF" },
                        }}
                        onClick={(event) => {
                          event.stopPropagation();
                          setVerticalTypeOpen(false);
                        }}
                      >
                        Done
                      </Button>
                    </ListSubheader>
                  </Select>
                  <FormHelperText>{fieldState.error?.message}</FormHelperText>
                </FormControl>
              )}
            />

            <Controller
              name="state"
              control={control}
              rules={{ required: "State is required" }}
              render={({ field, fieldState }) => {
                const countryName = watch("country");
                const countryObj = countries.find(
                  (c) => c.name === countryName,
                );
                const states = countryObj
                  ? locationApi?.State?.getStatesOfCountry(countryObj.isoCode) ||
                    []
                  : [];

                return (
                  <TextField
                    {...field}
                    select
                    label="State"
                    fullWidth
                    margin="none"
                    sx={compactStepFieldSx}
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                    disabled={!countryObj}
                    InputLabelProps={{ sx: floatingLabelSx }}
                    onChange={(e) => {
                      const value = e.target.value;
                      field.onChange(value);
                      setValue("city", "");
                    }}
                  >
                    {states.map((s) => (
                      <MenuItem key={s.isoCode} value={s.name}>
                        {s.name}
                      </MenuItem>
                    ))}
                  </TextField>
                );
              }}
            />
            <Controller
              name="city"
              control={control}
              rules={{ required: "City is required" }}
              render={({ field, fieldState }) => {
                const countryName = watch("country");
                const stateName = watch("state");

                const countryObj = countries.find(
                  (c) => c.name === countryName,
                );
                const cities =
                  countryObj && stateName ? selectedStateCities : [];
                const cityHelperText =
                  fieldState.error?.message ||
                  (!cities.length ? countriesNowError : "");

                return (
                  <TextField
                    {...field}
                    select
                    label="City"
                    fullWidth
                    margin="none"
                    sx={compactStepFieldSx}
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={cityHelperText}
                    disabled={!countryObj || !stateName}
                    InputLabelProps={{ sx: floatingLabelSx }}
                  >
                    {isCountriesNowLoading && !cities.length && (
                      <MenuItem disabled value="">
                        Loading cities...
                      </MenuItem>
                    )}
                    {cities.map((city) => (
                      <MenuItem key={city} value={city}>
                        {city}
                      </MenuItem>
                    ))}
                  </TextField>
                );
              }}
            />
          </>
        );

      case 3:
        return (
          <>
            <div className="col-span-1 lg:col-span-2">
              <h2 className="font-semibold mt-4 text-xl">Website Banner</h2>
            </div>
            <div className="col-span-1 lg:col-span-2 rounded-lg border border-gray-300 p-3 mb-2 grid grid-cols-2 gap-4">
              <Controller
                name="title"
                control={control}
                // rules={{ required: "Website Title is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Website Title"
                    fullWidth
                    margin="none"
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />
              <Controller
                name="subTitle"
                control={control}
                // rules={{ required: "Website Subtitle is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Website Subtitle"
                    fullWidth
                    margin="none"
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />

              {/* Company Logo (single upload) */}
              <Controller
                name="companyLogo"
                control={control}
                render={({ field }) => (
                  <Box
                    sx={{
                      pb: 0.5,
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      // nuke any borders/shadows the custom component may render
                      "& *": {
                        border: "0 !important",
                        boxShadow: "none !important",
                        background: "transparent",
                      },
                    }}
                  >
                    <React.Suspense fallback={null}>
                      <UploadFileInput
                        id="companyLogo"
                        value={field.value}
                        label="Company Logo"
                        onChange={field.onChange}
                      />
                    </React.Suspense>
                  </Box>
                )}
              />

              {/* Hero Images (multiple upload) */}
              <Controller
                name="heroImages"
                control={control}
                render={({ field }) => (
                  <Box
                    sx={{
                      pb: 0.5,
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      "& *": {
                        border: "0 !important",
                        boxShadow: "none !important",
                        background: "transparent",
                      },
                    }}
                  >
                    <React.Suspense fallback={null}>
                      <UploadMultipleFilesInput
                        {...field}
                        name="heroImages"
                        id="heroImages"
                        label="Carousel Images"
                        maxFiles={5}
                        allowedExtensions={[
                          "jpg",
                          "jpeg",
                          "png",
                          "pdf",
                          "webp",
                        ]}
                      />
                    </React.Suspense>
                  </Box>
                )}
              />
            </div>

            {/* <div> */}
            <div className="col-span-1 lg:col-span-2">
              <h3 className="font-semibold mb-2 text-xl mt-4">About Company</h3>
              {aboutFields.map((field, index) => (
                <div
                  key={field.id}
                  className="rounded-lg border border-gray-300 p-3 mb-2"
                >
                  <div className="flex items-center justify-between ">
                    <span className="font-medium">Paragraph {index + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeAbout(index)}
                      className="text-sm text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                  <Controller
                    name={`about.${index}.text`}
                    control={control}
                    // rules={{ required: "About paragraph is required" }}
                    render={({ field, fieldState }) => (
                      <TextField
                        {...field}
                        label="Add Paragraph"
                        fullWidth
                        margin="none"
                        variant="standard"
                        multiline
                        rows={2}
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                      />
                    )}
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={() => appendAbout({ text: "" })}
                className="text-blue-600 text-sm"
              >
                + Add Paragraph
              </button>
            </div>

            {/* <Controller
              name="contactTitle"
              control={control}
              rules={{ required: "Contact Title is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label="Contact Title"
                  fullWidth
                  margin="normal"
                  variant="standard"
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                />
              )}
            /> */}

            {/* Products Section */}
            <div className="col-span-1 lg:col-span-2">
              <h3 className="font-semibold mb-2 text-xl mt-4">Products</h3>

              {productFields.map((field, index) => (
                <div
                  key={field.id}
                  className="rounded-lg border border-gray-300 p-3 mb-2"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium">Product {index + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeProduct(index)}
                      className="text-sm text-red-600"
                    >
                      Remove
                    </button>
                  </div>

                  {/* Grid for first 4 inputs */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Controller
                      name={`products.${index}.name`}
                      control={control}
                      // rules={{ required: "Name is required" }}
                      render={({ field, fieldState }) => (
                        <TextField
                          {...field}
                          label="Product Name"
                          fullWidth
                          margin="none"
                          variant="standard"
                          error={!!fieldState.error}
                          helperText={fieldState.error?.message}
                        />
                      )}
                    />

                    <Controller
                      name={`products.${index}.type`}
                      control={control}
                      render={({ field, fieldState }) => (
                        <TextField
                          {...field}
                          label="Product Type"
                          fullWidth
                          margin="none"
                          variant="standard"
                          error={!!fieldState.error}
                          helperText={fieldState.error?.message}
                        />
                      )}
                    />

                    <Controller
                      name={`products.${index}.description`}
                      control={control}
                      // rules={{ required: "Description is required" }}
                      render={({ field, fieldState }) => (
                        <TextField
                          {...field}
                          label="Product Description"
                          fullWidth
                          margin="normal"
                          variant="standard"
                          // multiline
                          // rows={2}
                          error={!!fieldState.error}
                          helperText={fieldState.error?.message}
                        />
                      )}
                    />

                    <Controller
                      name={`products.${index}.cost`}
                      control={control}
                      // rules={{ required: "Cost is required" }}
                      render={({ field, fieldState }) => (
                        <TextField
                          {...field}
                          label="Product Cost"
                          fullWidth
                          margin="normal"
                          variant="standard"
                          error={!!fieldState.error}
                          helperText={fieldState.error?.message}
                        />
                      )}
                    />
                  </div>

                  {/* Product Images */}
                  <Controller
                    name={`products.${index}.files`}
                    control={control}
                    render={({ field }) => (
                      <React.Suspense fallback={null}>
                        <UploadMultipleFilesInput
                          {...field}
                          name={`products.${index}.files`}
                          id={`products-${index}-files`}
                          label="Product Images"
                          maxFiles={10}
                          allowedExtensions={[
                            "jpg",
                            "jpeg",
                            "png",
                            "pdf",
                            "webp",
                          ]}
                        />
                      </React.Suspense>
                    )}
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  appendProduct({
                    type: "",
                    name: "",
                    cost: "",
                    description: "",
                    files: [],
                  })
                }
                className="text-blue-600 text-sm"
              >
                + Add Product
              </button>
            </div>

            {/* Gallery Section (already there) */}

            {/* Gallery Section */}
            <div className="col-span-1 lg:col-span-2">
              <h3 className="font-semibold mb-2 text-xl mt-4">Gallery</h3>
              <Controller
                name="gallery"
                control={control}
                render={({ field }) => (
                  <React.Suspense fallback={null}>
                    <UploadMultipleFilesInput
                      {...field}
                      name="gallery"
                      id="gallery"
                      label="Gallery Images"
                      maxFiles={40}
                      allowedExtensions={[
                        "jpg",
                        "jpeg",
                        "png",
                        "pdf",
                        "webp",
                      ]}
                    />
                  </React.Suspense>
                )}
              />
            </div>

            <div className="col-span-1 lg:col-span-2">
              <h2 className="font-semibold mt-4 text-xl">Company Contact</h2>
            </div>
            <div className="col-span-1 lg:col-span-2 rounded-lg border border-gray-300 p-3 mb-2 grid grid-cols-2 gap-4">
              <Controller
                name="websiteEmail"
                control={control}
                rules={{
                  // required: "Contact Email is required",
                  pattern: {
                    value:
                      /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/,
                    message: "Invalid email format",
                  },
                }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Contact Email"
                    fullWidth
                    margin="none"
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />

              <Controller
                name="phone"
                control={control}
                // rules={{ required: "Contact Phone is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Contact Phone"
                    fullWidth
                    margin="none"
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />

              <Controller
                name="mapUrl"
                control={control}
                // rules={{
                //   required: "Map URL is required",
                //   validate: (val) => {
                //     const MAP_EMBED_REGEX =
                //       /^https?:\/\/(www\.)?(google\.com|maps\.google\.com)\/maps\/embed(\/v1\/[a-z]+|\?pb=|\/?\?)/i;

                //     const v = (val || "").trim();

                //     return (
                //       MAP_EMBED_REGEX.test(v) ||
                //       "Enter a valid Google Maps *embed* URL (e.g. https://www.google.com/maps/embed?pb=...)"
                //     );
                //   },
                // }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    onChange={(e) => {
                      // auto-extract src if full iframe pasted
                      const extractIframeSrc = (val = "") =>
                        val.match(/src=["']([^"']+)["']/i)?.[1] || val;

                      const raw = e.target.value;
                      const cleaned = extractIframeSrc(raw).trim();

                      field.onChange(cleaned);
                    }}
                    label="Google Map Embed URL"
                    fullWidth
                    margin="normal"
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />

              <Controller
                name="address"
                control={control}
                // rules={{ required: "Address is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Address"
                    fullWidth
                    margin="normal"
                    variant="standard"
                    // multiline
                    // rows={3}
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />

              <Controller
                name="registeredCompanyName"
                control={control}
                // rules={{ required: "Registered Company Name is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Registered Company Name"
                    fullWidth
                    margin="normal"
                    variant="standard"
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />

              <Controller
                name="copyrightText"
                control={control}
                // rules={{ required: "Copyright Text is required" }}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Copyright Text"
                    fullWidth
                    margin="normal"
                    variant="standard"
                    // multiline
                    // rows={2}
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                  />
                )}
              />
            </div>
          </>
        );

      case 4:
        return (
          <>
            <h2 className="font-semibold text-lg pt-4">
              Please Select Your Services
            </h2>
            <Controller
              name="selectedServices"
              control={control}
              defaultValue={["Website Builder", "Lead Generation"]}
              // rules={{
              //   validate: (value) =>
              //     value.length > 0 || "Please select at least one service",
              // }}
              render={({ field, fieldState }) => {
                const mandatoryServices = [
                  "Website Builder",
                  "Lead Generation",
                  "Automated Google Sheets",
                ];

                // Always merge mandatory into value
                const valueWithMandatory = Array.from(
                  new Set([...(field.value || []), ...mandatoryServices]),
                );

                const renderCard = (service, isMandatory) => {
                  const isSelected = valueWithMandatory.includes(service);

                  const handleToggle = () => {
                    if (isMandatory) return;
                    const newValue = isSelected
                      ? valueWithMandatory.filter((s) => s !== service)
                      : [...valueWithMandatory, service];

                    field.onChange(newValue);
                  };

                  return (
                    <Box
                      key={service}
                      onClick={handleToggle}
                      role="checkbox"
                      aria-checked={isSelected}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (
                          (e.key === "Enter" || e.key === " ") &&
                          !isMandatory
                        )
                          handleToggle();
                      }}
                      sx={{
                        border: "1px solid",
                        borderColor: isSelected ? "primary.main" : "divider",
                        borderRadius: 2,
                        p: 2,
                        cursor: isMandatory ? "not-allowed" : "pointer",
                        userSelect: "none",
                        boxShadow: isSelected ? 3 : 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        opacity: isMandatory ? 0.8 : 1,
                      }}
                    >
                      <span className="font-medium">{service}</span>

                      <Checkbox
                        checked={isSelected}
                        disabled={isMandatory}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleToggle();
                        }}
                        inputProps={{
                          "aria-label": `${service} checkbox`,
                        }}
                      />
                    </Box>
                  );
                };

                return (
                  <Box sx={{ mt: 2 }} className="col-span-1 lg:col-span-2">
                    {/* Mandatory Section */}
                    <h3 className="font-semibold mb-2">
                      Your Activated Services
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
                      {mandatoryServices.map((service) =>
                        renderCard(service, true),
                      )}
                    </div>

                    {/* Other Categories */}
                    {serviceOptions.map((group) => (
                      <Box key={group.category} sx={{ mb: 4 }}>
                        <h3 className="font-semibold mb-2">{group.category}</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {group.items.map((service) =>
                            renderCard(service, false),
                          )}
                        </div>
                      </Box>
                    ))}

                    {fieldState.error && (
                      <FormHelperText error>
                        {fieldState.error.message}
                      </FormHelperText>
                    )}
                  </Box>
                );
              }}
            />
          </>
        );

      case 5:
        return (
          <div className="flex flex-col gap-4 col-span-2">
            <h1 className="text-title text-center">Account Activation</h1>
            <div className="space-y-10">
              <div>
                <p>
                  An email has been sent to your email address&nbsp;
                  {/* {"<EMAIL?>"} */}
                  <strong>{watch("email")}</strong> containing all the further
                  process for activating the account.
                </p>
                <p>
                  Our team will reach out to you shortly for more details and
                  will inform you once your website is activated within 48
                  hours.
                </p>
                <br />
                <p>
                  Please let us know if there is any more queries from your
                  side, or you can contact us at : {"response@wono.co"}
                </p>
                <br />
                <p>You will be redirected automatically in 10 seconds.</p>
              </div>
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <div className="h-10 w-10 overflow-hidden">
                    <img src="/logos/gmailLogo.jpg" alt="gmail-logo" />
                  </div>
                  <NavLink
                    to="https://mail.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    Open Gmail
                  </NavLink>
                </div>

                <div className="flex items-center gap-2">
                  <div className="h-10 w-10 overflow-hidden">
                    <img src="/logos/outlookLogo.png" alt="outlook-logo" />
                  </div>
                  <NavLink
                    to="https://outlook.live.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    Open Outlook
                  </NavLink>
                </div>
              </div>

              <div>
                <p>Did not receive an email ? Please check your spam folder.</p>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col justify-start items-center w-full">
      <div className="w-[calc(100%+0.5rem)] -mx-1 bg-white md:w-[calc(100%+3rem)] md:-mx-6 lg:w-[calc(100%+5rem)] lg:-mx-10 xl:w-[calc(100%+12rem)] xl:-mx-24">
        <div className="px-3 md:px-8 lg:px-10 xl:px-12 2xl:px-14">
          <AiStickyBackBreadcrumb
            onBack={onBack}
            breadcrumbs={[]}
            sticky={false}
          />
        </div>
      </div>
      {/* <Stepper
                className="w-full p-0"
                connectorStateColors={true}
                styleConfig={{
                    activeBgColor: "#2196F3", // Blue for the active step
                    completedBgColor: "#4CAF50", // Green for completed steps
                    inactiveBgColor: "#E0E0E0", // Color for inactive steps
                    size: "2.5em", // Step size (Optional)
                    activeTextColor: "#FFFFFF", // Text color for active step
                    completedTextColor: "#FFFFFF", // Text color for completed steps
                    inactiveTextColor: "#000000", // Text color for inactive steps
                    circleFontSize: "1rem", // Font size for step number (Optional)
                    fontFamily: "inherit",
                }}
                connectorStyleConfig={{
                    size: 3, // Thickness of the connector line
                    activeColor: "#4CAF50", // Color of the connector when active
                    completedColor: "#4CAF50", // Color of the connector when completed
                    inactiveColor: "#E0E0E0", // Color of the connector when inactive
                }}
                style={{
                    // paddingTop: 0,
                    textTransform: "uppercase",
                    fontFamily: "Poppins",
                }}
                activeStep={activeStep}
            >
                {steps.map((label, index) => (
                    <Step label={label} key={index} />
                ))}
            </Stepper> */}
      <div
        className={`max-w-5xl mx-auto w-full ${
          activeStep === 1
            ? "md:px-20 lg:px-20 flex flex-col gap-1 lg:gap-16"
            : ""
        }`}
      >
        {/* {activeStep !== 3 && (
          <h1 className="text-title text-center">
            Let's set up your free account
          </h1>
        )} */}
        {activeStep !== 3 && (
          <h1
            className={`text-title text-center ${
              activeStep === 1 ? "min-h-[3rem] font-play mb-5 md:mb-0" : ""
            }`}
          >
            {activeStep === 0 && "Select Your Plan"}
            {activeStep === 1 && typedActivationTitle}
            {/* {activeStep === 2 && "Add your company details"}
                        {activeStep === 3 && "Add Your Website Content"} */}
            {/* {activeStep === 4 && "Activate your account"} */}
          </h1>
        )}

        <form
          key={activeStep}
          className={`${
            activeStep === 0
              ? "block"
              : "grid grid-cols-1 md:grid-cols-2 gap-4 px-4 md:px-0"
          }`}
          // onSubmit={handleSubmit((data) => register(data))}
          // onSubmit={handleSubmit((data) =>
          //   register({ ...data, about: data.about.map((a) => a.text) })
          // )}
          // onSubmit={handleSubmit((values) => {
          //   const fd = new FormData();

          //   // Append all simple fields (skip files/arrays)
          //   Object.entries(values).forEach(([key, val]) => {
          //     if (
          //       key === "companyLogo" ||
          //       key === "heroImages" ||
          //       key === "about" ||
          //       key === "gallery" ||
          //       key === "products"
          //     )
          //       return;
          //     fd.set(key, val);
          //   });

          //   // About
          //   fd.set("about", JSON.stringify(values.about.map((a) => a.text)));
          //   // fd.set("about", values.about.map((a) => a.text).join(","));

          //   // Products metadata
          //   const productsMeta = (values.products || []).map((p) => ({
          //     type: p.type,
          //     name: p.name,
          //     cost: p.cost,
          //     description: p.description,
          //   }));
          //   fd.set("products", JSON.stringify(productsMeta));

          //   // Product images
          //   (values.products || []).forEach((p, i) => {
          //     (p.files || []).forEach((f) => {
          //       fd.append(`productImages_${i}`, f);
          //     });
          //   });

          //   // companyLogo
          //   if (values.companyLogo) {
          //     fd.set("companyLogo", values.companyLogo);
          //   }

          //   // heroImages
          //   fd.delete("heroImages");
          //   (values.heroImages || []).forEach((file) => {
          //     fd.append("heroImages", file);
          //   });

          //   // gallery
          //   fd.delete("gallery");
          //   (values.gallery || []).forEach((file) => {
          //     fd.append("gallery", file);
          //   });

          //   // formName
          //   fd.set("formName", "register");

          //   register(fd);
          // }

          // )}

          onSubmit={handleSubmit((values) => {
            if (
              emailCheckState.checking ||
              emailCheckState.exists ||
              emailCheckState.error
            ) {
              showErrorAlert(
                emailCheckState.exists
                  ? "This email is already registered. Please sign in or use a different email."
                  : emailCheckState.error ||
                    "Please wait while we verify your email.",
              );
              return;
            }

            const fd = new FormData();

            // Utility to ensure required fields always have something
            const withFallback = (val, fallback) =>
              val && val !== "" ? val : fallback;

            // Append simple fields
            Object.entries(values).forEach(([key, val]) => {
              if (
                key === "companyLogo" ||
                key === "heroImages" ||
                key === "about" ||
                key === "gallery" ||
                key === "products" ||
                key === "contactCode" ||
                key === "verticalType"
              )
                return;

              fd.set(key, withFallback(val, "N/A")); // 👈 fallback if empty
            });

            fd.set(
              "mobile",
              [values.contactCode, values.mobile]
                .filter(Boolean)
                .join(" ")
                .trim() || "N/A",
            );
            fd.set("contactCode", withFallback(values.contactCode, "N/A"));
            fd.set("verticalType", JSON.stringify(values.verticalType || []));
            if (verifyClick && activeClickId) {
              fd.set("verifyClickId", activeClickId);
            }
            // About (array → join into text or fallback)
            const aboutArray =
              values.about?.map((a, i) =>
                withFallback(a.text, `About ${i + 1}`),
              ) || [];
            fd.set("about", JSON.stringify(aboutArray));

            // Products metadata (with fallbacks)
            const productsMeta = (values.products || []).map((p, i) => ({
              type: withFallback(p.type, "Default Type"),
              name: withFallback(p.name, `Product ${i + 1}`),
              cost: withFallback(p.cost, "0"),
              description: withFallback(
                p.description,
                "No description provided",
              ),
            }));
            fd.set("products", JSON.stringify(productsMeta));

            // Product images
            (values.products || []).forEach((p, i) => {
              (p.files || []).forEach((f) => {
                fd.append(`productImages_${i}`, f);
              });
            });

            // companyLogo
            if (values.companyLogo) {
              fd.set("companyLogo", values.companyLogo);
            }

            // heroImages
            fd.delete("heroImages");
            (values.heroImages || []).forEach((file) => {
              fd.append("heroImages", file);
            });

            // gallery
            fd.delete("gallery");
            (values.gallery || []).forEach((file) => {
              fd.append("gallery", file);
            });

            // formName
            fd.set("formName", "register");

            register(fd);
          })}
        >
          {renderStepFields()}
          <div className="col-span-1 lg:col-span-2 grid grid-cols-1 items-center gap-4">
            {/* <div className="flex justify-start">
                            {activeStep > 0 && (
                                <GetStartedButton
                                    title="Back"
                                    handleSubmit={() => setActiveStep((prev) => prev - 1)}
                                />
                            )}
                        </div> */}

            <div className="flex justify-center">
              {activeStep !== 0 &&
              activeStep < activeFlowStepFields.length - 2 ? (
                <GetStartedButton title="Next" handleSubmit={handleNext} />
              ) : null}
              {/* {activeStep === stepFields.length - 2 && (
              <div className="flex  justify-center lg:justify-end  items-center w-full">
                <GetStartedButton title="Submit" type={"submit"} />
              </div>
            )}
            {activeStep === stepFields.length - 1 && (
              <div className="flex justify-center lg:justify-end items-center w-full">
                <GetStartedButton
                  title="Go To Home"
                  handleSubmit={() => {
                    // 👉 replace with your actual navigation logic
                    window.location.href = "/";
                  }}
                />
              </div>
            )} */}

              {/* Submit button on 4th step */}
              {/* {activeStep === stepFields.length - 2 && (
              <div className="flex justify-end items-center w-full">
                <GetStartedButton title="Submit" type="submit" />
              </div>
            )} */}

              {activeStep === 1 && (
                <div className="w-full flex flex-col items-center gap-3">
                  <div className="w-full max-w-2xl">
                    <Controller
                      name="acceptTerms"
                      control={control}
                      rules={{
                        validate: (value) =>
                          value ||
                          "You must accept the Terms and Conditions to continue",
                      }}
                      render={({ field, fieldState }) => (
                        <div className="flex flex-col items-center">
                          <FormControlLabel
                            control={
                              <Checkbox
                                checked={Boolean(field.value)}
                                onChange={(event) =>
                                  field.onChange(event.target.checked)
                                }
                                sx={{
                                  color: "#000000",
                                  "&.Mui-checked": { color: "#000000" },
                                }}
                              />
                            }
                            label={
                              <span className="text-sm text-gray-700">
                                I agree to the{" "}
                                <NavLink
                                  to="/terms-and-conditions"
                                  className="text-blue-600 underline"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Terms and Conditions
                                </NavLink>
                                .
                              </span>
                            }
                          />
                          {fieldState.error ? (
                            <p className="mt-1 text-sm text-red-500">
                              {fieldState.error.message}
                            </p>
                          ) : null}
                        </div>
                      )}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={
                      isRegisterLoading ||
                      emailCheckState.checking ||
                      emailCheckState.exists ||
                      Boolean(emailCheckState.error)
                    }
                    variant="contained"
                    sx={{
                      bgcolor: "black",
                      borderRadius: 20,
                      px: { xs: 6, md: 14 },
                      py: 1.5,
                      fontSize: "1rem",
                      fontWeight: "600",
                      textTransform: "none",
                      "&:hover": { bgcolor: "#333" },
                      width: { xs: "100%", md: "auto" },
                    }}
                  >
                    {isRegisterLoading ? "Submitting..." : "Submit"}
                  </Button>
                </div>
              )}

              {/* Go To Home button on 5th step */}
              {/* {activeStep === stepFields.length - 1 && (
              <GetStartedButton
                title="Back"
                handleSubmit={() => setActiveStep((prev) => prev - 1)}
              />
            )} */}
            </div>

            <div />
          </div>
        </form>
      </div>
    </div>
  );
};

export default AiHostSignup;
