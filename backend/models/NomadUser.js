import mongoose from "mongoose";
import crypto from "crypto";
import bcrypt from "bcrypt";

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      trim: true,
      required: [true, "Full name is required"],
    },
    // Deprecated: firstName and lastName. Use fullName instead.
    firstName: {
      type: String,
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      match: [
        /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/,
        "Please use a valid email address",
      ],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters long"],
      maxlength: [72, "Password cannot exceed 72 characters"],
    },
    resetPasswordToken: String,
    resetPasswordExpire: Date,
    country: {
      type: String,
      trim: true,
    },
    countryOfResidence: {
      type: String,
      trim: true,
    },
    state: {
      type: String,
      trim: true,
    },
    salary: {
      type: String,
      trim: true,
    },
    designation: {
      type: String,
      trim: true,
    },
    contactCode: { type: String, trim: true, default: "" },
    contactNumber: { type: String, trim: true, required: true },
    saves: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Company",
      },
    ],
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Company",
      },
    ],
    favoriteDestination: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "StateWiseWeightV2",
      },
    ],
    favoriteBlogs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Blog" }],
    favoriteNews: [{ type: mongoose.Schema.Types.ObjectId, ref: "News" }],
    favoritePlaces: [{ type: mongoose.Schema.Types.ObjectId, ref: "Place" }],
    favoriteEvents: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
    likeBlogs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Blog" }],
    likeNews: [{ type: mongoose.Schema.Types.ObjectId, ref: "News" }],
    likePlaces: [{ type: mongoose.Schema.Types.ObjectId, ref: "Place" }],
    likeEvents: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
    isBlogger: {
      type: Boolean,
      default: false,
    },
    isNewsWriter: {
      type: Boolean,
      default: false,
    },
    isEventWriter: {
      type: Boolean,
      default: false,
    },
    isPlaceWriter: {
      type: Boolean,
      default: false,
    },
    isVisaPartner: {
      type: Boolean,
      default: false,
    },
    isCompanySetupPartner: {
      type: Boolean,
      default: false,
    },
    isActivationSupportPartner: {
      type: Boolean,
      default: false,
    },
    isConsultationSupportPartner: {
      type: Boolean,
      default: false,
    },
    isWorkationPartner: {
      type: Boolean,
      default: false,
    },
    // Testing-phase gate for the Destination Comparison feature — staff turn
    // this on per user in Master Panel until the feature is verified and
    // made public. See AiSidebar.jsx's flag-gated menu items.
    hasDestinationComparisonAccess: {
      type: Boolean,
      default: false,
    },
    contributionsActivationEmailSentAt: {
      type: Date,
      default: null,
    },
    refreshToken: {
      type: String,
    },
  },
  { timestamps: true },
);

// Hash password before saving
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Compare entered password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Generate reset token
userSchema.methods.getResetPasswordToken = function () {
  const resetToken = crypto.randomBytes(20).toString("hex");

  // Hash and set to resetPasswordToken
  this.resetPasswordToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  // Set expiration time (15 min)
  this.resetPasswordExpire = Date.now() + 15 * 60 * 1000;

  return resetToken;
};

export default mongoose.model("NomadUser", userSchema);
