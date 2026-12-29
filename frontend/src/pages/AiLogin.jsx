import { TextField, IconButton, InputAdornment } from "@mui/material";
import { Controller, useForm } from "react-hook-form";
import { useEffect, useMemo, useState } from "react";

import { useMutation } from "@tanstack/react-query";

import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { FiEye, FiEyeOff } from "react-icons/fi";
import AiPrimaryButton from "../components/AiPrimaryButton";
import Seo from "../components/Seo";
import useAuth from "../hooks/useAuth";
import axios from "../utils/axios";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";

// Matches AiHostSignup's label styling: black until focused/filled, then blue.
const floatingLabelSx = {
  color: "black",
  "&.Mui-focused": { color: "#1976d2" },
  "&.MuiInputLabel-shrink": { color: "#1976d2" },
};

const LOGIN_PROMPT =
  "Login to unlock all features and get the most out of your Nomad experience.";

const LOGIN_HEADING = "Login";
const PENDING_CONTRIBUTOR_SUBMISSION_KEY =
  "wono-pending-contributor-submission";

const toSentenceCase = (value = "") => {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return "";
  }

  return `${trimmedValue.charAt(0).toUpperCase()}${trimmedValue
    .slice(1)
    .toLowerCase()}`;
};

export default function AiLogin() {
  const { auth, setAuth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { redirectGoal } = useParams();
  const [showPassword, setShowPassword] = useState(false);
  const [typedHeading, setTypedHeading] = useState("");
  const [typedDescription, setTypedDescription] = useState("");
  const [typedMessage, setTypedMessage] = useState("");
  const [typedLoginHeading, setTypedLoginHeading] = useState("");
  const [isFormVisible, setIsFormVisible] = useState(false);
  const togglePasswordVisibility = () => setShowPassword((prev) => !prev);

  const hasPendingContributorSubmission = () => {
    if (typeof window === "undefined") return false;

    return Boolean(
      window.sessionStorage.getItem(PENDING_CONTRIBUTOR_SUBMISSION_KEY),
    );
  };

  const loginContext = useMemo(() => {
    if (!location.state || typeof location.state !== "object") {
      return null;
    }

    const context = location.state.loginContext;

    if (
      !context ||
      typeof context.title !== "string" ||
      typeof context.description !== "string"
    ) {
      return null;
    }

    return {
      title: context.title,
      description: context.description,
    };
  }, [location.state]);

  useEffect(() => {
    setTypedHeading("");
    setTypedDescription("");
    setTypedMessage("");
    setTypedLoginHeading("");
    setIsFormVisible(false);

    let descriptionIndex = 0;
    let messageIndex = 0;
    let loginHeadingIndex = 0;
    let cleanupDescription = () => {};
    let cleanupMessage = () => {};
    let cleanupLoginHeading = () => {};

    const typeLoginHeading = () => {
      const loginHeadingInterval = setInterval(() => {
        loginHeadingIndex += 1;
        setTypedLoginHeading(LOGIN_HEADING.slice(0, loginHeadingIndex));

        if (loginHeadingIndex >= LOGIN_HEADING.length) {
          clearInterval(loginHeadingInterval);
          setIsFormVisible(true);
        }
      }, 7);

      cleanupLoginHeading = () => clearInterval(loginHeadingInterval);
    };

    const typeLoginPrompt = () => {
      const messageInterval = setInterval(() => {
        messageIndex += 1;
        setTypedMessage(LOGIN_PROMPT.slice(0, messageIndex));

        if (messageIndex >= LOGIN_PROMPT.length) {
          clearInterval(messageInterval);
          typeLoginHeading();
        }
      }, 7);

      cleanupMessage = () => clearInterval(messageInterval);
    };

    if (!loginContext) {
      typeLoginPrompt();

      return () => {
        cleanupMessage();
        cleanupLoginHeading();
      };
    }

    setTypedHeading(toSentenceCase(loginContext.title));
    const descriptionInterval = setInterval(() => {
      descriptionIndex += 1;
      setTypedDescription(loginContext.description.slice(0, descriptionIndex));

      if (descriptionIndex >= loginContext.description.length) {
        clearInterval(descriptionInterval);
        typeLoginPrompt();
      }
    }, 7);

    cleanupDescription = () => clearInterval(descriptionInterval);

    return () => {
      cleanupDescription();
      cleanupMessage();
      cleanupLoginHeading();
    };
  }, [loginContext]);

  useEffect(() => {
    if (auth?.user) {
      const redirectPath =
        location.state &&
        typeof location.state === "object" &&
        typeof location.state.redirectTo === "string" &&
        location.state.redirectTo.startsWith("/")
          ? location.state.redirectTo
          : redirectGoal
            ? `/search/${redirectGoal}/results`
            : "/";

      navigate(redirectPath, {
        replace: true,
        state: location.state?.redirectState,
      });
    }
  }, [auth, location.state, navigate, redirectGoal]);

  const { control, handleSubmit, reset } = useForm({
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const resolveRedirectPath = () => {
    if (
      location.state &&
      typeof location.state === "object" &&
      typeof location.state.redirectTo === "string" &&
      location.state.redirectTo.startsWith("/")
    ) {
      return location.state.redirectTo;
    }

    if (redirectGoal) {
      return `/search/${redirectGoal}/results`;
    }

    if (hasPendingContributorSubmission()) {
      return "/become-a-contributor";
    }

    return "/";
  };

  const { mutate: submitLogin, isPending: isLoginPending } = useMutation({
    mutationFn: async (data) => {
      const payload = {
        email: data.email,
        password: data.password,
      };

      const response = await axios.post("auth/login", payload);

      setAuth((prevState) => ({
        ...prevState,
        accessToken: response?.data?.accessToken,
        user: response?.data?.user,
      }));

      return response.data;
    },
    onSuccess: () => {
      showSuccessAlert("You’ve logged in successfully. Let’s get started!", {
        title: "Hello Nomad, Welcome Back!",
      });
      reset();

      const redirectPath = resolveRedirectPath();
      const [pathname, search = ""] = redirectPath.split("?");
      const nextParams = new URLSearchParams(search);
      nextParams.set("login", "true");

      navigate(
        {
          pathname,
          search: `?${nextParams.toString()}`,
        },
        { replace: true, state: location.state?.redirectState },
      );
    },
    onError: (error) => {
      if (error.response) {
        const { status, data } = error.response;
        let message = "Something went wrong";

        if (status === 400) message = "Email and password are required";
        else if (status === 401 && data?.message) message = data.message;
        else if (status === 500)
          message = "Internal server error. Please try again.";

        showErrorAlert(message);
      } else {
        showErrorAlert("Network error. Please check your connection.");
      }
    },
  });

  const onSubmit = (formData) => {
    submitLogin(formData);
  };

  return (
    <>
      <Seo path="/login" />
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-10 rounded-lg border-gray-300 px-6 py-8 md:min-h-[60vh] lg:min-h-[75vh]">
        <div className="w-full max-w-4xl">
          {loginContext ? (
            <h1 className="mx-auto min-h-[2rem] w-full text-center font-play text-[1.1rem] font-medium leading-relaxed text-gray-900 sm:min-h-[3rem] sm:text-[2rem] pb-6">
              {typedHeading}
            </h1>
          ) : null}
          {loginContext ? (
            <p className="min-h-[3rem] w-full text-left font-play text-[0.95rem] leading-relaxed text-gray-800 sm:min-h-[2.5rem] sm:text-[1rem]">
              {typedDescription}
            </p>
          ) : null}
          <p className="min-h-[3rem] w-full text-left font-play text-[0.95rem] leading-relaxed text-gray-800 sm:min-h-[2.5rem] sm:text-[1rem]">
            {typedMessage}
          </p>
        </div>
        <div className="flex w-full max-w-4xl flex-col items-center gap-6">
          <h1 className="text-hero min-h-[3rem] text-center font-play">
            {typedLoginHeading}
          </h1>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className={`w-full grid grid-cols-1 gap-6 md:grid-cols-2 ${
              isFormVisible ? "visible" : "invisible"
            }`}
          >
            <Controller
              name="email"
              control={control}
              rules={{ required: "Email is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label="Email"
                  type="email"
                  fullWidth
                  variant="standard"
                  InputLabelProps={{ sx: floatingLabelSx }}
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                />
              )}
            />

            <Controller
              name="password"
              control={control}
              rules={{ required: "Password is required" }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label="Password"
                  type={showPassword ? "text" : "password"}
                  fullWidth
                  variant="standard"
                  InputLabelProps={{ sx: floatingLabelSx }}
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={togglePasswordVisibility}
                          edge="end"
                          tabIndex={-1}
                        >
                          {showPassword ? <FiEyeOff /> : <FiEye />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
              )}
            />

            <div className="col-span-1 md:col-span-2 text-end">
              <Link to="/forgot-password" className="hover:underline text-black">
                Forgot Password?
              </Link>
            </div>

            <div className="col-span-1 md:col-span-2 flex justify-center items-center w-full">
              <AiPrimaryButton
                title="Login"
                type="submit"
                isLoading={isLoginPending}
                disabled={isLoginPending}
                bgColor="bg-black"
                hoverColor="hover:bg-gray-800"
                fontSize="text-lg"
                padding="px-8 py-2"
                className="flex text-white font-[500] capitalize w-40"
              />
            </div>

            <div className="col-span-1 md:col-span-2 flex justify-center items-center text-center">
              <p className="text-gray-600 hover:text-black">
                <span>New to WoNo? </span>
                <span className="underline">
                  <Link to="/signup" state={location.state}>
                    Sign Up
                  </Link>
                </span>
              </p>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
