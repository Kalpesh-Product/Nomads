import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import NomadUser from "../models/NomadUser.js";
import StateWiseWeightV2 from "../models/StateWiseWeightV2.js";
import NomadDestinationView from "../models/NomadDestinationView.js";
import NomadListingView from "../models/NomadListingView.js";
import Otp from "../models/Otp.js";
import { sendMail } from "../config/mailer.js";
import { renderNotificationEmail } from "../utils/emailTemplates.js";
import bcrypt from "bcrypt";

const EMAIL_REGEX =
  /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

const getProfileEmailOtpSecret = () =>
  process.env.PROFILE_EMAIL_OTP_SECRET || process.env.ACCESS_TOKEN_SECRET;

const signProfileEmailVerification = (userId, email) => {
  const secret = getProfileEmailOtpSecret();
  if (!secret) throw new Error("Profile email OTP secret not configured");
  return jwt.sign(
    { purpose: "profile_email_change_session", userId: String(userId), email },
    secret,
    { expiresIn: "15m" },
  );
};

const verifyProfileEmailVerification = (token) => {
  const secret = getProfileEmailOtpSecret();
  if (!secret) throw new Error("Profile email OTP secret not configured");
  return jwt.verify(token, secret);
};

// GET /user/profile/email/check  ?userId&email
// Lightweight, no-OTP existence check used for live validation as the user types.
export const checkProfileEmailExists = async (req, res, next) => {
  try {
    const { userId, email } = req.query;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!normalizedEmail) {
      return res.status(400).json({ message: "Email is required" });
    }

    const filter = { email: normalizedEmail };
    if (mongoose.Types.ObjectId.isValid(userId)) {
      filter._id = { $ne: userId };
    }

    const exists = await NomadUser.exists(filter);
    return res.status(200).json({ exists: Boolean(exists) });
  } catch (error) {
    next(error);
  }
};

// POST /user/profile/email/send-otp  { userId, email }
export const sendProfileEmailOtp = async (req, res, next) => {
  try {
    const { userId, email } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: "Enter a valid email address" });
    }

    const existingUser = await NomadUser.findOne({
      email: normalizedEmail,
      _id: { $ne: userId },
    })
      .lean()
      .exec();
    if (existingUser) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    const otp = `${Math.floor(100000 + Math.random() * 900000)}`;
    await Otp.updateMany(
      { email: normalizedEmail, purpose: "profile_email_change", isUsed: false },
      { $set: { isUsed: true } },
    );
    await Otp.create({
      email: normalizedEmail,
      code: otp,
      purpose: "profile_email_change",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      payload: { userId: String(userId) },
    });

    await sendMail({
      to: normalizedEmail,
      subject: "Verify Your New Email - WONO",
      html: renderNotificationEmail({
        heroTitle: "Verify Your Email",
        heroSubtitle: "Use the verification code below to confirm this email change.",
        greetingHtml: `
          <p style="margin:0 0 4px;">Hello,</p>
          <p class="email-text" style="margin:0;">Use the verification code below to verify this email address for your WONO profile.</p>
        `,
        otpCode: { code: otp, expiryMinutes: 10 },
        noteHtml:
          "For your security, never share this verification code with anyone.<br/><br/><b>Didn't request this?</b> You can safely ignore this email.",
      }),
    });

    return res.status(200).json({ message: "OTP sent successfully.", email: normalizedEmail });
  } catch (error) {
    next(error);
  }
};

// POST /user/profile/email/verify-otp  { userId, email, otp }
export const verifyProfileEmailOtp = async (req, res, next) => {
  try {
    const { userId, email, otp } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    if (!normalizedEmail || !otp) {
      return res.status(400).json({ message: "Email and OTP are required." });
    }

    const otpRecord = await Otp.findOne({
      email: normalizedEmail,
      purpose: "profile_email_change",
      isUsed: false,
    }).sort({ createdAt: -1 });

    if (!otpRecord) return res.status(400).json({ message: "Please request OTP first." });
    if (new Date(otpRecord.expiresAt).getTime() < Date.now()) {
      otpRecord.isUsed = true;
      await otpRecord.save();
      return res.status(400).json({ message: "OTP expired. Please request a new OTP." });
    }
    if (otpRecord.attempts >= 5) {
      otpRecord.isUsed = true;
      await otpRecord.save();
      return res.status(429).json({ message: "OTP attempts exceeded. Request a new OTP." });
    }
    if (String(otpRecord.code) !== String(otp)) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ message: "Invalid OTP" });
    }

    otpRecord.isUsed = true;
    await otpRecord.save();

    const emailVerificationToken = signProfileEmailVerification(userId, normalizedEmail);
    return res.status(200).json({
      message: "OTP verified successfully.",
      emailVerificationToken,
      email: normalizedEmail,
    });
  } catch (error) {
    next(error);
  }
};

