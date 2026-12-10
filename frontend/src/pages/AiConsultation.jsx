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
import { HiCheck } from "react-icons/hi";
import { aiDestinationCards } from "../constants/aiDestinationCards";
import { Helmet } from "@dr.pogodin/react-helmet";

const floatingLabelSx = {
  color: "black",
  "&.Mui-focused": { color: "#1976d2" },
  "&.MuiInputLabel-shrink": { color: "#1976d2" },
};

const supportOptions = [
  "Private Office / Co-Working Setup",
  "Private Home / Shared Stay Setup",
  "Business Expansion to New Country",
  "Company Compliance & Filings",
  "Accounting & Bookkeeping Services",
  "Tax Advisory & Structuring",
  "GST / VAT Registration & Filing",
  "Legal Documentation / Agreements",
  "Corporate Bank Account Opening",
  "Business Structuring Consultation",
  "Not Sure - Need Customised Support",
];

const defaultValues = {
  supportRequired: "",
  fullName: "",
  currentCountry: "",
  consultationCountry: "",
  consultationState: "",
  contactCode: "",
  contactNumber: "",
  email: "",
  comments: "",
};

const CONSULTATION_PROMPT =
  "share your consultation requirements and we will connect you with the right expert support.";
const CONSULTATION_HEADING = "Consultation Support";
const CONSULTATION_TYPING_SEEN_KEY = "wono-consultation-typing-seen";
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

const formatCountryWithState = (country, state) => {
  const trimmedCountry = country?.trim() || "";
  const trimmedState = state?.trim() || "";

  if (!trimmedState) return trimmedCountry;

  return `${trimmedCountry} - ${trimmedState}`;
};

const showSupportSuccessAlert = async (message, options) => {
  const { showSuccessAlert } = await import("../utils/alerts");
  return showSuccessAlert(message, options);
};

const showSupportErrorAlert = async (message) => {
  const { showErrorAlert } = await import("../utils/alerts");
  return showErrorAlert(message);
};

