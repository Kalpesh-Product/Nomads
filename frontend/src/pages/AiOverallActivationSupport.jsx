import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  MenuItem,
  TextField,
} from "@mui/material";
import { Controller, useForm } from "react-hook-form";
import { Country } from "country-state-city";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import Container from "../components/Container";
import useAuth from "../hooks/useAuth";
import axios from "../utils/axios";
import {
  getCountryNameFromSelectedDestination,
  readSelectedDestination,
} from "../utils/selectedDestinationSession";
import { findCountryByName } from "../utils/countryFlags";
import { Helmet } from "@dr.pogodin/react-helmet";
import { HiCheck } from "react-icons/hi";

import { aiDestinationCards } from "../constants/aiDestinationCards";

const floatingLabelSx = {
  color: "black",
  "&.Mui-focused": { color: "#1976d2" },
  "&.MuiInputLabel-shrink": { color: "#1976d2" },
};

const activationSupportOptions = [
  "Private Family Stay Setup Assistance",
  "Shared / Co-Living Setup Assistance",
  "Private Office Setup Assistance",
  "Co-Working Setup Assistance",
  "Overall New Location Setup Assistance",
  "Not Sure - Need Customised Support",
];

const defaultValues = {
  supportRequired: "",
  fullName: "",
  nationalityOnPassport: "",
  travelCountry: "",
  travelState: "",
  contactCode: "",
  contactNumber: "",
  email: "",
  comments: "",
};

const formatTravelCountry = (country, state) => {
  const trimmedCountry = country?.trim() || "";
  const trimmedState = state?.trim() || "";

  if (!trimmedState) return trimmedCountry;

  return `${trimmedCountry} - ${trimmedState}`;
};

const OVERALL_ACTIVATION_PROMPT =
  "tell us what kind of on-ground activation help you need, and our team will guide you end-to-end.";
const OVERALL_ACTIVATION_HEADING = "Activation Support";
const OVERALL_ACTIVATION_TYPING_SEEN_KEY =
  "wono-overall-activation-typing-seen";
const SUPPORT_QUERY_STALE_TIME = 10 * 60 * 1000;
const SUPPORT_QUERY_GC_TIME = 30 * 60 * 1000;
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

const showSupportSuccessAlert = async (message, options) => {
  const { showSuccessAlert } = await import("../utils/alerts");
  return showSuccessAlert(message, options);
};

const showSupportErrorAlert = async (message) => {
  const { showErrorAlert } = await import("../utils/alerts");
  return showErrorAlert(message);
};