const normalizeFavoriteDestinationImages = (destination = {}) => {
  const rawImages =
    destination.images instanceof Map
      ? Object.fromEntries(destination.images)
      : destination.images && typeof destination.images === "object"
        ? destination.images
        : {};
  const images = Object.fromEntries(
    Object.entries(rawImages).map(([slotKey, image]) => [
      slotKey,
      typeof image === "string"
        ? { url: image, s3Key: "" }
        : {
            url: String(image?.url || image?.imageUrl || "").trim(),
            s3Key: String(image?.s3Key || "").trim(),
          },
    ]),
  );

  const imageUrls = Object.values(images)
    .map((image) => image?.url)
    .filter(Boolean);

  const fallbackImageUrls = Array.isArray(destination.imageUrls)
    ? destination.imageUrls.filter(Boolean)
    : typeof destination.imageUrl === "string" && destination.imageUrl.trim()
      ? [destination.imageUrl.trim()]
      : typeof destination.imagelink === "string" && destination.imagelink.trim()
        ? [destination.imagelink.trim()]
        : [];

  const resolvedImageUrls = imageUrls.length ? imageUrls : fallbackImageUrls;
  const resolvedImageUrl = resolvedImageUrls.length
    ? resolvedImageUrls[Math.floor(Math.random() * resolvedImageUrls.length)]
    : "";

  return {
    ...destination,
    images,
    imageUrls: resolvedImageUrls,
    imageUrl: resolvedImageUrl,
  };
};

const getRequestIpAddress = (req) => {
  const forwardedFor = String(req.headers?.["x-forwarded-for"] || "")
    .split(",")[0]
    .trim();
  const rawIp =
    forwardedFor ||
    String(req.headers?.["x-real-ip"] || "").trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    "";
  return String(rawIp).replace(/^::ffff:/, "").trim();
};

