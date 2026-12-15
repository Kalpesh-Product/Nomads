import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  TextField,
} from "@mui/material";
import useAuth from "../hooks/useAuth";
import { useNavigate, useSearchParams } from "react-router-dom";
import useLogout from "../hooks/useLogout";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Favorites from "./Favorites";
import ContentLikes from "../components/ContentLikes";
import Container from "../components/Container";
import Reviews from "./Reviews";
import { CircularProgress } from "@mui/material";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";
import { Country } from "country-state-city";
import { HiCheck, HiOutlineMail, HiX } from "react-icons/hi";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import Seo from "../components/Seo";

const floatingLabelSx = {
  color: "black",
  "&.Mui-focused": { color: "#1976d2" },
  "&.MuiInputLabel-shrink": {
    color: "#1976d2",
  },
};

// Keeps the helper text from pushing the fields below it around (same fix as
// AiSignup's email field) by taking it out of normal flow.
const stableFieldSx = {
  position: "relative",
  "& .MuiFormHelperText-root": {
    position: "absolute",
    top: "100%",
    left: 0,
    mt: "3px",
    mx: 0,
    lineHeight: 1.25,
    fontSize: "0.60rem",
    letterSpacing: "-0.2px",
    whiteSpace: "nowrap",
    "@media (min-width:768px)": {
      fontSize: "0.65rem",
      letterSpacing: "normal",
    },
  },
};

const primaryPillButtonSx = {
  bgcolor: "black",
  borderRadius: 20,
  px: { xs: 6, md: 14 },
  py: 1.5,
  fontSize: "1rem",
  fontWeight: "600",
  textTransform: "none",
  "&:hover": { bgcolor: "#333" },
  width: { xs: "100%", md: "auto" },
};

const PROFILE_PROMPT =
  "The more details you fill in, the more customized support we can provide.";
const PROFILE_TYPING_SEEN_KEY = "wono-ai-profile-typing-seen";
const getFlagIconUrl = (isoCode) =>
  `https://flagcdn.com/24x18/${isoCode.toLowerCase()}.png`;
const tickMenuItemSx = {
  "& .tick-icon": { opacity: 0, color: "#1976d2" },
  "&:hover .tick-icon": { opacity: 1 },
  "&.Mui-selected .tick-icon": { opacity: 1 },
  "&.Mui-selected:hover .tick-icon": { opacity: 1 },
};

const emailRegex =
  /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
