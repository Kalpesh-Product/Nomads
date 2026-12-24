import mongoose from "mongoose";
import NomadUser from "../models/NomadUser.js";
import Blog from "../models/Blog.js";
import News from "../models/News.js";
import Place from "../models/Place.js";
import Event from "../models/Event.js";

const contentTypes = {
  blog: { field: "favoriteBlogs", model: Blog },
  news: { field: "favoriteNews", model: News },
  place: { field: "favoritePlaces", model: Place },
  event: { field: "favoriteEvents", model: Event },
};
const likeTypes = {
  blog: { field: "likeBlogs", model: Blog },
  news: { field: "likeNews", model: News },
  place: { field: "likePlaces", model: Place },
  event: { field: "likeEvents", model: Event },
};
const publishedContent = {
  isDraft: { $ne: true },
  isActive: { $ne: false },
  $or: [{ status: "approved" }, { status: { $exists: false } }],
};

export const getContributionFavoriteCounts = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    // Only expose totals for the signed-in contributor's own content.
    const counts = await Promise.all(Object.entries(contentTypes).map(async ([kind, { field, model }]) => {
      const contributions = await model.find({ contributor: userId }).select("_id").lean();
      const ids = contributions.map((item) => item._id);
      if (!ids.length) return [];

      const totals = await NomadUser.aggregate([
        { $match: { [field]: { $in: ids } } },
        // Intersection deduplicates each account's favorites before counting.
        { $project: { favorites: { $setIntersection: [{ $ifNull: [`$${field}`, []] }, ids] } } },
        { $unwind: "$favorites" },
        { $group: { _id: "$favorites", favoritesCount: { $sum: 1 } } },
      ]);
      const totalsById = new Map(totals.map((row) => [String(row._id), row.favoritesCount]));
      return ids.map((id) => ({ kind, contentId: String(id), favoritesCount: totalsById.get(String(id)) || 0 }));
    }));
    return res.json(counts.flat());
  } catch (error) {
    next(error);
  }
};

export const getContentFavorites = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const user = await NomadUser.findById(userId)
      .select(Object.values(contentTypes).map(({ field }) => field).join(" "))
      .populate(Object.values(contentTypes).map(({ field }) => ({
        path: field,
        match: publishedContent,
      })))
      .lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(Object.entries(contentTypes).flatMap(([kind, { field }]) =>
      (user[field] || []).filter(Boolean).map((item) => ({ kind, item })),
    ));
  } catch (error) {
    next(error);
  }
};

export const updateContentFavorite = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const { kind, contentId, isFavorited } = req.body;
    const config = Object.hasOwn(contentTypes, kind) ? contentTypes[kind] : null;
    if (!config || !mongoose.isObjectIdOrHexString(contentId) || typeof isFavorited !== "boolean") {
      return res.status(400).json({ message: "Missing or invalid fields" });
    }
    if (isFavorited && !await config.model.exists({ _id: contentId, ...publishedContent })) {
      return res.status(404).json({ message: "Content not found" });
    }
    const before = await NomadUser.findById(userId).select(config.field).lean();
    if (!before) return res.status(404).json({ message: "User not found" });
    await NomadUser.findByIdAndUpdate(userId, {
      [isFavorited ? "$addToSet" : "$pull"]: { [config.field]: contentId },
    });
    return res.json({ kind, contentId, isFavorited });
  } catch (error) {
    next(error);
  }
};

export const getContentLikes = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const user = await NomadUser.findById(userId)
      .select(Object.values(likeTypes).map(({ field }) => field).join(" "))
      .populate(Object.values(likeTypes).map(({ field }) => ({
        path: field,
        match: publishedContent,
      })))
      .lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(Object.entries(likeTypes).flatMap(([kind, { field }]) =>
      (user[field] || []).filter(Boolean).map((item) => ({ kind, item })),
    ));
  } catch (error) {
    next(error);
  }
};

export const updateContentLike = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const { kind, contentId, isLiked } = req.body;
    const config = Object.hasOwn(likeTypes, kind) ? likeTypes[kind] : null;
    if (!config || !mongoose.isObjectIdOrHexString(contentId) || typeof isLiked !== "boolean") {
      return res.status(400).json({ message: "Missing or invalid fields" });
    }
    if (isLiked && !await config.model.exists({ _id: contentId, ...publishedContent })) {
      return res.status(404).json({ message: "Content not found" });
    }
    const before = await NomadUser.findById(userId).select(config.field).lean();
    if (!before) return res.status(404).json({ message: "User not found" });
    const alreadyLiked = (before[config.field] || []).some((id) => String(id) === String(contentId));
    await NomadUser.findByIdAndUpdate(userId, {
      [isLiked ? "$addToSet" : "$pull"]: { [config.field]: contentId },
    });
    // Only adjust the count when the like actually changes, so a repeat toggle isn't double-counted.
    let { likeCount } = (await config.model.findById(contentId).select("likeCount").lean()) || {};
    if (alreadyLiked !== isLiked) {
      const updated = await config.model.findByIdAndUpdate(
        contentId,
        { $inc: { likeCount: isLiked ? 1 : -1 } },
        { new: true },
      ).select("likeCount");
      likeCount = updated?.likeCount;
    }
    return res.json({ kind, contentId, isLiked, likeCount: likeCount || 0 });
  } catch (error) {
    next(error);
  }
};

export const getContributorRank = async (req, res, next) => {
  try {
    const userId = req.userData?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    // Sum likes+shares across every content type per contributor, then rank contributors by that total.
    const totalsByContributor = new Map();
    for (const { model } of Object.values(contentTypes)) {
      const rows = await model.aggregate([
        { $match: { contributor: { $ne: null }, ...publishedContent } },
        { $group: {
          _id: "$contributor",
          total: { $sum: { $add: [{ $ifNull: ["$likeCount", 0] }, { $ifNull: ["$shareCount", 0] }] } },
        } },
      ]);
      for (const row of rows) {
        const key = String(row._id);
        totalsByContributor.set(key, (totalsByContributor.get(key) || 0) + row.total);
      }
    }

    const ranked = Array.from(totalsByContributor.entries())
      .map(([contributorId, score]) => ({ contributorId, score }))
      .sort((a, b) => b.score - a.score);

    const index = ranked.findIndex((entry) => entry.contributorId === String(userId));
    return res.json({
      rank: index === -1 ? null : index + 1,
      score: index === -1 ? 0 : ranked[index].score,
      totalContributors: ranked.length,
    });
  } catch (error) {
    next(error);
  }
};

export const incrementContentShareCount = async (req, res, next) => {
  try {
    const { kind, contentId } = req.params;
    const config = Object.hasOwn(contentTypes, kind) ? contentTypes[kind] : null;
    if (!config || !mongoose.isObjectIdOrHexString(contentId)) {
      return res.status(400).json({ message: "Missing or invalid fields" });
    }
    const updated = await config.model.findByIdAndUpdate(
      contentId,
      { $inc: { shareCount: 1 } },
      { new: true },
    ).select("shareCount");
    if (!updated) return res.status(404).json({ message: "Content not found" });
    return res.json({ shareCount: updated.shareCount });
  } catch (error) {
    next(error);
  }
};