const AiOverallActivationSupport = () => {
  const [typedMessage, setTypedMessage] = useState("");
  const [typedPageHeading, setTypedPageHeading] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { auth } = useAuth();
  const isLoggedIn = Boolean(auth?.user);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const location = useLocation();
  const countries = useMemo(() => Country.getAllCountries(), []);
  const { control, handleSubmit, reset, setValue, watch } = useForm({
    defaultValues,
  });
  const messagePrefix = isLoggedIn
    ? (auth?.user?.fullName?.split(" ")[0] || "User") + ", "
    : "Hey, ";
  const overallActivationPrompt = `${messagePrefix}${OVERALL_ACTIVATION_PROMPT}`;
  const { data: stateWiseDestinations = [] } = useQuery({
    queryKey: ["overall-activation-state-wise-destinations"],
    queryFn: async () => {
      try {
        const response = await axios.get("state-wise-weight");
        return Array.isArray(response?.data?.data) ? response.data.data : [];
      } catch (error) {
        console.error(error?.response?.data?.message);
        return [];
      }
    },
    staleTime: SUPPORT_QUERY_STALE_TIME,
    gcTime: SUPPORT_QUERY_GC_TIME,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const { data: companyCountries = [] } = useQuery({
    queryKey: ["overall-activation-company-countries"],
    queryFn: async () => {
      try {
        const response = await axios.get("company/company-countries");
        return Array.isArray(response?.data?.data) ? response.data.data : [];
      } catch (error) {
        console.error(error?.response?.data?.message);
        return [];
      }
    },
    staleTime: SUPPORT_QUERY_STALE_TIME,
    gcTime: SUPPORT_QUERY_GC_TIME,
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
  const travelCountryOptions = useMemo(() => {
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
  const selectedNationality = watch("nationalityOnPassport");
  const selectedTravelCountry = watch("travelCountry");
  const selectedTravelState = watch("travelState");
  const selectedNationalityCountry = useMemo(
    () =>
      countries.find((country) => country.name === selectedNationality) || null,
    [countries, selectedNationality],
  );

  const { mutate: submitOverallActivationSupport } = useMutation({
    mutationFn: async (formValues) => {
      const response = await axios.post("forms/add-new-b2c-form-submission", {
        ...formValues,
        travelCountry: formatTravelCountry(
          formValues.travelCountry,
          formValues.travelState,
        ),
        sheetName: "AI_Overall_Activation_Support",
      });
      return response.data;
    },
    onSuccess: async (data) => {
      if (data?.warning) {
        console.warn(data.warning);
      }

      await showSupportSuccessAlert(
        "Our team will review your request and get back to you soon.",
        {
          title: "Support Request Submitted!",
        },
      );
      reset(defaultValues);
    },
    onError: (error) => {
      void showSupportErrorAlert(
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
    submitOverallActivationSupport(formValues);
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
        setValue("nationalityOnPassport", userCountry);
      }
    }
  }, [isLoggedIn, auth, setValue]);

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const queryCountry = normalizePrefillValue(queryParams.get("country"));
    const prefilledCountryFromQuery = travelCountryOptions.find(
      (countryName) => normalizePrefillValue(countryName) === queryCountry,
    );
    const destinationCountry =
      prefilledCountryFromQuery ||
      getCountryNameFromSelectedDestination(countries);

    if (!destinationCountry || selectedTravelCountry) return;

    const hasDestination = travelCountryOptions.some(
      (countryName) => countryName === destinationCountry,
    );
    if (!hasDestination) return;

    setValue("travelCountry", destinationCountry, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [
    countries,
    location.search,
    selectedTravelCountry,
    setValue,
    travelCountryOptions,
  ]);

  useEffect(() => {
    if (!selectedTravelCountry || selectedTravelState) return;

    const queryParams = new URLSearchParams(location.search);
    const queryState = normalizePrefillValue(queryParams.get("state"));
    const sessionState = readSelectedDestination()?.city || "";
    const preferredState = queryState || sessionState;

    if (!preferredState) return;

    const matchedDestination = destinationOptions.find(
      (option) =>
        option.country === selectedTravelCountry &&
        normalizePrefillValue(option.state) === preferredState,
    );
    if (!matchedDestination) return;

    setValue("travelState", matchedDestination.state, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [
    destinationOptions,
    location.search,
    selectedTravelCountry,
    selectedTravelState,
    setValue,
  ]);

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
    const hasSeenTypingEffect =
      typeof window !== "undefined" &&
      window.localStorage.getItem(OVERALL_ACTIVATION_TYPING_SEEN_KEY) ===
        "true";

    if (hasSeenTypingEffect) {
      setTypedMessage(overallActivationPrompt);
      setTypedPageHeading(OVERALL_ACTIVATION_HEADING);
      setIsFormVisible(true);
      return;
    }
    setTypedMessage("");
    setTypedPageHeading("");
    setIsFormVisible(false);

    let messageIndex = 0;
    let headingIndex = 0;
    let cleanupHeading = () => {};

    const typeHeading = () => {
      const headingInterval = setInterval(() => {
        headingIndex += 1;
        setTypedPageHeading(OVERALL_ACTIVATION_HEADING.slice(0, headingIndex));

        if (headingIndex >= OVERALL_ACTIVATION_HEADING.length) {
          clearInterval(headingInterval);
          setIsFormVisible(true);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(
              OVERALL_ACTIVATION_TYPING_SEEN_KEY,
              "true",
            );
          }
        }
      }, 1);

      cleanupHeading = () => clearInterval(headingInterval);
    };

    const messageInterval = setInterval(() => {
      messageIndex += 1;
      setTypedMessage(overallActivationPrompt.slice(0, messageIndex));

      if (messageIndex >= overallActivationPrompt.length) {
        clearInterval(messageInterval);
        typeHeading();
      }
    }, 1);

    return () => {
      clearInterval(messageInterval);
      cleanupHeading();
    };
  }, [overallActivationPrompt]);

  const namePortion = typedMessage.slice(0, messagePrefix.length);
  const messagePortion = typedMessage.slice(messagePrefix.length);

  return (
    <div className="bg-white text-black font-sans">
      <Helmet>
        <title>Overall Activation Support for Work &amp; Stay Setup | WONO</title>
        <meta
          name="description"
          content="Get end-to-end activation support from WONO for setting up stays, workspaces and new locations. Access personalised assistance for a smoother work-from-anywhere setup."
        />
        <meta
          name="keywords"
          content="activation support, overall activation support, digital nomad activation support, location setup assistance, new location setup support, work from anywhere setup, remote work setup assistance, digital nomad setup support, relocation setup assistance, end to end setup support, personalised setup assistance, accommodation setup assistance, stay setup support, workspace setup assistance, office setup assistance, coworking setup assistance, co living setup assistance, private stay setup assistance, private office setup support, remote workspace setup, destination setup assistance, on ground support, on ground activation support, relocation assistance for digital nomads, settling in support, remote worker relocation support, international relocation assistance, work and stay setup, digital nomad relocation services, custom activation support, location activation services, remote professional setup assistance"
        />
        <meta
          property="og:title"
          content="Overall Activation Support for Work &amp; Stay Setup | WONO"
        />
        <meta
          property="og:description"
          content="Get end-to-end activation support from WONO for setting up stays, workspaces and new locations. Access personalised assistance for a smoother work-from-anywhere setup."
        />
        <meta property="og:image" content="/images/homepage.jpeg" />
        <meta property="og:type" content="website" />
        <link rel="canonical" href="https://wono.co/overall-activation-support" />
      </Helmet>
      <Container padding={false}>
        <section className="min-h-[60vh] flex items-center justify-center py-0">
          <div className="w-full max-w-5xl md:px-20 lg:px-20">
            <div className="mx-auto mb-0 flex w-full max-w-4xl flex-col items-center gap-0 px-0">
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
                {typedPageHeading}
              </h1>
            </div>
            <Box
              component="form"
              onSubmit={handleSubmit(handleFormSubmit)}
              className={`bg-white p-0 md:p-0 rounded-2xl ${
                isFormVisible ? "visible" : "invisible"
              }`}
            >
              <div className="mt-1 grid grid-cols-1 gap-4 md:mt-2 md:grid-cols-2 md:gap-4">
                <Controller
                  name="supportRequired"
                  control={control}
                  rules={{ required: "Support required is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      select
                      label="Support Required"
                      variant="standard"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      InputLabelProps={{ sx: floatingLabelSx }}
                    >
                      <MenuItem value="" sx={{ fontWeight: 700 }}>
                        Select Support
                      </MenuItem>
                      {activationSupportOptions.map((option) => (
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
                  name="nationalityOnPassport"
                  control={control}
                  rules={{ required: "Nationality on passport is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      select
                      label="Nationality on Passport"
                      variant="standard"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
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
                    name="travelCountry"
                    control={control}
                    rules={{ required: "Travelling Country is required" }}
                    render={({ field, fieldState }) => (
                      <TextField
                        {...field}
                        fullWidth
                        select
                        label="Travelling Country"
                        variant="standard"
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                        InputLabelProps={{ sx: floatingLabelSx }}
                        onChange={(event) => {
                          field.onChange(event.target.value);
                          setValue("travelState", "", {
                            shouldDirty: true,
                            shouldTouch: true,
                          });
                        }}
                      >
                        <MenuItem value="" sx={{ fontWeight: 700 }}>
                          SELECT COUNTRY
                        </MenuItem>
                        {travelCountryOptions.map((countryName) => {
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
                    name="travelState"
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
                        disabled={!selectedTravelCountry}
                        InputLabelProps={{ sx: floatingLabelSx }}
                      >
                        <MenuItem value="" sx={{ fontWeight: 700 }}>
                          {selectedTravelCountry
                            ? "SELECT CITY / STATE"
                            : "SELECT COUNTRY FIRST"}
                        </MenuItem>
                        {destinationOptions
                          .filter(
                            (option) =>
                              option.country === selectedTravelCountry,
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
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                        InputLabelProps={{ sx: floatingLabelSx }}
                        inputProps={{
                          inputMode: "numeric",
                          maxLength:
                            selectedNationalityCountry?.isoCode === "IN"
                              ? 10
                              : 15,
                        }}
                        sx={{ flex: 1 }}
                        onChange={(event) =>
                          field.onChange(event.target.value.replace(/\D/g, ""))
                        }
                      />
                    )}
                  />
                </Box>

                <Controller
                  name="email"
                  control={control}
                  rules={{
                    required: "Email is required",
                    pattern: {
                      value:
                        /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/,
                      message: "Invalid email address",
                    },
                  }}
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
                    {isSubmitting && (
                      <CircularProgress
                        size={16}
                        sx={{ color: "white", mr: 1 }}
                      />
                    )}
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

export default AiOverallActivationSupport;
