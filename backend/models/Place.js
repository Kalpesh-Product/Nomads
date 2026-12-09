import { contributionLifecycleFields } from "../utils/contributionLifecycle.js";
import mongoose from "mongoose";

const placeSchema = new mongoose.Schema(
  {
    serialNumber: {
      type: String,
      trim: true,
      default: "",
    },
    link: {
      type: String,
      trim: true,
      default: "",
    },
    mainImage: {
      type: String,
      trim: true,
      default: "",
    },
    placeName: {
      type: String,
      required: true,
      trim: true,
    },
    shortDescription: {
      type: String,
      trim: true,
      default: "",
    },
    address: {
      type: String,
      trim: true,
      default: "",
    },
    googleMapsLink: {
      type: String,
      trim: true,
      default: "",
    },
    rating: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: String,
      trim: true,
      default: "",
    },
    month: {
      type: String,
      trim: true,
      default: "",
    },
    venue: {
      type: String,
      trim: true,
      default: "",
    },
    latitude: {
      type: Number,
      min: -90,
      max: 90,
    },
    longitude: {
      type: Number,
      min: -180,
      max: 180,
    },
    destination: {
      type: String,
      required: true,
      trim: true,
    },
    placeType: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved",
    },
    contributor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NomadUser",
    },
    isDraft: {
      type: Boolean,
      default: false,
    },
    sections: [
      {
        title: { type: String, default: "" },
        image: { type: String, default: "" },
        content: { type: String, default: "" },
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    likeCount: {
      type: Number,
      default: 0,
    },
    shareCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true },
);

placeSchema.index({ destination: 1 });

placeSchema.add(contributionLifecycleFields);

const Place = mongoose.model("Place", placeSchema, "places");

export default Place;
