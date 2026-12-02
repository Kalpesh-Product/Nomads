import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  InputAdornment,
  MenuItem,
  TextField,
} from "@mui/material";
import { Controller, useForm } from "react-hook-form";
import { Country } from "country-state-city";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import axios from "../utils/axios";
import Container from "../components/Container";
import { aiDestinationCards } from "../constants/aiDestinationCards";
import useAuth from "../hooks/useAuth";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import {
  getCountryNameFromSelectedDestination,
  readSelectedDestination,
} from "../utils/selectedDestinationSession";
import { findCountryByName } from "../utils/countryFlags";
import { HiCheck } from "react-icons/hi";
import { Helmet } from "@dr.pogodin/react-helmet";

const floatingLabelSx = {
  color: "black",
  "&.Mui-focused": { color: "#1976d2" },
  "&.MuiInputLabel-shrink": { color: "#1976d2" },
};

const defaultValues = {
  visaType: "",
  fullName: "",
  nationality: "",
  travellingCountry: "",
  travellingState: "",
  travelDate: "",
  travellers: 1,
  email: "",
  contactCode: "",
  contactNumber: "",
  comments: "",
};

const VISA_TYPE_OPTIONS = [
  "Explore / Travel",
  "Work Remotely",
  "Get a Job Abroad",
  "Study Abroad",
  "Start or Expand a Business",
  "Relocate / Settle Long-Term",
  "Move with Family",
  "Not Sure - Need Recommendation",
];

const VISA_SUPPORT_PROMPT =
  "tell us about your travel plans and we will help you navigate the visa process with confidence.";
const VISA_SUPPORT_HEADING = "Visa Support";
const VISA_SUPPORT_TYPING_SEEN_KEY = "wono-visa-support-typing-seen";
const VISA_SUPPORT_QUERY_STALE_TIME = 10 * 60 * 1000;
const VISA_SUPPORT_QUERY_GC_TIME = 30 * 60 * 1000;
const getFlagIconUrl = (isoCode) =>
  `https://flagcdn.com/24x18/${isoCode.toLowerCase()}.png`;
const normalizePrefillValue = (value) => value?.trim().toLowerCase() || "";
const getDestinationDisplayName = (destination = {}) =>
  destination.title?.trim() || destination.state?.trim() || "";

const tickMenuItemSx = {
  "& .tick-icon": { opacity: 0, color: "#1976d2" },
  "&:hover .tick-icon": { opacity: 1 },
  "&.Mui-selected .tick-icon": { opacity: 1 },
  "&.Mui-selected:hover .tick-icon": { opacity: 1 },
};

const formatTravellingCountry = (country, state) => {
  const trimmedCountry = country?.trim() || "";
  const trimmedState = state?.trim() || "";

  if (!trimmedState) return trimmedCountry;

  return `${trimmedCountry} - ${trimmedState}`;
};

const loadSweetAlert = () =>
  import("sweetalert2").then((module) => module.default);

const showVisaSupportErrorAlert = async (message) => {
  const { showErrorAlert } = await import("../utils/alerts");
  return showErrorAlert(message);
};

