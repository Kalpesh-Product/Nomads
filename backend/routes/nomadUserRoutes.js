import { Router } from "express";
import {
  getContentFavorites, updateContentFavorite, getContributionFavoriteCounts, getContributorRank,
  getContentLikes, updateContentLike,
} from "../controllers/contentFavoriteControllers.js";

import {
  changePassword,
  verifyCurrentPassword,
  favoriteDestinations,
  getLikes,
  getSaves,
  getUserFavoriteDestinations,
  getUserLikes,
  getUsers,
  getUserSaves,
  likeListings,
  saveListings,
  trackDestinationView,
  trackListingView,
  getContributorRoles,
  updateProfile,
  checkProfileEmailExists,
  sendProfileEmailOtp,
  verifyProfileEmailOtp,
} from "../controllers/nomadUserControllers.js";

const router = Router();
router.get("/content-favorites", getContentFavorites);
router.get("/content-favorites/counts", getContributionFavoriteCounts);
router.get("/content-favorites/rank", getContributorRank);
router.patch("/content-favorites", updateContentFavorite);
router.get("/content-likes", getContentLikes);
router.patch("/content-likes", updateContentLike);

router.get("/", getUsers);
router.patch("/profile/:userId", updateProfile);
router.get("/profile/email/check", checkProfileEmailExists);
router.post("/profile/email/send-otp", sendProfileEmailOtp);
router.post("/profile/email/verify-otp", verifyProfileEmailOtp);
router.post("/password/:userId/verify", verifyCurrentPassword);
router.patch("/password/:userId", changePassword);
router.get("/contributor-roles", getContributorRoles);
router.patch("/favorite-destination", favoriteDestinations);
router.get("/favorite-destination/:userId", getUserFavoriteDestinations);
router.patch("/like", likeListings);
router.get("/likes/:userId", getUserLikes);
router.get("/likes", getLikes);
router.patch("/save", saveListings);
router.get("/saves/:userId", getUserSaves);
router.get("/saves", getSaves);
router.post("/destination-view", trackDestinationView);
router.post("/listing-view", trackListingView);

export default router;