const AiConsultation = () => {
  const [typedMessage, setTypedMessage] = useState("");
  const [typedPageHeading, setTypedPageHeading] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { auth } = useAuth();
  const isLoggedIn = Boolean(auth?.user);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const location = useLocation();
  const countries = useMemo(() => Country.getAllCountries(), []);
  const { data: stateWiseDestinations = [] } = useQuery({
    queryKey: ["consultation-state-wise-destinations"],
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
    queryKey: ["consultation-company-countries"],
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
  const consultationCountryOptions = useMemo(() => {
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
  const { handleSubmit, control, reset, setValue, watch } = useForm({
    defaultValues,
  });
  const selectedCountry = watch("currentCountry");
  const consultationCountry = watch("consultationCountry");
  const consultationState = watch("consultationState");
  const selectedCountryData = useMemo(
    () => countries.find((country) => country.name === selectedCountry) || null,
    [countries, selectedCountry],
  );
  const messagePrefix = isLoggedIn
    ? (auth?.user?.fullName?.split(" ")[0] || "User") + ", "
    : "Hey, ";
  const consultationPrompt = `${messagePrefix}${CONSULTATION_PROMPT}`;

  const { mutate: submitConsultation } = useMutation({
    mutationFn: async (formValues) => {
      const payload = {
        ...formValues,
        consultationCountry: formatCountryWithState(
          formValues.consultationCountry,
          formValues.consultationState,
        ),
        sheetName: "AI_Consultation",
      };
      const response = await axios.post(
        "forms/add-new-b2c-form-submission",
        payload,
      );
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
    submitConsultation(formValues);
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
        setValue("currentCountry", userCountry);
      }
    }
  }, [isLoggedIn, auth, setValue]);

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const queryCountry = normalizePrefillValue(queryParams.get("country"));
    const prefilledCountryFromQuery = consultationCountryOptions.find(
      (countryName) => normalizePrefillValue(countryName) === queryCountry,
    );
    const destinationCountry =
      prefilledCountryFromQuery ||
      getCountryNameFromSelectedDestination(countries);

    if (!destinationCountry || consultationCountry) return;

    const hasDestination = consultationCountryOptions.some(
      (country) => country === destinationCountry,
    );
    if (!hasDestination) return;

    setValue("consultationCountry", destinationCountry, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [
    consultationCountry,
    consultationCountryOptions,
    countries,
    location.search,
    setValue,
  ]);

  useEffect(() => {
    if (!consultationCountry || consultationState) return;

    const queryParams = new URLSearchParams(location.search);
    const queryState = normalizePrefillValue(queryParams.get("state"));
    const sessionState = readSelectedDestination()?.city || "";
    const preferredState = queryState || sessionState;

    if (!preferredState) return;

    const matchedDestination = destinationOptions.find(
      (option) =>
        option.country === consultationCountry &&
        normalizePrefillValue(option.state) === preferredState,
    );
    if (!matchedDestination) return;

    setValue("consultationState", matchedDestination.state, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [
    consultationCountry,
    consultationState,
    destinationOptions,
    location.search,
    setValue,
  ]);

  const handleCountryChange = (countryName, onChange) => {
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
      window.localStorage.getItem(CONSULTATION_TYPING_SEEN_KEY) === "true";

    if (hasSeenTypingEffect) {
      setTypedMessage(consultationPrompt);
      setTypedPageHeading(CONSULTATION_HEADING);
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
        setTypedPageHeading(CONSULTATION_HEADING.slice(0, headingIndex));

        if (headingIndex >= CONSULTATION_HEADING.length) {
          clearInterval(headingInterval);
          setIsFormVisible(true);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(CONSULTATION_TYPING_SEEN_KEY, "true");
          }
        }
      }, 1);

      cleanupHeading = () => clearInterval(headingInterval);
    };

    const messageInterval = setInterval(() => {
      messageIndex += 1;
      setTypedMessage(consultationPrompt.slice(0, messageIndex));

      if (messageIndex >= consultationPrompt.length) {
        clearInterval(messageInterval);
        typeHeading();
      }
    }, 1);

    return () => {
      clearInterval(messageInterval);
      cleanupHeading();
    };
  }, [consultationPrompt]);

  const namePortion = typedMessage.slice(0, messagePrefix.length);
  const messagePortion = typedMessage.slice(messagePrefix.length);

  return (
    <div className="bg-white text-black font-sans">
      <Helmet>
        <title>WONO Consultation | Personalized Support for Digital Nomads & Remote Professionals</title>
        <meta
          name="description"
          content="Get personalized consultation support from WONO for digital nomad, remote work, business and international relocation needs. Connect with experts for guidance tailored to your goals and destination."
        />
        <meta
          name="keywords"
          content="digital nomad consultation, digital nomad consulting, remote work consultation, digital nomad support, digital nomad services, personalized consultation, business consultation, international business consultation, business setup consultation, company setup consultation, relocation consultation, international relocation support, remote professional consultation, remote entrepreneur support, location independent lifestyle, work from anywhere consultation, digital nomad guidance, nomad lifestyle support, global mobility consultation, international business support, business setup support, company formation consultation, overseas business consultation, customized business support, remote business setup, global business services, WONO consultation, WONO support, value added services"
        />
        <meta property="og:title" content="WONO Consultation | Personalized Support for Digital Nomads & Remote Professionals" />
        <meta
          property="og:description"
          content="Get personalized consultation support from WONO for digital nomad, remote work, business and international relocation needs."
        />
        <meta property="og:type" content="website" />
        <link rel="canonical" href="https://wono.co/consultation" />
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
                {typedPageHeading}
              </h1>
            </div>
            <Box
              component="form"
              onSubmit={handleSubmit(handleFormSubmit)}
              className={`bg-white p-0 md:p-0 rounded-2xl ${isFormVisible ? "visible" : "invisible"}`}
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
                      {supportOptions.map((option) => (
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
                  name="currentCountry"
                  control={control}
                  rules={{ required: "Current Country is required" }}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      select
                      label="Current Country"
                      variant="standard"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                      InputLabelProps={{ sx: floatingLabelSx }}
                      SelectProps={{
                        renderValue: (value) => {
                          const selectedOption = countries.find(
                            (country) => country.name === value,
                          );

                          if (!selectedOption) {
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
                                src={getFlagIconUrl(selectedOption.isoCode)}
                                alt={`${selectedOption.name} flag`}
                                width={20}
                                height={15}
                                loading="lazy"
                              />
                              <span>{selectedOption.name}</span>
                            </Box>
                          );
                        },
                      }}
                      onChange={(event) =>
                        handleCountryChange(event.target.value, field.onChange)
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
                    name="consultationCountry"
                    control={control}
                    rules={{ required: "Consultation Country is required" }}
                    render={({ field, fieldState }) => (
                      <TextField
                        {...field}
                        fullWidth
                        select
                        label="Consultation Country"
                        variant="standard"
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message}
                        InputLabelProps={{ sx: floatingLabelSx }}
                        onChange={(event) => {
                          field.onChange(event.target.value);
                          setValue("consultationState", "", {
                            shouldDirty: true,
                            shouldTouch: true,
                          });
                        }}
                      >
                        <MenuItem value="" sx={{ fontWeight: 700 }}>
                          SELECT COUNTRY
                        </MenuItem>
                        {consultationCountryOptions.map((countryName) => {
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
                    name="consultationState"
                    control={control}
                    render={({ field, fieldState }) => {
                      const states = destinationOptions.filter(
                        (option) => option.country === consultationCountry,
                      );

                      return (
                        <TextField
                          {...field}
                          fullWidth
                          select
                          label="Consultation City / State"
                          variant="standard"
                          error={!!fieldState.error}
                          helperText={fieldState.error?.message}
                          disabled={!consultationCountry}
                          InputLabelProps={{ sx: floatingLabelSx }}
                        >
                          <MenuItem value="" sx={{ fontWeight: 700 }}>
                            {consultationCountry
                              ? "SELECT CITY / STATE"
                              : "SELECT COUNTRY FIRST"}
                          </MenuItem>
                          {states.map((stateOption) => (
                            <MenuItem
                              key={`${stateOption.state}-${stateOption.country}`}
                              value={stateOption.state}
                              sx={tickMenuItemSx}
                            >
                              <Box className="flex w-full items-center gap-2">
                                <HiCheck className="tick-icon" size={16} />
                                <span>
                                  {stateOption.title || stateOption.state}
                                </span>
                              </Box>
                            </MenuItem>
                          ))}
                        </TextField>
                      );
                    }}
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
                          startAdornment: selectedCountryData?.isoCode ? (
                            <InputAdornment position="start">
                              <Box
                                component="img"
                                src={getFlagIconUrl(
                                  selectedCountryData.isoCode,
                                )}
                                alt={`${selectedCountryData.name} flag`}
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
                        selectedCountryData?.isoCode !== "IN" ||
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
                            selectedCountryData?.isoCode === "IN" ? 10 : 15,
                        }}
                        sx={{ flex: 1 }}
                        onChange={(event) =>
                          field.onChange(event.target.value.replace(/\D/g, ""))
                        }
                      />
                    )}
                  />
                </Box>

                {/* Email - Wrapped to ensure it starts on a fresh row below contact number */}
                <div>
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
                </div>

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

export default AiConsultation;