const AiVisaSupport = () => {
  const [typedMessage, setTypedMessage] = useState("");
  const [typedVisaHeading, setTypedVisaHeading] = useState("");
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { auth } = useAuth();
  const axiosPrivate = useAxiosPrivate();
  const isLoggedIn = Boolean(auth?.user);
  const navigate = useNavigate();
  const location = useLocation();
  const { control, handleSubmit, reset, setValue, watch } = useForm({
    defaultValues,
  });
  const messagePrefix = isLoggedIn
    ? (auth?.user?.fullName?.split(" ")[0] || "User") + ", "
    : "Hey, ";
  const visaSupportPrompt = `${messagePrefix}${VISA_SUPPORT_PROMPT}`;
  const countries = useMemo(() => Country.getAllCountries(), []);
  const { data: stateWiseDestinations = [] } = useQuery({
    queryKey: ["visa-support-state-wise-destinations"],
    queryFn: async () => {
      try {
        const response = await axios.get("state-wise-weight");
        return Array.isArray(response?.data?.data) ? response.data.data : [];
      } catch (error) {
        console.error(error?.response?.data?.message);
        return [];
      }
    },
    staleTime: VISA_SUPPORT_QUERY_STALE_TIME,
    gcTime: VISA_SUPPORT_QUERY_GC_TIME,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const { data: companyCountries = [] } = useQuery({
    queryKey: ["visa-support-company-countries"],
    queryFn: async () => {
      try {
        const response = await axios.get("company/company-countries");
        return Array.isArray(response?.data?.data) ? response.data.data : [];
      } catch (error) {
        console.error(error?.response?.data?.message);
        return [];
      }
    },
    staleTime: VISA_SUPPORT_QUERY_STALE_TIME,
    gcTime: VISA_SUPPORT_QUERY_GC_TIME,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const destinationOptions = useMemo(() => {
    const sourceDestinations = stateWiseDestinations.length
      ? stateWiseDestinations
      : aiDestinationCards.map((destination) => ({
          state: destination.city,
          country: destination.country,
          continent: destination.continent,
        }));

    return sourceDestinations
      .map((destination) => ({
        state: destination.state?.trim() || "",
        title: getDestinationDisplayName(destination),
        country: destination.country?.trim() || "",
        continent: destination.continent?.trim() || "",
      }))
      .filter((destination) => destination.state && destination.country);
  }, [stateWiseDestinations]);

  const destinationCountries = useMemo(
    () =>
      Array.from(
        new Set(destinationOptions.map((option) => option.country)),
      ).sort(),
    [destinationOptions],
  );
  const travellingCountryOptions = useMemo(() => {
    const sourceCountries = companyCountries.length
      ? companyCountries
      : destinationCountries;

    return Array.from(
      new Set(
        sourceCountries
          .map((countryName) => countryName?.trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [companyCountries, destinationCountries]);
  const selectedNationality = watch("nationality");
  const selectedTravellingCountry = watch("travellingCountry");
  const selectedTravellingState = watch("travellingState");
  const selectedNationalityCountry = useMemo(
    () =>
      countries.find((country) => country.name === selectedNationality) || null,
    [countries, selectedNationality],
  );

  const navigateToThankYou = (choice, travellingCountry, travellingState) => {
    const selectedDestination = destinationOptions.find(
      (option) =>
        (travellingState ? option.state === travellingState : false) ||
        option.state === travellingCountry ||
        option.country.toLowerCase() === travellingCountry?.toLowerCase(),
    );

    // Fallback search: if no direct state match, check if any destination has this as its country to get continent
    const countryFallback = !selectedDestination
      ? aiDestinationCards.find(
          (dest) =>
            dest.country.toLowerCase() === travellingCountry?.toLowerCase(),
        )
      : null;

    const destinationState = selectedDestination?.state?.toLowerCase() || "";
    const destinationCountry =
      selectedDestination?.country?.toLowerCase() ||
      travellingCountry?.toLowerCase() ||
      "";
    const destinationContinent =
      selectedDestination?.continent?.toLowerCase() ||
      countryFallback?.continent?.toLowerCase() ||
      "";

    navigate(
      `/visa-support/thank-you?choice=${choice}&state=${encodeURIComponent(destinationState)}&country=${encodeURIComponent(destinationCountry)}&continent=${encodeURIComponent(destinationContinent)}&destination=${encodeURIComponent(travellingCountry || "")}`,
    );
  };

  const { mutate: submitVisaSupport } = useMutation({
    mutationFn: async (formValues) => {
      const payload = {
        visaType: formValues.visaType,
        fullName: formValues.fullName,
        nationality: formValues.nationality,
        travellingCountry: formatTravellingCountry(
          formValues.travellingCountry,
          formValues.travellingState,
        ),
        travelDate: formValues.travelDate,
        travellers: Number(formValues.travellers),
        email: formValues.email,
        contactCode: formValues.contactCode,
        contactNumber: formValues.contactNumber,
        comments: formValues.comments,
        sheetName: "AI_Visa_Support",
      };

      if (isLoggedIn) {
        const clientRequestId = globalThis.crypto?.randomUUID?.() || `visa-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const response = await axiosPrivate.post("visa-support/cases", { ...payload, clientRequestId });
        return response.data;
      }

      const response = await axios.post("forms/add-new-b2c-form-submission", payload);
      return response.data;
    },
    onSuccess: async (result, formValues) => {
      if (isLoggedIn && result?.data?.caseRef) {
        reset(defaultValues);
        navigate(`/visa-support/case/${result.data.caseRef}`);
        return;
      }
      const Swal = await loadSweetAlert();
      await Swal.fire({
        title: "Visa Support Request Submitted!",
        text: "Choose how you’d like to continue with your visa support.",
        icon: "success",
        showCancelButton: true,
        confirmButtonText: "Need Custom Solution",
        cancelButtonText: "Browse Options Yourself",
        reverseButtons: true,
        cancelButtonColor: "#000000",
        confirmButtonColor: "#0BA9EF",
        customClass: {
          popup: "swal2-popup--rounded swal2-popup--visa-support",
          title: "swal2-title--serif",
          actions: "swal2-actions--visa-support",
          confirmButton: "swal2-button--pill",
          cancelButton: "swal2-button--pill",
        },
      });
      navigateToThankYou(
        "get-back-to-me",
        formValues.travellingCountry || "",
        formValues.travellingState || "",
      );
      reset(defaultValues);
    },
    onError: (error) => {
      void showVisaSupportErrorAlert(
        error?.response?.data?.message ||
          "Something went wrong while submitting your request.",
      );
    },
    onSettled: () => {
      setIsSubmitting(false);
    },
  });

  const handleFormSubmit = (formValues) => {
    setIsSubmitting(true);
    submitVisaSupport(formValues);
  };

  const handleNationalityChange = (countryName, onChange) => {
    const country = countries.find((item) => item.name === countryName);
    const phonePrefix = country?.phonecode ? `+${country.phonecode}` : "";

    onChange(countryName);
    setValue("contactCode", phonePrefix, {
      shouldDirty: true,
      shouldTouch: true,
    });
    setValue("contactNumber", "", {
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  useEffect(() => {
    if (isLoggedIn && auth?.user) {
      const {
        fullName,
        email,
        contactCode,
        contactNumber,
        country,
        countryOfResidence,
      } = auth.user;
      setValue("fullName", fullName || "");
      setValue("email", email || "");
      setValue("contactCode", contactCode || "");
      setValue("contactNumber", contactNumber || "");
      const userCountry = country || countryOfResidence;
      if (userCountry) {
        setValue("nationality", userCountry);
      }
    }
  }, [isLoggedIn, auth, setValue]);

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const queryCountry = normalizePrefillValue(queryParams.get("country"));
    const prefilledCountryFromQuery = travellingCountryOptions.find(
      (countryName) => normalizePrefillValue(countryName) === queryCountry,
    );
    const destinationCountry =
      prefilledCountryFromQuery ||
      getCountryNameFromSelectedDestination(countries);

    if (!destinationCountry || selectedTravellingCountry) return;

    const hasDestination = travellingCountryOptions.some(
      (countryName) => countryName === destinationCountry,
    );
    if (!hasDestination) return;

    setValue("travellingCountry", destinationCountry, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [
    countries,
    location.search,
    selectedTravellingCountry,
    setValue,
    travellingCountryOptions,
  ]);

  useEffect(() => {
    if (!selectedTravellingCountry || selectedTravellingState) return;

    const queryParams = new URLSearchParams(location.search);
    const queryState = normalizePrefillValue(queryParams.get("state"));
    const sessionState = readSelectedDestination()?.city || "";
    const preferredState = queryState || sessionState;

    if (!preferredState) return;

    const matchedDestination = destinationOptions.find(
      (option) =>
        option.country === selectedTravellingCountry &&
        normalizePrefillValue(option.state) === preferredState,
    );

    if (!matchedDestination) return;

    setValue("travellingState", matchedDestination.state, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [
    destinationOptions,
    location.search,
    selectedTravellingCountry,
    selectedTravellingState,
    setValue,
  ]);

  useEffect(() => {
    const hasSeenTypingEffect =
      typeof window !== "undefined" &&
      window.localStorage.getItem(VISA_SUPPORT_TYPING_SEEN_KEY) === "true";

    if (hasSeenTypingEffect) {
      setTypedMessage(visaSupportPrompt);
      setTypedVisaHeading(VISA_SUPPORT_HEADING);
      setIsFormVisible(true);
      return;
    }
    setTypedMessage("");
    setTypedVisaHeading("");
    setIsFormVisible(false);

    let messageIndex = 0;
    let visaHeadingIndex = 0;
    let cleanupHeading = () => {};

    const typeVisaHeading = () => {
      const headingInterval = setInterval(() => {
        visaHeadingIndex += 1;
        setTypedVisaHeading(VISA_SUPPORT_HEADING.slice(0, visaHeadingIndex));

        if (visaHeadingIndex >= VISA_SUPPORT_HEADING.length) {
          clearInterval(headingInterval);
          setIsFormVisible(true);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(VISA_SUPPORT_TYPING_SEEN_KEY, "true");
          }
        }
      }, 1);

      cleanupHeading = () => clearInterval(headingInterval);
    };

    const messageInterval = setInterval(() => {
      messageIndex += 1;
      setTypedMessage(visaSupportPrompt.slice(0, messageIndex));

      if (messageIndex >= visaSupportPrompt.length) {
        clearInterval(messageInterval);
        typeVisaHeading();
      }
    }, 1);

    return () => {
      clearInterval(messageInterval);
      cleanupHeading();
    };
  }, [visaSupportPrompt]);

  const namePortion = typedMessage.slice(0, messagePrefix.length);
  const messagePortion = typedMessage.slice(messagePrefix.length);

  return (
    <div className="bg-white text-black font-sans">
      <Helmet>
        <title>
          Visa Support for Digital Nomads &amp; Remote Workers | WONO
        </title>
        <meta
          name="description"
          content="Get visa support for international travel, remote work and relocation with WONO. Access guidance designed to help digital nomads and remote professionals navigate visa requirements."
        />
        <meta
          name="keywords"
          content="visa support, digital nomad visa support, visa assistance, visa assistance for digital nomads, remote worker visa support, digital nomad visa, remote work visa, visa guidance, international visa support, visa services for digital nomads, visa help for remote workers, travel visa assistance, relocation visa support, visa requirements for digital nomads, remote work visa assistance, work from anywhere visa, international remote work visa, nomad visa assistance, visa application guidance, visa application support, visa documentation assistance, visa process support, global visa assistance, destination visa requirements, digital nomad relocation, international relocation support, visa help abroad, remote professional visa, global mobility support, travel documentation support"
        />
        <meta
          property="og:title"
          content="Visa Support for Digital Nomads &amp; Remote Workers | WONO"
        />
        <meta
          property="og:description"
          content="Get visa support for international travel, remote work and relocation with WONO. Access guidance designed to help digital nomads and remote professionals navigate visa requirements."
        />
        <meta property="og:image" content="/images/visa-support.jpeg" />
        <meta property="og:type" content="website" />
        <link rel="canonical" href="https://wono.co/visa-support" />
      </Helmet>
      <Container padding={false}>
        <section className="min-h-[60vh] flex items-center justify-center py-0">
          <div className="w-full max-w-5xl md:px-20 lg:px-20">
            <div className="mx-auto mb-0 flex w-full max-w-4xl flex-col items-center gap-0">
              <p className="min-h-[2.75rem] w-full text-left font-play text-[0.95rem] leading-relaxed text-gray-800 sm:min-h-[3.25rem] sm:text-[1rem]">
                {messagePrefix ? (
                  <>
                    <span className="text-primary-blue">{namePortion}</span>
                    {messagePortion}
                  </>
                ) : (
                  typedMessage
                )}
              </p>

              <h1 className="ai-phone-form-title text-hero min-h-[3rem] text-center font-play">
                {typedVisaHeading}
              </h1>
            </div>

            <Box
              component="form"
              onSubmit={handleSubmit(handleFormSubmit)}
              className={`bg-white p-0 md:p-0 rounded-2xl ${
                isFormVisible ? "visible" : "invisible"
              }`}
            >
              <div className="mt-1 grid grid-cols-1 gap-4 md:mt-2 md:grid-cols-2">
                <Controller
                  name="visaType"
                  control={control}
                  rules={{ required: "Visa type is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="VISA Type"
                      variant="standard"
                      select
                      InputLabelProps={{ sx: floatingLabelSx }}
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                    >
                      <MenuItem value="" sx={{ fontWeight: 700 }}>
                        SELECT VISA TYPE
                      </MenuItem>
                      {VISA_TYPE_OPTIONS.map((option) => (
                        <MenuItem
                          key={option}
                          value={option}
                          sx={tickMenuItemSx}
                        >
                          <Box className="flex w-full items-center gap-2">
                            <HiCheck className="tick-icon" size={16} />
                            <span>{option}</span>
                          </Box>
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />

                <Controller
                  name="fullName"
                  control={control}
                  rules={{ required: "Full name is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Full Name"
                      variant="standard"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      InputLabelProps={{ sx: floatingLabelSx }}
                    />
                  )}
                />

                <Controller
                  name="nationality"
                  control={control}
                  rules={{ required: "Nationality is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Nationality on Passport"
                      variant="standard"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      select
                      InputLabelProps={{ sx: floatingLabelSx }}
                      SelectProps={{
                        renderValue: (value) => {
                          const selectedCountry = countries.find(
                            (country) => country.name === value,
                          );

                          if (!selectedCountry) {
                            return value;
                          }

                          return (
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <img
                                src={getFlagIconUrl(selectedCountry.isoCode)}
                                alt={`${selectedCountry.name} flag`}
                                width={20}
                                height={15}
                                loading="lazy"
                              />
                              <span>{selectedCountry.name}</span>
                            </Box>
                          );
                        },
                      }}
                      onChange={(event) =>
                        handleNationalityChange(
                          event.target.value,
                          field.onChange,
                        )
                      }
                    >
                      <MenuItem value="" sx={{ fontWeight: 700 }}>
                        SELECT COUNTRY
                      </MenuItem>
                      {countries.map((country) => (
                        <MenuItem
                          key={country.isoCode}
                          value={country.name}
                          sx={tickMenuItemSx}
                        >
                          <Box className="flex w-full items-center gap-2">
                            <HiCheck className="tick-icon" size={16} />
                            <Box className="flex items-center gap-1">
                              <Box
                                component="img"
                                src={getFlagIconUrl(country.isoCode)}
                                alt={`${country.name} flag`}
                                sx={{ width: 20, height: 15, flexShrink: 0 }}
                                loading="lazy"
                              />
                              <span>{country.name}</span>
                            </Box>
                          </Box>
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />

                <Box sx={{ display: "flex", gap: 2, width: "100%" }}>
                  <Controller
                    name="travellingCountry"
                    control={control}
                    rules={{ required: "Travelling country is required" }}
                    render={({ field, fieldState }) => (
                      <TextField
                        {...field}
                        fullWidth
                        label="Travelling Country"
                        variant="standard"
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                        select
                        InputLabelProps={{ sx: floatingLabelSx }}
                        onChange={(event) => {
                          field.onChange(event.target.value);
                          setValue("travellingState", "", {
                            shouldDirty: true,
                            shouldTouch: true,
                          });
                        }}
                      >
                        <MenuItem value="" sx={{ fontWeight: 700 }}>
                          SELECT COUNTRY
                        </MenuItem>
                        {travellingCountryOptions.map((countryName) => {
                          const country = findCountryByName(
                            countries,
                            countryName,
                          );
                          return (
                            <MenuItem
                              key={country?.isoCode || countryName}
                              value={countryName}
                              sx={tickMenuItemSx}
                            >
                              <Box className="flex w-full items-center gap-2">
                                <HiCheck className="tick-icon" size={16} />
                                <Box className="flex items-center gap-1">
                                  {country?.isoCode && (
                                    <Box
                                      component="img"
                                      src={getFlagIconUrl(country.isoCode)}
                                      alt={`${countryName} flag`}
                                      sx={{
                                        width: 20,
                                        height: 15,
                                        flexShrink: 0,
                                      }}
                                      loading="lazy"
                                    />
                                  )}
                                  <span>{countryName}</span>
                                </Box>
                              </Box>
                            </MenuItem>
                          );
                        })}
                      </TextField>
                    )}
                  />

                  <Controller
                    name="travellingState"
                    control={control}
                    render={({ field, fieldState }) => (
                      <TextField
                        {...field}
                        fullWidth
                        label="Travelling City / State"
                        variant="standard"
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                        select
                        disabled={!selectedTravellingCountry}
                        InputLabelProps={{ sx: floatingLabelSx }}
                      >
                        <MenuItem value="" sx={{ fontWeight: 700 }}>
                          {selectedTravellingCountry
                            ? "SELECT CITY / STATE"
                            : "SELECT COUNTRY FIRST"}
                        </MenuItem>
                        {destinationOptions
                          .filter(
                            (option) =>
                              option.country === selectedTravellingCountry,
                          )
                          .map((destinationOption) => (
                            <MenuItem
                              key={`${destinationOption.state}-${destinationOption.country}`}
                              value={destinationOption.state}
                              sx={tickMenuItemSx}
                            >
                              <Box className="flex w-full items-center gap-2">
                                <HiCheck className="tick-icon" size={16} />
                                <span>
                                  {destinationOption.title ||
                                    destinationOption.state}
                                </span>
                              </Box>
                            </MenuItem>
                          ))}
                      </TextField>
                    )}
                  />
                </Box>

                <Controller
                  name="travelDate"
                  control={control}
                  rules={{ required: "Travel date is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Travel Date"
                      variant="standard"
                      type="date"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      InputLabelProps={{ shrink: true, sx: floatingLabelSx }}
                      inputProps={{
                        min: new Date().toISOString().slice(0, 10),
                      }}
                    />
                  )}
                />

                <Controller
                  name="travellers"
                  control={control}
                  rules={{
                    required: "Number of people travelling is required",
                    min: { value: 1, message: "At least one traveller is required" },
                    max: { value: 50, message: "Please enter 50 travellers or fewer" },
                  }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="No. of People Travelling"
                      variant="standard"
                      type="number"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      InputLabelProps={{ sx: floatingLabelSx }}
                      inputProps={{ min: 1, max: 50, inputMode: "numeric" }}
                    />
                  )}
                />

                <Box sx={{ display: "flex", gap: 2, width: "100%" }}>
                  <Controller
                    name="contactCode"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Code"
                        variant="standard"
                        InputLabelProps={{ sx: floatingLabelSx }}
                        InputProps={{
                          startAdornment:
                            selectedNationalityCountry?.isoCode ? (
                              <InputAdornment position="start">
                                <Box
                                  component="img"
                                  src={getFlagIconUrl(
                                    selectedNationalityCountry.isoCode,
                                  )}
                                  alt={`${selectedNationalityCountry.name} flag`}
                                  sx={{ width: 20, height: 15, flexShrink: 0 }}
                                  loading="lazy"
                                />
                              </InputAdornment>
                            ) : null,
                        }}
                        inputProps={{ readOnly: true }}
                        sx={{ width: "20%" }}
                      />
                    )}
                  />
                  <Box
                    sx={{
                      width: "1px",
                      height: "100%",
                      backgroundColor: "#ccc",
                    }}
                  />
                  <Controller
                    name="contactNumber"
                    control={control}
                    rules={{
                      required: "Contact number is required",
                      pattern: {
                        value: /^[0-9]{7,15}$/,
                        message: "Please enter a valid phone number",
                      },
                      validate: (value) =>
                        selectedNationalityCountry?.isoCode !== "IN" ||
                        value.length <= 10 ||
                        "Indian phone numbers cannot exceed 10 digits",
                    }}
                    render={({ field, fieldState }) => (
                      <TextField
                        {...field}
                        fullWidth
                        label="Contact Number"
                        variant="standard"
                        type="tel"
                        InputLabelProps={{ sx: floatingLabelSx }}
                        inputProps={{
                          inputMode: "numeric",
                          maxLength:
                            selectedNationalityCountry?.isoCode === "IN"
                              ? 10
                              : 15,
                        }}
                        sx={{ flex: 1 }}
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                      />
                    )}
                  />
                </Box>

                <Controller
                  name="email"
                  control={control}
                  rules={{ required: "Email is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Email Address"
                      variant="standard"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      InputLabelProps={{ sx: floatingLabelSx }}
                    />
                  )}
                />

                <div className="md:col-span-2">
                  <Controller
                    name="comments"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        fullWidth
                        multiline
                        minRows={3}
                        label="Additional Comments"
                        variant="standard"
                        InputLabelProps={{ sx: floatingLabelSx }}
                      />
                    )}
                  />
                </div>

                <div className="pt-2 md:col-span-2 text-center">
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={isSubmitting}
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
                    {isSubmitting ? "Submitting..." : "Submit"}
                  </Button>
                </div>
              </div>
            </Box>
          </div>
        </section>
      </Container>
    </div>
  );
};

export default AiVisaSupport;