export const getUsers = async (req, res, next) => {
  try {
    const { userId } = req.query;
    let query = {};

    if (userId) {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({
          message: "Invalid Id provided",
        });
      }
      query._id = userId;
    }

    const users = await NomadUser.find(query).populate([
      { path: "saves", select: "" },
      { path: "likes", select: "" },
      { path: "favoriteDestination", select: "" },
    ]);

    if (!users || !users.length) {
      return res.status(400).json({
        message: "No users found",
      });
    }

    return res.status(200).json(users);
  } catch (error) {
    console.error("[getUsers] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const updateProfile = async (req, res) => {
  try {
    console.log("profile");
    const { userId } = req.params;
    const {
      fullName,
      email,
      country,
      state,
      salary,
      designation,
      contactCode,
      contactNumber,
      emailVerificationToken,
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const user = await NomadUser.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();

      if (!normalizedEmail) {
        return res.status(400).json({ message: "Email is required" });
      }

      if (!EMAIL_REGEX.test(normalizedEmail)) {
        return res
          .status(400)
          .json({ message: "Please use a valid email address" });
      }

      if (normalizedEmail !== user.email) {
        const existingUser = await NomadUser.findOne({
          email: normalizedEmail,
          _id: { $ne: user._id },
        }).lean();

        if (existingUser) {
          return res.status(409).json({ message: "Email is already in use" });
        }

        let decodedVerification;
        try {
          decodedVerification = emailVerificationToken
            ? verifyProfileEmailVerification(emailVerificationToken)
            : null;
        } catch {
          decodedVerification = null;
        }

        if (
          !decodedVerification ||
          decodedVerification.userId !== String(user._id) ||
          decodedVerification.email !== normalizedEmail
        ) {
          return res
            .status(400)
            .json({ message: "Please verify your new email before saving." });
        }
      }

      user.email = normalizedEmail;
    }

    if (fullName) user.fullName = fullName.trim();
    if (country) user.country = country.trim();
    if (state) user.state = state.trim();
    if (salary) user.salary = salary.trim();
    if (designation) user.designation = designation.trim();
    if (contactCode) user.contactCode = contactCode.trim();
    if (contactNumber) user.contactNumber = contactNumber.trim();

    const updatedUser = await user.save();

    return res.status(200).json({
      message: "Profile updated successfully",
      user: {
        id: updatedUser._id,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        country: updatedUser.country,
        state: updatedUser.state,
        salary: updatedUser.salary,
        designation: updatedUser.designation,
        contactCode: updatedUser.contactCode,
        contactNumber: updatedUser.contactNumber,
        isBlogger: updatedUser.isBlogger,
        isNewsWriter: updatedUser.isNewsWriter,
        isEventWriter: updatedUser.isEventWriter,
        isPlaceWriter: updatedUser.isPlaceWriter,
        hasDestinationComparisonAccess: updatedUser.hasDestinationComparisonAccess,
      },
    });
  } catch (error) {
    console.error("[updateProfile] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const verifyCurrentPassword = async (req, res) => {
  try {
    const { userId } = req.params;
    const { oldPassword } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!oldPassword) {
      return res.status(400).json({ message: "Current password is required" });
    }

    const user = await NomadUser.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Incorrect current password" });
    }

    return res.status(200).json({ message: "Password verified" });
  } catch (error) {
    console.error("[verifyCurrentPassword] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { userId } = req.params;
    const { oldPassword, newPassword, confirmPassword } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!oldPassword || !newPassword || !confirmPassword) {
      return res
        .status(400)
        .json({ message: "Current, new and confirm passwords are required" });
    }

    if (newPassword !== confirmPassword) {
      return res
        .status(400)
        .json({ message: "New and confirm password doesn't match" });
    }

    const user = await NomadUser.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Incorrect current password" });
    }

    const isSameAsOld = await bcrypt.compare(newPassword, user.password);
    if (isSameAsOld) {
      return res
        .status(400)
        .json({ message: "New password cannot be the same as your current password" });
    }

    if (newPassword.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters long" });
    }
    if (newPassword.length > 72) {
      return res
        .status(400)
        .json({ message: "Password cannot exceed 72 characters" });
    }

    // const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = newPassword;
    // user.refreshToken = "";
    await user.save();

    // res.clearCookie("nomadCookie", {
    //   httpOnly: true,
    //   sameSite: "None",
    //   secure: true,
    // });

    return res.status(200).json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("[changePassword] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getContributorRoles = async (req, res, next) => {
  try {
    const user = await NomadUser.findById(req.userData?._id)
      .select("isBlogger isNewsWriter isEventWriter isPlaceWriter hasDestinationComparisonAccess").lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.status(200).json({ user });
  } catch (error) {
    return next(error);
  }
};

export const saveListings = async (req, res, next) => {
  try {
    const { listingId, userId, isSaved } = req.body;

    if (!listingId || !userId || typeof isSaved !== "boolean") {
      return res.status(400).json({ message: "Missing or invalid fields" });
    }

    let updatedUser;

    if (isSaved) {
      // Add to likes
      updatedUser = await NomadUser.findByIdAndUpdate(
        userId,
        { $addToSet: { saves: listingId } },
        { new: true },
      );
    } else {
      // Remove from likes
      updatedUser = await NomadUser.findByIdAndUpdate(
        userId,
        { $pull: { saves: listingId } },
        { new: true },
      );
    }

    if (!updatedUser) {
      return res.status(400).json({ message: "Failed to update saves" });
    }

    const saveCount = await NomadUser.countDocuments({ saves: listingId });

    return res.status(200).json({
      message: isSaved ? "You saved" : "You unsaved",
      saveCount,
    });
  } catch (error) {
    next(error);
  }
};

export const getUserSaves = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid userId" });
    }

    const user = await NomadUser.findById(userId)
      .populate({ path: "saves" })
      .select("saves likes")
      .lean();

    if (!user || !user.saves?.length) {
      return res.status(200).json([]);
    }

    const companyIds = user.saves.map((company) => company._id);
    const likeCounts = await NomadUser.aggregate([
      { $unwind: "$likes" },
      { $match: { likes: { $in: companyIds } } },
      { $group: { _id: "$likes", count: { $sum: 1 } } },
    ]);
    const likeCountMap = new Map(likeCounts.map((row) => [row._id.toString(), row.count]));
    const likedSet = new Set((user.likes || []).map((id) => id.toString()));

    return res.status(200).json(
      user.saves.map((company) => ({
        ...company,
        likeCount: likeCountMap.get(company._id.toString()) || 0,
        isLiked: likedSet.has(company._id.toString()),
      })),
    );
  } catch (error) {
    console.error("[getSaves] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getSaves = async (req, res) => {
  try {
    const users = await NomadUser.find().populate({ path: "saves" }).lean();

    if (!users || users.length === 0) {
      return res.status(200).json([]);
    }

    const allSaves = users.flatMap((user) => user.saves || []);

    return res.status(200).json(allSaves);
  } catch (error) {
    console.error("[getSaves] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getUserLikes = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid userId" });
    }

    const user = await NomadUser.findById(userId)
      .populate({ path: "likes" })
      .select("likes saves")
      .lean();

    if (!user || !user.likes?.length) {
      return res.status(200).json([]);
    }

    const companyIds = user.likes.map((company) => company._id);
    const likeCounts = await NomadUser.aggregate([
      { $unwind: "$likes" },
      { $match: { likes: { $in: companyIds } } },
      { $group: { _id: "$likes", count: { $sum: 1 } } },
    ]);
    const likeCountMap = new Map(likeCounts.map((row) => [row._id.toString(), row.count]));
    const savedSet = new Set((user.saves || []).map((id) => id.toString()));

    // ✅ Return a flat array of liked companies
    return res.status(200).json(
      user.likes.map((company) => ({
        ...company,
        likeCount: likeCountMap.get(company._id.toString()) || 0,
        isSaved: savedSet.has(company._id.toString()),
      })),
    );
  } catch (error) {
    console.error("[getLikes] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getLikes = async (req, res) => {
  try {
    const users = await NomadUser.find().populate({ path: "likes" }).lean();

    if (!users || users.length === 0) {
      return res.status(200).json([]);
    }

    const allLikes = users.flatMap((user) => user.likes || []);

    return res.status(200).json(allLikes);
  } catch (error) {
    console.error("[getLikes] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getUserFavoriteDestinations = async (req, res) => {
  try {
    const { userId } = req.params;
    const authenticatedUserId = req.userData?._id?.toString();

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid userId" });
    }

    if (!authenticatedUserId || authenticatedUserId !== userId) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const user = await NomadUser.findById(userId)
      .populate({ path: "favoriteDestination" })
      .lean();

    if (!user || !user.favoriteDestination?.length) {
      return res.status(200).json([]);
    }

    return res
      .status(200)
      .json(user.favoriteDestination.map(normalizeFavoriteDestinationImages));
  } catch (error) {
    console.error("[getUserFavoriteDestinations] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const favoriteDestinations = async (req, res, next) => {
  try {
    const { destinationId, isFavorited } = req.body;
    const userId = req.userData?._id;

    if (
      !destinationId ||
      !userId ||
      typeof isFavorited !== "boolean" ||
      !mongoose.Types.ObjectId.isValid(destinationId)
    ) {
      return res.status(400).json({ message: "Missing or invalid fields" });
    }

    const destinationExists = await StateWiseWeightV2.exists({
      _id: destinationId,
    });

    if (!destinationExists) {
      return res.status(404).json({ message: "Destination not found" });
    }

    let updatedUser;

    if (isFavorited) {
      updatedUser = await NomadUser.findByIdAndUpdate(
        userId,
        { $addToSet: { favoriteDestination: destinationId } },
        { new: true },
      );
    } else {
      updatedUser = await NomadUser.findByIdAndUpdate(
        userId,
        { $pull: { favoriteDestination: destinationId } },
        { new: true },
      );
    }

    if (!updatedUser) {
      return res
        .status(400)
        .json({ message: "Failed to update favorite destinations" });
    }

    return res.status(200).json({
      message: isFavorited
        ? "Destination added to favorites"
        : "Destination removed from favorites",
      favoriteDestination: updatedUser.favoriteDestination,
    });
  } catch (error) {
    next(error);
  }
};

export const likeListings = async (req, res, next) => {
  try {
    const { listingId, userId, isLiked } = req.body;

    if (!listingId || !userId || typeof isLiked !== "boolean") {
      return res.status(400).json({ message: "Missing or invalid fields" });
    }

    let updatedUser;

    if (isLiked) {
      // Add to likes
      updatedUser = await NomadUser.findByIdAndUpdate(
        userId,
        { $addToSet: { likes: listingId } },
        { new: true },
      );
    } else {
      // Remove from likes
      updatedUser = await NomadUser.findByIdAndUpdate(
        userId,
        { $pull: { likes: listingId } },
        { new: true },
      );
    }

    if (!updatedUser) {
      return res.status(400).json({ message: "Failed to update likes" });
    }

    const likeCount = await NomadUser.countDocuments({ likes: listingId });

    return res.status(200).json({
      message: isLiked ? "You liked" : "You unliked",
      likes: updatedUser.likes,
      likeCount,
    });
  } catch (error) {
    next(error);
  }
};

// Best-effort: records which destination a signed-in user viewed (continent
// / country / state — this app has no separate city level). Fire-and-forget
// from the frontend, so failures here should never surface to the caller.
export const trackDestinationView = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const { continent, country, state, title } = req.body || {};
    const trimmedCountry = String(country || "").trim();
    const trimmedState = String(state || "").trim();
    if (!trimmedCountry || !trimmedState) {
      return res.status(400).json({ message: "country and state are required" });
    }

    await NomadDestinationView.create({
      userId,
      continent: String(continent || "").trim(),
      country: trimmedCountry,
      state: trimmedState,
      title: String(title || "").trim(),
      ipAddress: getRequestIpAddress(req),
    });

    return res.status(201).json({ message: "Destination view recorded" });
  } catch (error) {
    next(error);
  }
};

export const trackDestinationClick = async (req, res, next) => {
  try {
    const {
      continent,
      country,
      state,
      city,
      title,
      sourcePage,
      pagePath,
      referrer,
      sessionId,
    } = req.body || {};
    const refreshToken = req.cookies?.nomadCookie;
    let userId = null;

    if (refreshToken) {
      try {
        const user = await NomadUser.findOne({ refreshToken }).select("_id").lean().exec();
        userId = user?._id || null;
      } catch (error) {
        userId = null;
      }
    }

    const trimmedCountry = String(country || "").trim();
    const trimmedState = String(state || city || "").trim();

    if (!trimmedCountry || !trimmedState) {
      return res.status(400).json({ message: "country and state are required" });
    }

    await NomadDestinationView.create({
      userId,
      continent: String(continent || "").trim(),
      country: trimmedCountry,
      state: trimmedState,
      title: String(title || "").trim(),
      sourcePage: String(sourcePage || "").trim(),
      pagePath: String(pagePath || "").trim(),
      referrer: String(referrer || "").trim(),
      sessionId: String(sessionId || "").trim(),
      ipAddress: getRequestIpAddress(req),
    });

    return res.status(201).json({ message: "Destination click recorded" });
  } catch (error) {
    next(error);
  }
};

export const trackListingClick = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.nomadCookie;
    let userId = null;

    if (refreshToken) {
      try {
        const user = await NomadUser.findOne({ refreshToken }).select("_id").lean().exec();
        userId = user?._id || null;
      } catch (error) {
        userId = null;
      }
    }

    const {
      companyId,
      businessId,
      companyName,
      city,
      state,
      country,
      continent,
      sourcePage,
      sourceView,
      pagePath,
      referrer,
      sessionId,
    } = req.body || {};
    const trimmedCompanyName = String(companyName || "").trim();
    if (!trimmedCompanyName) {
      return res.status(400).json({ message: "companyName is required" });
    }

    await NomadListingView.create({
      userId,
      companyId: String(companyId || "").trim(),
      businessId: String(businessId || "").trim(),
      companyName: trimmedCompanyName,
      city: String(city || "").trim(),
      state: String(state || "").trim(),
      country: String(country || "").trim(),
      continent: String(continent || "").trim(),
      sourcePage: String(sourcePage || "").trim(),
      sourceView: ["list", "map"].includes(String(sourceView || "").trim().toLowerCase())
        ? String(sourceView || "").trim().toLowerCase()
        : "",
      pagePath: String(pagePath || "").trim(),
      referrer: String(referrer || "").trim(),
      sessionId: String(sessionId || "").trim(),
      ipAddress: getRequestIpAddress(req),
    });

    return res.status(201).json({ message: "Listing click recorded" });
  } catch (error) {
    next(error);
  }
};

// Best-effort: records which specific listing/company a signed-in user
// opened. Fire-and-forget from the frontend, so failures here should never
// surface to the caller.
export const trackListingView = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const { companyId, businessId, companyName, city, state, country, continent } =
      req.body || {};
    const trimmedCompanyName = String(companyName || "").trim();
    if (!trimmedCompanyName) {
      return res.status(400).json({ message: "companyName is required" });
    }

    await NomadListingView.create({
      userId,
      companyId: String(companyId || "").trim(),
      businessId: String(businessId || "").trim(),
      companyName: trimmedCompanyName,
      city: String(city || "").trim(),
      state: String(state || "").trim(),
      country: String(country || "").trim(),
      continent: String(continent || "").trim(),
      ipAddress: getRequestIpAddress(req),
    });

    return res.status(201).json({ message: "Listing view recorded" });
  } catch (error) {
    next(error);
  }
};