const contactCodeRegex = /^\+\d{1,4}$/;
const fullNameRegex = /^[A-Za-z][A-Za-z .'-]*$/;

const validateProfileForm = (values) => {
  const errors = {};
  const fullName = values.fullName.trim();
  const email = values.email.trim();
  const country = values.country.trim();
  const contactCode = values.contactCode.trim();
  const contactNumber = values.contactNumber.trim();

  if (!fullName) {
    errors.fullName = "Full Name is required";
  } else if (!/[A-Za-z]/.test(fullName)) {
    errors.fullName = "Full Name must include at least one letter";
  } else if (!fullNameRegex.test(fullName)) {
    errors.fullName =
      "Full Name can include letters, spaces, periods, apostrophes, and hyphens";
  }

  if (!email) {
    errors.email = "Email is required";
  } else if (!emailRegex.test(email)) {
    errors.email = "Enter a valid email address";
  }

  if (!country) {
    errors.country = "Current Country Of Residence is required";
  }

  if (!contactCode) {
    errors.contactCode = "Code is required";
  } else if (!contactCodeRegex.test(contactCode)) {
    errors.contactCode = "Enter a valid code";
  }

  if (!contactNumber) {
    errors.contactNumber = "Mobile number is required";
  } else if (!/^\d{6,15}$/.test(contactNumber)) {
    errors.contactNumber = "Enter a valid mobile number";
  } else if (contactCodeRegex.test(contactCode)) {
    const phoneNumber = parsePhoneNumberFromString(
      `${contactCode}${contactNumber}`,
    );

    if (!phoneNumber?.isValid()) {
      errors.contactNumber = "Enter a valid mobile number";
    }
  }

  return errors;
};

const AiProfile = () => {
  const navigate = useNavigate();
  const axiosPrivate = useAxiosPrivate();
  const queryClient = useQueryClient();
  const { auth, setAuth } = useAuth();
  const logout = useLogout();

  const user = auth?.user || {};
  const userId = auth?.user?._id || auth?.user?.id;

  const [searchParams] = useSearchParams();
  const countries = useMemo(() => Country.getAllCountries(), []);

  const initialTab = searchParams.get("tab") || "profile";
  const [activeTab, setActiveTab] = useState(initialTab);
  const seoTab = ["profile", "favorites", "liked", "reviews", "password"].includes(
    activeTab,
  )
    ? activeTab
    : "profile";
  const [typedProfilePrompt, setTypedProfilePrompt] = useState("");

  const getPhonePrefixByCountryName = (countryName) => {
    const selectedCountry = countries.find((item) => item.name === countryName);
    return selectedCountry?.phonecode ? `+${selectedCountry.phonecode}` : "";
  };

  const initialProfileForm = useMemo(() => {
    const userCountry = user?.country || user?.countryOfResidence || "";
    const selectedCountry = countries.find((item) => item.name === userCountry);

    return {
      fullName: user?.fullName || "",
      email: user?.email || "",
      country: userCountry,
      state: user?.state || "",
      contactCode:
        user?.contactCode ||
        (selectedCountry?.phonecode ? `+${selectedCountry.phonecode}` : ""),
      contactNumber: user?.contactNumber || "",
      salary: user?.salary || "",
      designation: user?.designation || "",
    };
  }, [
    user?.fullName,
    user?.email,
    user?.country,
    user?.countryOfResidence,
    user?.state,
    user?.contactCode,
    user?.contactNumber,
    user?.salary,
    user?.designation,
    countries,
  ]);

  const [editMode, setEditMode] = useState(false);
  const [profileForm, setProfileForm] = useState(initialProfileForm);
  const [profileErrors, setProfileErrors] = useState({});

  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpResendCooldown, setOtpResendCooldown] = useState(0);

  const [emailCheckState, setEmailCheckState] = useState({
    checking: false,
    exists: false,
  });
  const emailCheckTimerRef = React.useRef(null);
  const emailCheckRequestRef = React.useRef(0);

  useEffect(() => {
    return () => {
      if (emailCheckTimerRef.current) clearTimeout(emailCheckTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!otpModalOpen || otpResendCooldown <= 0) return;
    const timer = setTimeout(
      () => setOtpResendCooldown((seconds) => seconds - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [otpModalOpen, otpResendCooldown]);

  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isOldPasswordVerified, setIsOldPasswordVerified] = useState(false);
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const passwordRules = useMemo(() => {
    const pwd = passwordForm.newPassword;
    return [
      { label: "Must be at least 8 characters long.", met: pwd.length >= 8 },
      {
        label: "Should include both uppercase and lowercase letters.",
        met: /[a-z]/.test(pwd) && /[A-Z]/.test(pwd),
      },
      {
        label: "Must contain at least one number or special character.",
        met: /[\d\W]/.test(pwd),
      },
    ];
  }, [passwordForm.newPassword]);
  const newPasswordSameAsOld =
    passwordForm.newPassword.length > 0 &&
    passwordForm.newPassword === passwordForm.oldPassword;
  const confirmPasswordMismatch =
    passwordForm.confirmPassword.length > 0 &&
    passwordForm.newPassword !== passwordForm.confirmPassword;
  const confirmPasswordMatches =
    passwordForm.confirmPassword.length > 0 &&
    passwordForm.newPassword === passwordForm.confirmPassword;

  useEffect(() => {
    if (!auth?.user) navigate("/login", { replace: true });
  }, [auth, navigate]);

  useEffect(() => {
    const tab = searchParams.get("tab") || "profile";
    setActiveTab(tab);
  }, [searchParams]);

  useEffect(() => {
    setProfileForm(initialProfileForm);
    setProfileErrors({});
    setVerifiedEmail("");
    setEmailVerificationToken("");
    setEmailCheckState({ checking: false, exists: false });
  }, [initialProfileForm]);

  useEffect(() => {
    const hasSeenTypingEffect =
      typeof window !== "undefined" &&
      window.localStorage.getItem(PROFILE_TYPING_SEEN_KEY) === "true";

    if (hasSeenTypingEffect) {
      setTypedProfilePrompt(PROFILE_PROMPT);
      return;
    }

    setTypedProfilePrompt("");

    let index = 0;
    const typingInterval = setInterval(() => {
      index += 1;
      setTypedProfilePrompt(PROFILE_PROMPT.slice(0, index));

      if (index >= PROFILE_PROMPT.length) {
        clearInterval(typingInterval);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(PROFILE_TYPING_SEEN_KEY, "true");
        }
      }
    }, 1);

    return () => clearInterval(typingInterval);
  }, []);

  const handleProfileChange = (e) => {
    const { name, value } = e.target;
    setProfileForm((prev) => ({ ...prev, [name]: value }));
    setProfileErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleEmailFieldChange = (e) => {
    const value = e.target.value;
    setProfileForm((prev) => ({ ...prev, email: value }));
    setProfileErrors((prev) => ({ ...prev, email: "" }));

    if (emailCheckTimerRef.current) clearTimeout(emailCheckTimerRef.current);

    const trimmed = value.trim();
    const originalEmail = (user?.email || "").trim().toLowerCase();
    if (!trimmed || trimmed.toLowerCase() === originalEmail || !emailRegex.test(trimmed)) {
      emailCheckRequestRef.current += 1;
      setEmailCheckState({ checking: false, exists: false });
      return;
    }

    const requestId = ++emailCheckRequestRef.current;
    setEmailCheckState({ checking: true, exists: false });

    emailCheckTimerRef.current = setTimeout(async () => {
      try {
        const response = await axiosPrivate.get("/user/profile/email/check", {
          params: { userId, email: trimmed },
        });
        if (requestId !== emailCheckRequestRef.current) return;
        setEmailCheckState({
          checking: false,
          exists: Boolean(response.data?.exists),
        });
      } catch {
        if (requestId !== emailCheckRequestRef.current) return;
        setEmailCheckState({ checking: false, exists: false });
      }
    }, 500);
  };

  const handleSalaryChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "");
    setProfileForm((prev) => ({ ...prev, salary: digits }));
    setProfileErrors((prev) => ({ ...prev, salary: "" }));
  };

  const handleCountryChange = (countryName) => {
    setProfileForm((prev) => ({
      ...prev,
      country: countryName,
      contactCode: getPhonePrefixByCountryName(countryName),
    }));
    setProfileErrors((prev) => ({
      ...prev,
      country: "",
      contactCode: "",
      contactNumber: "",
    }));
  };

  const selectedCountryData = useMemo(
    () => countries.find((country) => country.name === profileForm.country) || null,
    [countries, profileForm.country],
  );

  const handleContactNumberChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "");
    const maxLen = selectedCountryData?.isoCode === "IN" ? 10 : 15;
    if (digits.length > maxLen) return;
    setProfileForm((prev) => ({ ...prev, contactNumber: digits }));
    setProfileErrors((prev) => ({ ...prev, contactNumber: "" }));
  };

  const normalizedFormEmail = profileForm.email.trim().toLowerCase();
  const isEmailChanged =
    normalizedFormEmail !== (user?.email || "").trim().toLowerCase();
  const isEmailVerified =
    !isEmailChanged || verifiedEmail === normalizedFormEmail;
  const isEmailTaken = isEmailChanged && emailCheckState.exists;

  const handleSendEmailOtp = async () => {
    if (!emailRegex.test(profileForm.email.trim())) {
      return showErrorAlert("Enter a valid email address before verifying.");
    }
    if (isEmailTaken) {
      return showErrorAlert(
        "This email is already registered. Please use a different email.",
      );
    }
    setOtpSending(true);
    try {
      await axiosPrivate.post("/user/profile/email/send-otp", {
        userId,
        email: profileForm.email.trim(),
      });
      setOtpValue("");
      setOtpError("");
      setOtpModalOpen(true);
      setOtpResendCooldown(30);
    } catch (error) {
      showErrorAlert(error.response?.data?.message || "Failed to send OTP");
    } finally {
      setOtpSending(false);
    }
  };

  const handleResendEmailOtp = () => {
    if (otpResendCooldown > 0 || otpSending) return;
    handleSendEmailOtp();
  };

  const handleVerifyEmailOtp = async () => {
    if (!/^\d{6}$/.test(otpValue)) {
      setOtpError("Enter the 6-digit code sent to your email.");
      return;
    }
    setOtpVerifying(true);
    try {
      const { data } = await axiosPrivate.post("/user/profile/email/verify-otp", {
        userId,
        email: profileForm.email.trim(),
        otp: otpValue,
      });
      setVerifiedEmail(normalizedFormEmail);
      setEmailVerificationToken(data.emailVerificationToken);
      setOtpModalOpen(false);
      showSuccessAlert("Email verified");
    } catch (error) {
      setOtpError(error.response?.data?.message || "Invalid OTP");
    } finally {
      setOtpVerifying(false);
    }
  };

  const { mutate: updateProfile, isPending: isUpdatePending } = useMutation({
    mutationKey: ["updateProfile"],
    mutationFn: async ({ userId, profileData }) => {
      const response = await axiosPrivate.patch(
        `/user/profile/${userId}`,
        profileData,
      );
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["userProfile", data.user.id || data.user._id],
      });
      setAuth((prev) => ({ ...prev, user: data.user }));
      showSuccessAlert(data.message || "Profile updated successfully");
      setEditMode(false);
    },
    onError: (error) => {
      showErrorAlert(
        error.response?.data?.message || "Failed to update profile",
      );
    },
  });

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
    if (name === "oldPassword") setIsOldPasswordVerified(false);
  };

  const { mutate: verifyOldPassword, isPending: isVerifyingPassword } = useMutation({
    mutationKey: ["verifyOldPassword"],
    mutationFn: async ({ userId, oldPassword }) => {
      const response = await axiosPrivate.post(
        `/user/password/${userId}/verify`,
        { oldPassword },
      );
      return response.data;
    },
    onSuccess: () => {
      setIsOldPasswordVerified(true);
      showSuccessAlert("Current password verified");
    },
    onError: (error) => {
      setIsOldPasswordVerified(false);
      showErrorAlert(
        error.response?.data?.message || "Incorrect current password",
      );
    },
  });

  const handleVerifyOldPassword = () => {
    if (!passwordForm.oldPassword)
      return showErrorAlert("Enter your current password");
    verifyOldPassword({ userId, oldPassword: passwordForm.oldPassword });
  };

  const { mutate: changePassword, isPending: isPasswordPending } = useMutation({
    mutationKey: ["changePassword"],
    mutationFn: async ({
      userId,
      oldPassword,
      newPassword,
      confirmPassword,
    }) => {
      const response = await axiosPrivate.patch(`/user/password/${userId}`, {
        oldPassword,
        newPassword,
        confirmPassword,
      });
      return response.data;
    },
    onSuccess: async (data) => {
      showSuccessAlert(data.message || "Password changed successfully");
      setPasswordForm({
        oldPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      setIsOldPasswordVerified(false);
      await logout();
      navigate("/login", { replace: true });
    },
    onError: (error) => {
      showErrorAlert(
        error.response?.data?.message || "Failed to change password",
      );
    },
  });

  const handlePasswordSubmit = () => {
    const { oldPassword, newPassword, confirmPassword } = passwordForm;
    if (!oldPassword || !newPassword || !confirmPassword)
      return showErrorAlert("All fields are required");
    if (!isOldPasswordVerified)
      return showErrorAlert("Please verify your current password first");
    if (newPassword !== confirmPassword)
      return showErrorAlert("New passwords do not match");
    if (newPassword === oldPassword)
      return showErrorAlert(
        "New password cannot be the same as your current password",
      );
    if (passwordRules.some((rule) => !rule.met))
      return showErrorAlert("New password does not meet the requirements");
    changePassword({ userId, oldPassword, newPassword, confirmPassword });
  };

  const handleProfileSubmit = () => {
    const errors = validateProfileForm(profileForm);
    setProfileErrors(errors);

    if (Object.keys(errors).length > 0) {
      return showErrorAlert(Object.values(errors)[0]);
    }

    if (isEmailTaken) {
      return showErrorAlert(
        "This email is already registered. Please use a different email.",
      );
    }

    if (isEmailChanged && !isEmailVerified) {
      return showErrorAlert("Please verify your new email before saving.");
    }

    updateProfile({
      userId,
      profileData: {
        ...profileForm,
        fullName: profileForm.fullName.trim(),
        email: profileForm.email.trim(),
        country: profileForm.country.trim(),
        contactCode: profileForm.contactCode.trim(),
        contactNumber: profileForm.contactNumber.trim(),
        ...(isEmailChanged ? { emailVerificationToken } : {}),
      },
    });
  };

  return (
    <div className="bg-white min-h-screen p-4 sm:p-6 font-sans text-[#364D59]">
      <Seo path={`/profile?tab=${seoTab}`} fallbackPath="/profile?tab=profile" />
      {/* Tabs - Desktop style preserved, stacks on very small screens */}
      {/* <div className="flex flex-col sm:flex-row mb-6 border rounded-lg overflow-hidden max-w-3xl mx-auto">
                <button
                    className={`flex-1 py-3 font-semibold text-sm sm:text-base ${activeTab === "profile"
                        ? "bg-[#ff5757] text-white"
                        : "bg-white text-[#ff5757]"
                        }`}
                    onClick={() => handleTabChange("profile")}
                >
                    Profile
                </button>
                <button
                    className={`flex-1 py-3 font-semibold text-sm sm:text-base border-t sm:border-t-0 sm:border-l ${activeTab === "password"
                        ? "bg-[#ff5757] text-white"
                        : "bg-white text-[#ff5757]"
                        }`}
                    onClick={() => handleTabChange("password")}
                >
                    Change Password
                </button>
                <button
                    className={`flex-1 py-3 font-semibold text-sm sm:text-base border-t sm:border-t-0 sm:border-l ${activeTab === "favorites"
                        ? "bg-[#ff5757] text-white"
                        : "bg-white text-[#ff5757]"
                        }`}
                    onClick={() => handleTabChange("favorites")}
                >
                    Favorites
                </button>
                <button
                    className={`flex-1 py-3 font-semibold ${activeTab === "reviews"
                        ? "bg-[#ff5757] text-white"
                        : "bg-white text-[#ff5757]"
                        }`}
                    onClick={() => handleTabChange("reviews")}
                >
                    Reviews
                </button>
            </div> */}

      {/* PROFILE TAB - Desktop layout preserved, responsive adjustments */}
      {activeTab === "profile" && (
        <div className="bg-white py-8 px-4 sm:px-8 md:px-16 lg:px-24 max-w-4xl mx-auto">
          <p className="min-h-[3rem] w-full text-center font-play text-[0.95rem] leading-relaxed text-gray-800 sm:text-[1rem] ">
            {typedProfilePrompt}
          </p>
          <h2 className="text-hero min-h-[3rem] text-center font-play text-black mb-6">
            My Profile
          </h2>

          {/* Profile Header - Stacks on mobile, side-by-side on desktop */}
          {/* <div className="flex flex-col md:flex-row items-center justify-between border p-4 rounded-lg gap-4 md:gap-0">
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-left">
              <Avatar
                sx={{
                  bgcolor: "#00AEEF",
                  width: 80,
                  height: 80,
                  fontSize: "2rem",
                }}
              >
                {user?.fullName ? user.fullName.charAt(0).toUpperCase() : "U"}
              </Avatar>
              <div>
                <h3 className="text-base sm:text-lg font-semibold">
                  {user?.fullName || "User Name"}
                </h3>
              </div>
            </div>

            <div className="text-sm mt-2 md:mt-0 text-center md:text-left">
              <p>
                <b>Email:</b> {user?.email || "N/A"}
              </p>
              <p>
                <b>Mobile:</b> {user?.contactNumber || "N/A"}
              </p>
              <div className="mt-3">
                <Button
                  variant="contained"
                  sx={{
                    bgcolor: "#00AEEF",
                    textTransform: "none",
                    px: 6,
                    "&:hover": { bgcolor: "#00AEEF" },
                  }}
                  onClick={handleLogout}
                  disabled={isLogoutLoading}
                >
                  {isLogoutLoading ? (
                    <CircularProgress size={22} sx={{ color: "white" }} />
                  ) : (
                    "Logout"
                  )}
                </Button>
              </div>
            </div>
          </div> */}

          {/* Personal Info - Desktop: 3 columns, Tablet: 2 columns, Mobile: 1 column */}
          <div className="mt-6 py-4">
            <h3 className="font-semibold mb-4">Personal Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
              <TextField
                label="Full Name"
                variant="standard"
                fullWidth
                name="fullName"
                value={profileForm.fullName}
                onChange={handleProfileChange}
                error={!!profileErrors.fullName}
                helperText={profileErrors.fullName}
                disabled={!editMode}
                InputProps={{ readOnly: !editMode }}
                InputLabelProps={{ sx: floatingLabelSx }}
              />
              <TextField
                label="Email"
                variant="standard"
                fullWidth
                sx={stableFieldSx}
                name="email"
                value={profileForm.email}
                onChange={handleEmailFieldChange}
                error={!!profileErrors.email || isEmailTaken}
                helperText={
                  profileErrors.email ||
                  (isEmailTaken
                    ? "This email is already registered. Please use a different email."
                    : "")
                }
                disabled={!editMode}
                InputProps={{
                  readOnly: !editMode,
                  endAdornment: editMode && normalizedFormEmail ? (
                    <InputAdornment position="end">
                      {emailCheckState.checking ? (
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 0.5,
                            color: "text.secondary",
                            fontSize: "0.85rem",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Checking...
                        </Box>
                      ) : isEmailTaken ? null : isEmailVerified ? (
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 0.5,
                            color: "green",
                            fontSize: "0.85rem",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <HiCheck /> Verified
                        </Box>
                      ) : (
                        <Button
                          size="small"
                          onClick={handleSendEmailOtp}
                          disabled={otpSending}
                          sx={{ textTransform: "none", whiteSpace: "nowrap" }}
                        >
                          {otpSending ? "Sending..." : "Verify"}
                        </Button>
                      )}
                    </InputAdornment>
                  ) : undefined,
                }}
                InputLabelProps={{ sx: floatingLabelSx }}
              />
              <TextField
                label="Current Country Of Residence"
                variant="standard"
                fullWidth
                select
                name="country"
                value={profileForm.country}
                onChange={(event) => handleCountryChange(event.target.value)}
                error={!!profileErrors.country}
                helperText={profileErrors.country}
                disabled={!editMode}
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
              <Box sx={{ display: "flex", gap: 2, width: "100%" }}>
                <TextField
                  label="Code"
                  variant="standard"
                  name="contactCode"
                  value={profileForm.contactCode}
                  error={!!profileErrors.contactCode}
                  helperText={profileErrors.contactCode}
                  disabled={!editMode}
                  InputLabelProps={{ sx: floatingLabelSx }}
                  InputProps={{
                    readOnly: true,
                    startAdornment: selectedCountryData?.isoCode ? (
                      <InputAdornment position="start">
                        <Box
                          component="img"
                          src={getFlagIconUrl(selectedCountryData.isoCode)}
                          alt={`${selectedCountryData.name} flag`}
                          sx={{ width: 20, height: 15, flexShrink: 0 }}
                          loading="lazy"
                        />
                      </InputAdornment>
                    ) : null,
                  }}
                  sx={{ width: "28%" }}
                />
                <TextField
                  label="Mobile"
                  variant="standard"
                  fullWidth
                  name="contactNumber"
                  value={profileForm.contactNumber}
                  onChange={handleContactNumberChange}
                  error={!!profileErrors.contactNumber}
                  helperText={profileErrors.contactNumber}
                  disabled={!editMode}
                  InputProps={{ readOnly: !editMode }}
                  inputProps={{
                    inputMode: "numeric",
                    maxLength: selectedCountryData?.isoCode === "IN" ? 10 : 15,
                  }}
                  InputLabelProps={{ sx: floatingLabelSx }}
                  sx={{ flex: 1 }}
                />
              </Box>
              <TextField
                label="Salary"
                variant="standard"
                fullWidth
                name="salary"
                type="tel"
                value={profileForm.salary}
                onChange={handleSalaryChange}
                disabled={!editMode}
                InputProps={{ readOnly: !editMode }}
                InputLabelProps={{ sx: floatingLabelSx }}
                inputProps={{ inputMode: "numeric" }}
              />
              <TextField
                label="Designation"
                variant="standard"
                fullWidth
                name="designation"
                value={profileForm.designation}
                onChange={handleProfileChange}
                disabled={!editMode}
                InputProps={{ readOnly: !editMode }}
                InputLabelProps={{ sx: floatingLabelSx }}
              />
            </div>

            <div className="text-center mt-6">
              {editMode ? (
                <>
                  <Button
                    variant="contained"
                    sx={{ ...primaryPillButtonSx, mr: { xs: 0, md: 2 } }}
                    onClick={handleProfileSubmit}
                    disabled={isUpdatePending}
                  >
                    {isUpdatePending ? "Submitting..." : "Submit"}
                  </Button>

                  <Button
                    variant="outlined"
                    sx={{
                      textTransform: "none",
                      px: { xs: 6, md: 14 },
                      py: 1.5,
                      color: "black",
                      borderColor: "black",
                      borderRadius: 20,
                      mt: { xs: 2, md: 0 },
                      width: { xs: "100%", md: "auto" },
                    }}
                    onClick={() => {
                      setProfileForm(initialProfileForm);
                      setProfileErrors({});
                      setVerifiedEmail("");
                      setEmailVerificationToken("");
                      setEmailCheckState({ checking: false, exists: false });
                      setEditMode(false);
                    }}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  variant="contained"
                  sx={primaryPillButtonSx}
                  onClick={() => setEditMode(true)}
                >
                  Edit
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CHANGE PASSWORD TAB - Desktop style preserved, responsive padding */}
      {activeTab === "password" && (
        <div className="bg-white py-8 px-4 sm:px-8 md:px-16 lg:px-24 max-w-4xl mx-auto">
          <h2 className="text-hero min-h-[3rem] text-center font-play text-black mb-6">
            Change Password
          </h2>
          <div className="grid gap-4 mb-3">
            <TextField
              label="Current Password"
              type={showOldPassword ? "text" : "password"}
              fullWidth
              variant="standard"
              name="oldPassword"
              value={passwordForm.oldPassword}
              onChange={handlePasswordChange}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowOldPassword((prev) => !prev)}
                      edge="end"
                      tabIndex={-1}
                    >
                      {showOldPassword ? <FiEyeOff /> : <FiEye />}
                    </IconButton>
                    {isOldPasswordVerified ? (
                      <span className="text-green-600 text-sm font-semibold ml-1 whitespace-nowrap">
                        Verified
                      </span>
                    ) : (
                      <Button
                        size="small"
                        onClick={handleVerifyOldPassword}
                        disabled={isVerifyingPassword || !passwordForm.oldPassword}
                        sx={{ ml: 1, minWidth: "auto", whiteSpace: "nowrap" }}
                      >
                        {isVerifyingPassword ? "Verifying..." : "Verify"}
                      </Button>
                    )}
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label="New Password"
              type={showNewPassword ? "text" : "password"}
              fullWidth
              variant="standard"
              name="newPassword"
              value={passwordForm.newPassword}
              onChange={handlePasswordChange}
              disabled={!isOldPasswordVerified}
              sx={stableFieldSx}
              error={newPasswordSameAsOld}
              helperText={
                newPasswordSameAsOld
                  ? "New password cannot be the same as your current password"
                  : ""
              }
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      edge="end"
                      tabIndex={-1}
                    >
                      {showNewPassword ? <FiEyeOff /> : <FiEye />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label="Confirm Password"
              type={showConfirmPassword ? "text" : "password"}
              fullWidth
              variant="standard"
              name="confirmPassword"
              value={passwordForm.confirmPassword}
              onChange={handlePasswordChange}
              disabled={!isOldPasswordVerified}
              sx={stableFieldSx}
              error={confirmPasswordMismatch}
              helperText={
                confirmPasswordMismatch
                  ? "Passwords do not match"
                  : confirmPasswordMatches
                  ? "Passwords match"
                  : ""
              }
              FormHelperTextProps={{
                sx: confirmPasswordMatches ? { color: "green" } : undefined,
              }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      edge="end"
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? <FiEyeOff /> : <FiEye />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          </div>

          <div className="text-sm text-gray-700 mb-4">
            <p className="font-semibold">Password Requirements</p>
            <ul className="list-disc ml-5">
              {passwordRules.map((rule) => (
                <li
                  key={rule.label}
                  className={rule.met ? "text-green-600" : ""}
                >
                  {rule.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-center items-center">
            <Button
              variant="contained"
              sx={primaryPillButtonSx}
              onClick={handlePasswordSubmit}
              disabled={isPasswordPending || !isOldPasswordVerified}
            >
              {isPasswordPending ? "Submitting..." : "Submit"}
            </Button>
          </div>
        </div>
      )}

      {/* FAVORITES TAB */}
      {activeTab === "favorites" && (
        <Favorites
          showDestinationFavorites
          useAiListingsRoute
          showRemoveFavoriteIcons
        />
      )}
      {activeTab === "liked" && (
        <Container padding={false}>
          <div className="min-h-screen rounded-xl bg-white p-6">
            <ContentLikes />
          </div>
        </Container>
      )}
      {activeTab === "reviews" && <Reviews />}

      <Dialog
        open={otpModalOpen}
        onClose={(_event, reason) => {
          if (reason === "backdropClick" || reason === "escapeKeyDown") return;
          setOtpModalOpen(false);
        }}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 4,
            m: { xs: 2, sm: 3 },
            width: { xs: "calc(100% - 32px)", sm: "100%" },
          },
        }}
      >
        <IconButton
          onClick={() => setOtpModalOpen(false)}
          sx={{
            position: "absolute",
            top: { xs: 12, sm: 14 },
            right: { xs: 12, sm: 14 },
            color: "text.secondary",
          }}
        >
          <HiX size={20} />
        </IconButton>

        <DialogContent
          sx={{
            pt: { xs: 5, sm: 6 },
            px: { xs: 2.5, sm: 4 },
            pb: 2,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <Box
            sx={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              bgcolor: "#f0f6ff",
              color: "#1976d2",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              mb: 2,
            }}
          >
            <HiOutlineMail size={28} />
          </Box>

          <h2 className="font-play text-xl sm:text-2xl font-semibold mb-2">
            Verify Your Email
          </h2>
          <p className="text-sm text-gray-600 mb-5 px-2">
            We've sent a 6-digit code to
            <br />
            <span className="font-semibold text-gray-900 break-all">
              {profileForm.email}
            </span>
          </p>

          <TextField
            label="Enter OTP"
            variant="standard"
            fullWidth
            autoFocus
            value={otpValue}
            onChange={(e) => {
              setOtpValue(e.target.value.replace(/\D/g, "").slice(0, 6));
              setOtpError("");
            }}
            onPaste={(e) => {
              e.preventDefault();
              setOtpValue(
                e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6),
              );
              setOtpError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && otpValue.length === 6 && !otpVerifying) {
                handleVerifyEmailOtp();
              }
            }}
            error={!!otpError}
            helperText={otpError}
            inputProps={{
              inputMode: "numeric",
              maxLength: 6,
              style: {
                textAlign: "center",
                fontSize: "1.5rem",
                letterSpacing: "0.5em",
                fontWeight: 600,
              },
            }}
            InputLabelProps={{ sx: floatingLabelSx }}
            sx={{ maxWidth: 280 }}
          />

          <div className="mt-4 text-sm">
            {otpResendCooldown > 0 ? (
              <span className="text-gray-500">
                Resend code in {otpResendCooldown}s
              </span>
            ) : (
              <button
                type="button"
                disabled={otpSending}
                onClick={handleResendEmailOtp}
                className="text-black font-medium hover:underline disabled:opacity-50"
              >
                {otpSending ? "Resending..." : "Resend OTP"}
              </button>
            )}
          </div>
        </DialogContent>

        <DialogActions
          sx={{
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.5,
            px: { xs: 2.5, sm: 4 },
            pb: { xs: 3, sm: 4 },
            pt: 1,
            "& > :not(style) ~ :not(style)": { ml: 0 },
          }}
        >
          <Button
            fullWidth
            onClick={() => setOtpModalOpen(false)}
            disabled={otpVerifying}
            sx={{
              order: { xs: 2, sm: 1 },
              color: "black",
              textTransform: "none",
              borderRadius: 20,
              py: 1,
            }}
          >
            Cancel
          </Button>
          <Button
            fullWidth
            variant="contained"
            onClick={handleVerifyEmailOtp}
            disabled={otpVerifying || otpValue.length !== 6}
            sx={{
              order: { xs: 1, sm: 2 },
              bgcolor: "black",
              textTransform: "none",
              borderRadius: 20,
              py: 1,
              "&:hover": { bgcolor: "#333" },
            }}
          >
            {otpVerifying ? "Verifying..." : "Verify"}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default AiProfile;
