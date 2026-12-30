import Company from "../models/Company.js";
import Review from "../models/Reviews.js";
import PointOfContact from "../models/PointOfContact.js";
import { Readable } from "stream";
import csvParser from "csv-parser";
import {
  deleteFileFromS3ByUrl,
  uploadImageWithWebpCopy,
} from "../config/s3Config.js";
import mongoose from "mongoose";
import Lead from "../models/Lead.js";
import axios from "axios";
import TestListing from "../models/TestCompany.js";
import NomadUser from "../models/NomadUser.js";
import SpecialAccessUser from "../models/SpecialAccessUser.js";
import {
  buildListingShareData,
  renderListingSharePage,
} from "../utils/listingSharePage.js";
import { fixedAmenitiesMap } from "../config/amenitiesMap.js";
import { getProductSeoEntry } from "../utils/productSeoLookup.js";
import { moveVerificationRequest } from "./verificationControllers.js";

// Fields the growing "type it and it becomes an option for the next host"
// dropdown is allowed to read distinct values from — whitelisted so the
// query param can't be pointed at arbitrary schema fields.
const ADDITIVE_FIELD_OPTIONS = new Set(["services", "units"]);

// Verification badges are payment-gated with an expiry date, but nothing
// writes isVerified back to false once verificationExpiresAt passes — it's
// computed live on every read instead, so there's no cron needed to keep it
// in sync.
function computeEffectiveVerification(company) {
  const expired =
    company.verificationExpiresAt &&
    new Date(company.verificationExpiresAt) <= new Date();
  const isVerified = Boolean(company.isVerified) && !expired;
  return {
    isVerified,
    verificationTier: expired ? null : company.verificationTier,
    // What the public site should actually render — same as isVerified
    // unless the host has chosen to hide the badge on this listing.
    verifiedBadgeVisible: isVerified && !company.verifiedBadgeHidden,
  };
}

const parseCsvRows = (file) =>
  new Promise((resolve, reject) => {
    const rows = [];
    const stream = Readable.from(file.buffer.toString("utf-8").trim());

    stream
      .pipe(csvParser())
      .on("data", (row) => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", (err) => reject(err));
  });

const buildCompanyLookupKey = ({
  name,
  city,
  state,
  country,
}) =>
  `${name?.trim()?.toLowerCase()}|${city?.trim()?.toLowerCase()}|${state
    ?.trim()
    ?.toLowerCase()}|${country?.trim()?.toLowerCase()}`;

// Emails granted special access (managed from the Wono Master Panel's User
// Access module) can browse non-public listings on the public site too, not
// just the extra countries/states getUniqueDataLocations already gives them.
// Resolved from userId (not a client-supplied email) so this can't be spoofed
// by just claiming to be special in the request.
export const isSpecialAccessUser = async (userId) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return false;
  const user = await NomadUser.findById(userId).select("email").lean();
  const email = String(user?.email || "").toLowerCase().trim();
  if (!email) return false;
  const specialUser = await SpecialAccessUser.findOne({ email }).lean();
  return Boolean(specialUser);
};

const buildVisibleNomadReviewQuery = (criteria = {}) => ({
  ...criteria,
  status: "approved",
  isEnabled: { $ne: false },
  $or: [
    { source: "nomad" },
    { source: { $exists: false } },
    { reviewSource: /^Nomads Website$/i },
  ],
});

const normalizeLogo = (logo) => {
  if (!logo) return undefined;

  if (typeof logo === "string") {
    const url = logo.trim();
    return url ? { url, id: "" } : undefined;
  }

  if (typeof logo === "object") {
    const url = typeof logo.url === "string" ? logo.url.trim() : "";
    const id = typeof logo.id === "string" ? logo.id : "";
    return url ? { url, id } : undefined;
  }

  return undefined;
};

const COMPANY_LOCATIONS_CACHE_TTL_MS = 5 * 60 * 1000;
let companyLocationsCache = {
  data: null,
  expiresAt: 0,
  pendingRequest: null,
};

const LISTING_GOOGLE_METRICS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const listingGoogleMetricsCache = new Map();

const getListingGoogleMetricsCacheKey = (companyData) =>
  [
    companyData?._id?.toString(),
    companyData?.companyType,
    companyData?.state,
    companyData?.latitude,
    companyData?.longitude,
  ]
    .filter((value) => value !== undefined && value !== null && value !== "")
    .join("|");

const loadCompanyLocations = async () => {
  const companies = await Company.find({ isActive: true })
    .select("country state continent isPublic -_id")
    .lean()
    .exec();

  const countryMap = new Map();

  for (const company of companies) {
    const country = company.country?.trim();
    const state = company.state?.trim();
    const continent = company.continent?.trim() || "Unknown";
    const isPublic = !!company.isPublic;

    if (!country || !state) continue;

    if (!countryMap.has(country)) {
      countryMap.set(country, {
        states: new Map(),
        continent,
      });
    }

    const existing = countryMap.get(country);

    if (continent !== "Unknown" && existing.continent === "Unknown") {
      existing.continent = continent;
    }

    if (!existing.states.has(state)) {
      existing.states.set(state, { name: state, isPublic });
    } else if (isPublic) {
      existing.states.get(state).isPublic = true;
    }
  }

  return Array.from(countryMap.entries()).map(
    ([country, { states, continent }]) => ({
      country,
      states: Array.from(states.values()),
      continent,
    }),
  );
};

// Utility to calculate distance between two lat/lng points in meters
function getDistanceFromLatLonInM(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // distance in meters
}

export const bulkInsertCompanies = async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      return res
        .status(400)
        .json({ message: "Please provide a valid CSV file" });
    }

    const rows = await parseCsvRows(file);
    const lookupKeys = [
      ...new Set(
        rows
          .map((row) =>
            buildCompanyLookupKey({
              name: row["Business Name"],
              city: row["City"],
              state: row["State"],
              country: row["Country"],
            }),
          )
          .filter((key) => key && !key.includes("undefined")),
      ),
    ];
    const businessIds = [
      ...new Set(
        rows
          .map((row) => row["Business ID"]?.trim())
          .filter(Boolean),
      ),
    ];

    const hostCompanies = await axios.get(
      "http://localhost:5007/api/hosts/companies",
      {
        params: { lookupKeys: lookupKeys.join("\n") },
      },
    );

    const companyMap = new Map();
    hostCompanies.data.forEach((company) => {
      const key = `${company.companyName
        ?.trim()
        .toLowerCase()}|${company.companyCity
        ?.trim()
        .toLowerCase()}|${company.companyState
        ?.trim()
        .toLowerCase()}|${company.companyCountry?.trim().toLowerCase()}`;
      companyMap.set(key, company.companyId);
    });

    const existingCompanies = await Company.find({
      businessId: { $in: businessIds },
    }).select("businessId");
    const existingBusinessIds = new Set(
      existingCompanies.map((c) => c.businessId?.trim()).filter(Boolean),
    );

    const companies = rows.map((row) => {
      const rowKey = buildCompanyLookupKey({
        name: row["Business Name"],
        city: row["City"],
        state: row["State"],
        country: row["Country"],
      });

        return {
          businessId: row["Business ID"]?.trim(),
          companyId: companyMap.get(rowKey) || "",
          companyName: row["Business Name"]?.trim(),
          companyTitle: row["Business Name"]?.trim(),
          registeredEntityName: row["Registered Entity name"]?.trim(),
          website: row["Website"]?.trim() || null,
          address: row["Address"]?.trim(),
          city: row["City"]?.trim(),
          state: row["State"]?.trim(),
          country: row["Country"]?.trim(),
          continent: row["Continent"]?.trim(),
          about: row["About"]?.trim(),
          totalSeats: parseInt(row["Total Seats"]?.trim()) || null,
          latitude: parseFloat(row["latitude"]?.trim()),
          longitude: parseFloat(row["longitude"]?.trim()),
          googleMap: row["Google map"]?.trim() || null,
          ratings: parseFloat(row["Ratings"]) || 0,
          totalReviews: parseInt(row["Total Reviews"]?.trim()) || 0,
          inclusions: row["Inclusions"]?.trim(),
          services: row["Services"]?.trim(),
          units: row["Units"]?.trim(),
          companyType: row["Type"]?.trim()?.split(" ").length
            ? row["Type"]?.trim()?.split(" ").join("").toLowerCase()
            : row["Type"]?.trim()?.toLowerCase(),
        };
    });

        try {
          const seenInCSV = new Set();
          const uniqueCompanies = [];
          const skippedMissingCompanyId = [];
          let skippedExisting = 0;
          let skippedDuplicateInCSV = 0;

          for (const company of companies) {
            if (!company.businessId) continue;

            const businessId = company.businessId.trim();

            // Missing companyId check
            if (!company.companyId) {
              skippedMissingCompanyId.push({
                businessId,
                companyName: company.companyName,
                city: company.city,
                state: company.state,
                country: company.country,
                reason: "Missing companyId mapping from master panel",
              });
              continue;
            }

            // Check if already exists in DB
            if (existingBusinessIds.has(businessId)) {
              skippedExisting++;
              continue;
            }

            // Duplicates within CSV
            if (seenInCSV.has(businessId)) {
              skippedDuplicateInCSV++;
              continue;
            }

            seenInCSV.add(businessId);
            uniqueCompanies.push(company);
          }

          // Log bad data
          if (skippedMissingCompanyId.length) {
            console.log(
              "\n=== COMPANIES MISSING COMPANY ID (from master panel) ===",
            );
            console.table(
              skippedMissingCompanyId.map((c) => ({
                businessId: c.businessId,
                companyName: c.companyName,
                city: c.city,
                state: c.state,
                country: c.country,
              })),
            );
          }

          // Proceed with insert
          const result = await Company.insertMany(uniqueCompanies);
          const insertedCount = result.length;

          res.status(200).json({
            message: "Bulk insert completed",
            total: companies.length,
            inserted: insertedCount,
            skippedExisting,
            skippedDuplicateInCSV,
            skippedMissingCompanyId: skippedMissingCompanyId.length,
            missingCompanyIds: skippedMissingCompanyId,
          });
        } catch (insertError) {
          if (insertError.name === "BulkWriteError") {
            const insertedCount = insertError.result?.nInserted || 0;

            res.status(200).json({
              message: "Bulk insert completed with partial failure",
              total: companies.length,
              inserted: insertedCount,
              writeErrors: insertError.writeErrors?.map((e) => ({
                index: e.index,
                errmsg: e.errmsg,
                code: e.code,
              })),
            });
          } else {
            // Log the companies that likely caused validation failure
            console.log("\n=== VALIDATION FAILED COMPANIES ===");
            console.table(
              companies
                .filter((c) => !c.companyId)
                .map((c) => ({
                  businessId: c.businessId,
                  companyName: c.companyName,
                  city: c.city,
                  state: c.state,
                  country: c.country,
                })),
            );

            res.status(500).json({
              message: "Unexpected error during bulk insert",
              error: insertError.message,
            });
          }
        }
  } catch (error) {
    console.log(error);
    next(error);
  }
};

export const bulkUpdateCompanyInclusions = async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      return res
        .status(400)
        .json({ message: "Please provide a valid CSV file" });
    }

    const updates = [];

    const stream = Readable.from(file.buffer.toString("utf-8").trim());
    stream
      .pipe(csvParser())
      .on("data", (row) => {
        const state = row["State"]?.trim();
        const businessId = row["Business ID"]?.trim();
        const inclusions = row["Inclusions"]?.trim();

        // Only collect Chiang Mai rows with valid Business ID and inclusions
        if (state === "Chiang Mai" && businessId && inclusions) {
          updates.push({
            updateOne: {
              filter: { businessId },
              update: { $set: { inclusions } },
            },
          });
        }
      })
      .on("end", async () => {
        try {
          if (updates.length === 0) {
            return res.status(400).json({
              message:
                "No valid Chiang Mai rows with Business ID and Inclusions found in CSV",
            });
          }

          // Perform bulkWrite operation
          const result = await Company.bulkWrite(updates);

          res.status(200).json({
            message: "Bulk inclusions update for Chiang Mai completed",
            totalProcessed: updates.length,
            matchedCount: result.matchedCount,
            modifiedCount: result.modifiedCount,
          });
        } catch (updateError) {
          console.error(updateError);
          res.status(500).json({
            message: "Error during bulk inclusions update",
            error: updateError.message,
          });
        }
      });
  } catch (error) {
    console.error(error);
    next(error);
  }
};

// Recurring data-team refresh (master panel → Data Upload → Listings Data
// Update). Updates ratings / totalReviews per listing and pulls a listing
// off the public site (isPublic:false) when the sheet marks it IN-ACTIVE.
// Never flips a listing public and never touches isActive — publishing
// stays a manual action.
export const bulkUpdateCompanyStats = async (req, res, next) => {
  try {
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];

    const ops = [];
    const businessIds = [];
    let markedPrivate = 0;

    for (const u of updates) {
      const businessId = String(u?.businessId || "").trim();
      if (!businessId) continue;

      const set = {};
      if (Number.isFinite(u.ratings) && u.ratings >= 0 && u.ratings <= 5) {
        set.ratings = u.ratings;
      }
      if (Number.isFinite(u.totalReviews) && u.totalReviews >= 0) {
        set.totalReviews = u.totalReviews;
      }
      if (u.makePrivate === true) {
        set.isPublic = false;
        markedPrivate += 1;
      }

      if (!Object.keys(set).length) continue;
      businessIds.push(businessId);
      ops.push({
        updateOne: { filter: { businessId }, update: { $set: set } },
      });
    }

    if (!ops.length) {
      return res.status(400).json({ message: "No usable updates provided" });
    }

    const result = await Company.bulkWrite(ops, { ordered: false });
    const foundIds = new Set(
      await Company.distinct("businessId", { businessId: { $in: businessIds } })
    );
    const unmatched = businessIds.filter((id) => !foundIds.has(id));

    return res.status(200).json({
      message: "Listings stats update completed",
      received: updates.length,
      processed: ops.length,
      matched: result.matchedCount,
      modified: result.modifiedCount,
      markedPrivate,
      unmatchedCount: unmatched.length,
      unmatchedBusinessIds: unmatched,
    });
  } catch (error) {
    console.error(error);
    next(error);
  }
};

export const createCompany = async (req, res, next) => {
  try {
    const {
      companyName,
      companyTitle,
      logo,
      companyId,
      registeredEntityName,
      website,
      address,
      city,
      state,
      country,
      continent,
      about,
      totalSeats,
      latitude,
      longitude,
      googleMap,
      ratings,
      totalReviews,
      inclusions,
      services,
      units,
      companyType,
      poc, // single POC object
      reviews, // array of reviews
      images,
      cost,
      description,
    } = req.body;

    const generateBuisnessId = () => {
      const base = "WoNo_world";
      const id = `${base} ${companyType} ${city} ${Date.now()}`;
      const finalId = id.replace(/\s+/g, "_");

      return finalId.trim();
    };

    if (!companyName) {
      return res.status(400).json({ message: "Company Name are required" });
    }

    // Hosts can list multiple locations under the same product type (e.g.
    // several Coworking listings), gated by plan quota upstream in
    // HostPanel/WoNoMasterPanel — so no per-companyType uniqueness here.

    // Create company
    const company = new Company({
      businessId: generateBuisnessId(),
      companyName: companyName.trim(),
      companyTitle: companyTitle.trim(),
      companyId,
      logo: normalizeLogo(logo),
      registeredEntityName: registeredEntityName?.trim(),
      website: website?.trim() || null,
      address: address?.trim(),
      city: city?.trim(),
      state: state?.trim(),
      country: country?.trim(),
      continent: continent?.trim(),
      about: about?.trim(),
      totalSeats: totalSeats ? parseInt(totalSeats) : null,
      latitude: latitude ? parseFloat(latitude) : null,
      longitude: longitude ? parseFloat(longitude) : null,
      googleMap: googleMap?.trim() || null,
      ratings: ratings ? parseFloat(ratings) : 0,
      totalReviews: totalReviews ? parseInt(totalReviews) : 0,
      inclusions: inclusions?.trim(),
      services: services?.trim(),
      units: units?.trim(),
      cost: cost?.trim(),
      description: description?.trim(),
      companyType: companyType?.trim()?.split(" ").join("").toLowerCase(),
      images,
    });

    // Save company first (needed for _id reference in POC/Reviews)
    const savedCompany = await company.save();

    /** ---------------- IMAGE UPLOAD LOGIC ---------------- **/

    const formatCompanyType = (type) => {
      const map = {
        hostel: "hostels",
        privatestay: "private-stay",
        meetingroom: "meetingroom",
        coworking: "coworking",
        cafe: "cafe",
        coliving: "coliving",
        workation: "workation",
      };
      const key = String(type || "").toLowerCase();
      return map[key] || "unknown";
    };

    const pathCompanyType = formatCompanyType(
      companyType || savedCompany.companyType,
    );

    const safeCompanyName =
      (companyName || "unnamed").replace(/[^\w\- ]+/g, "").trim() || "unnamed";

    const folderPath = `nomads/${pathCompanyType}/${country}/${safeCompanyName}`;

    // 1️⃣ Upload Logo if provided (req.files.logo)
    if (req.files?.logo?.[0]) {
      const logoFile = req.files.logo[0];
      const logoKey = `${folderPath}/logo/${logoFile.originalname}`;
      const data = await uploadImageWithWebpCopy(logoKey, logoFile);
      savedCompany.logo = {
        url: data.url,
        id: data.id,
      };
    }

    // 2️⃣ Upload Images if provided (req.files.images[])
    if (req.files?.images && req.files.images.length > 0) {
      if (req.files?.images && req.files.images.length > 10) {
        return res.status(400).json({
          message: "You can upload a maximum of 10 images for this company.",
        });
      }

      if (!Array.isArray(savedCompany.images)) savedCompany.images = [];
      const startIndex = savedCompany.images.length;

      const sanitizeFileName = (name) =>
        String(name || "file")
          .replace(/[/\\?%*:|"<>]/g, "_")
          .replace(/\s+/g, "_");

      const results = await Promise.allSettled(
        req.files.images.map(async (file, i) => {
          const uniqueKey = `${folderPath}/images/${sanitizeFileName(
            file.originalname,
          )}`;
          const data = await uploadImageWithWebpCopy(uniqueKey, file);
          return {
            url: data.url,
            id: data.id,
            index: startIndex + i + 1,
          };
        }),
      );

      const successes = results
        .filter((r) => r.status === "fulfilled")
        .map((r) => r.value);

      if (successes.length) {
        savedCompany.images.push(...successes);
      }
    }

    // Save company again with logo/images
    await savedCompany.save({ validateBeforeSave: false });

    /** ---------------- POC LOGIC ---------------- **/
    if (poc && Object.keys(poc).length > 0) {
      const pocDoc = new PointOfContact({
        company: savedCompany._id,
        name: poc.name?.trim(),
        image: poc.image?.trim(),
        designation: poc.designation?.trim(),
        email: poc.email?.trim()?.toLowerCase(),
        phoneNumber: poc.phoneNumber?.trim(),
        linkedInProfile: poc.linkedInProfile?.trim(),
        languages: Array.isArray(poc.languages)
          ? poc.languages.map((lang) => lang.trim())
          : poc.languages?.split(",").map((lang) => lang.trim()),
        address: poc.address?.trim(),
        availabilityTime: poc.availabilityTime?.trim(),
      });
      await pocDoc.save();
    }

    /** ---------------- REVIEWS LOGIC ---------------- **/
    let savedReviews;

    if (Array.isArray(reviews) && reviews.length > 0) {
      const reviewDocs = reviews.map((review) => ({
        company: savedCompany._id,
        companyId,
        name: review.name?.trim(),
        starCount: Math.min(
          5,
          Math.max(
            1,
            parseInt(review.starCount ?? review.rating ?? review.rate ?? 1, 10) ||
              1,
          ),
        ),
        description: review.review?.trim(),
        reviewSource: review.reviewSource?.trim(),
        reviewLink: review.reviewLink?.trim(),
      }));
      savedReviews = await Review.insertMany(reviewDocs);

      if (!savedReviews) {
        return res.status(400).json({
          message: "Failed to add reviews",
        });
      }
    }

    res.status(201).json({
      message: "Company created successfully with images",
      company: savedCompany,
    });
  } catch (error) {
    console.error(error);
    next(error);
  }
};

// export const getCompaniesData = async (req, res, next) => {
//   // console.log("🔥 getCompaniesData HIT");
//   try {
//     const companies = await Company.find({ isActive: true }).lean().exec();
//     const reviews = await Review.find().lean().exec();
//     const poc = await PointOfContact.find().lean().exec();

//     const { country, state, type, userId } = req.query;

//     // Base company dataset with reviews and active POC
//     const enrichCompanies = (base) => {
//       return base.map((company) => ({
//         ...company,
//         reviews: reviews.filter(
//           (review) => review.company.toString() === company?._id.toString()
//         ),
//         poc: poc
//           .filter((p) => p.company?._id.toString() === company?._id.toString())
//           .find((p) => p.isActive),
//       }));
//     };

//     let filteredCompanies = [];

//     // 1. Filter by all three: type + country + state
//     if (type && country && state) {
//       filteredCompanies = companies.filter(
//         (company) =>
//           company.companyType === type?.toLowerCase() &&
//           company.country?.toLowerCase() === country.toLowerCase() &&
//           company.state?.toLowerCase() === state.toLowerCase()
//       );
//     }
//     // 2. Filter only by type
//     else if (type) {
//       filteredCompanies = companies.filter(
//         (company) => company.companyType === type
//       );
//     }
//     // 3. Filter only by country and state
//     else if (country && state) {
//       filteredCompanies = companies.filter(
//         (company) =>
//           company.country?.toLowerCase() === country.toLowerCase() &&
//           company.state?.toLowerCase() === state.toLowerCase()
//       );
//     }
//     // 4. No filters → all companies
//     else {
//       filteredCompanies = companies;
//     }

//     // 🟡 Add these temporary debug lines here:
//     // console.log("🔍 Filtering for country:", country, "state:", state);
//     // console.log("✅ Matched companies count:", filteredCompanies.length);
//     // console.log(
//     //   "Example match:",
//     //   filteredCompanies.length > 0 ? filteredCompanies[0].companyName : "None"
//     // );

//     let companyData = enrichCompanies(filteredCompanies);

//     if (userId) {
//       if (!mongoose.Types.ObjectId.isValid(userId)) {
//         return res.status(400).json({ message: "Invalid user id provided" });
//       }

//       const user = await NomadUser.findOne({ _id: userId });

//       companyData = companyData.map((data) => {
//         const isLiked = user.likes.some(
//           (like) => like.toString() === data._id.toString()
//         );

//         return { ...data, isLiked };
//       });
//     }

//     res.status(200).json(companyData);
//   } catch (error) {
//     console.log(error);
//     next(error);
//   }
// };

const exactIgnoreCase = (value) =>
  new RegExp(`^${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

export const getCompaniesData = async (req, res, next) => {
  try {
    const { country, state, type, userId } = req.query;

    // -----------------------------
    // 1. Fetch the matching companies
    // Filtering happens in the query: the whole collection is ~75 MB.
    // Country and state only apply together, as before.
    // -----------------------------
    const filter = { isActive: true, companyType: { $ne: "privatestay" } };
    if (type) filter.companyType.$eq = String(type).toLowerCase();
    if (country && state) {
      filter.country = exactIgnoreCase(country);
      filter.state = exactIgnoreCase(state);
    }

    const filtered = await Company.find(filter)
      .lean()
      .select(
        "_id companyName companyId companyType country state city address about website businessId registeredEntityName images logo rating ratings totalReviews inclusions latitude longitude continent isRegistered isPublic",
      )
      .exec();

    // -----------------------------
    // 3. Prepare IDs for reviews + POC
    // -----------------------------
    const ids = filtered.map((c) => c._id);

    const [reviews, pocs] = await Promise.all([
      Review.find(
        buildVisibleNomadReviewQuery({ company: { $in: ids } }),
      ).lean(),
      PointOfContact.find({
        company: { $in: ids },
        isActive: true,
      })
        .lean()
        .select("company name email phone isActive"),
    ]);

    // -----------------------------
    // 4. Map reviews + POCs efficiently
    // -----------------------------
    const reviewMap = new Map();
    reviews.forEach((review) => {
      const key = review.company.toString();
      if (!reviewMap.has(key)) reviewMap.set(key, []);
      reviewMap.get(key).push(review);
    });

    const pocMap = new Map();
    pocs.forEach((p) => {
      pocMap.set(p.company.toString(), p);
    });

    // -----------------------------
    // 5. Merge everything
    // -----------------------------
    let companyData = filtered.map((c) => ({
      ...c,
      reviews: reviewMap.get(c._id.toString()) || [],
      poc: pocMap.get(c._id.toString()) || null,
    }));

    // -----------------------------
    // 6. Like counts (one aggregate for every listing on this page)
    // -----------------------------
    const companyIds = companyData.map((c) => c._id);
    const likeCounts = await NomadUser.aggregate([
      { $unwind: "$likes" },
      { $match: { likes: { $in: companyIds } } },
      { $group: { _id: "$likes", count: { $sum: 1 } } },
    ]);
    const likeCountMap = new Map(likeCounts.map((row) => [row._id.toString(), row.count]));
    companyData = companyData.map((d) => ({
      ...d,
      likeCount: likeCountMap.get(d._id.toString()) || 0,
    }));

    // -----------------------------
    // 7. User likes (unchanged logic)
    // -----------------------------

    if (!companyData) {
      return res.status(404).json({ error: "Company not found" });
    }

    if (userId) {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ message: "Invalid user id provided" });
      }

      const user = await NomadUser.findById(userId).lean().select("likes saves");

      const likedSet = new Set((user?.likes || []).map((id) => id.toString()));
      const savedSet = new Set((user?.saves || []).map((id) => id.toString()));

      companyData = companyData.map((d) => ({
        ...d,
        isLiked: likedSet.has(d._id.toString()),
        isSaved: savedSet.has(d._id.toString()),
      }));
    }

    res.status(200).json(companyData);
  } catch (error) {
    console.error("Error in getCompaniesData:", error);
    next(error);
  }
};

export const getDestinationListingCounts = async (req, res, next) => {
  try {
    const counts = await Company.aggregate([
      {
        $match: {
          isActive: true,
          isDeleted: { $ne: true },
          companyType: { $ne: "privatestay" },
        },
      },
      {
        $group: {
          _id: {
            companyType: "$companyType",
            country: "$country",
            continent: "$continent",
            state: "$state",
            city: "$city",
            addressCountry: "$address.country",
            addressCity: "$address.city",
          },
          count: { $sum: 1 },
          publicCount: { $sum: { $cond: [{ $eq: ["$isPublic", true] }, 1, 0] } },
          firstId: { $min: "$_id" },
        },
      },
      { $sort: { firstId: 1 } },
      {
        $project: {
          _id: 0,
          companyType: "$_id.companyType",
          country: "$_id.country",
          continent: "$_id.continent",
          state: "$_id.state",
          city: "$_id.city",
          address: { country: "$_id.addressCountry", city: "$_id.addressCity" },
          count: 1,
          publicCount: 1,
        },
      },
    ]);
    return res.status(200).json({ data: counts });
  } catch (error) {
    next(error);
  }
};

// With ?country=&type= only that group is returned, plus its logos. Without
// them the full list is returned, as before.
export const getCompaniesDataMaster = async (req, res, next) => {
  try {
    const { country, type } = req.query;
    const filter = { isActive: true, companyType: { $ne: "privatestay" } };
    let fields = "_id companyName companyId companyType country state";
    if (country && type) {
      filter.country = String(country);
      filter.companyType.$eq = String(type);
      fields += " logo";
    }

    const companies = await Company.find(filter, fields)
      .lean()
      .exec();

    res.status(200).json(companies);
  } catch (err) {
    next(err);
  }
};

export const getCompaniesDataNomads = async (req, res, next) => {
  try {
    const { country, state, type, userId } = req.query;

    // Visibility rule: isPublic:true is visible to everyone, logged in or
    // not, regardless of isActive. isActive:true alone (isPublic:false) is
    // visible only to Wono staff with special access, for internal review
    // before a listing goes live — isActive by itself never matters to a
    // regular visitor.
    const canSeeNonPublic = await isSpecialAccessUser(userId);
    const match = {
      companyType: { $ne: "privatestay" },
      isDeleted: { $ne: true },
      ...(canSeeNonPublic ? { $or: [{ isActive: true }, { isPublic: true }] } : { isPublic: true }),
    };

    if (type) match.companyType = type;
    if (country) match.country = country;
    if (state) match.state = state;

    const pipeline = [
      { $match: match },

      {
        $project: {
          companyName: 1,
          companyTitle: 1,
          companyId: 1,
          businessId: 1,
          companyType: 1,
          country: 1,
          state: 1,
          city: 1,
          latitude: 1,
          longitude: 1,

          // your original rating fields
          ratings: 1,
          totalReviews: 1,
          isVerified: 1,
          verificationTier: 1,
          verificationExpiresAt: 1,

          images: { $slice: ["$images", 1] },
        },
      },

      { $limit: 200 },
    ];

    console.log("pipe", pipeline);
    let companyData = await Company.aggregate(pipeline).collation({
      locale: "en",
      strength: 2,
    });

    companyData = companyData.map((c) => ({
      ...c,
      ...computeEffectiveVerification(c),
    }));

    const nomadsCompanyIds = companyData.map((c) => c._id);
    const nomadsLikeCounts = await NomadUser.aggregate([
      { $unwind: "$likes" },
      { $match: { likes: { $in: nomadsCompanyIds } } },
      { $group: { _id: "$likes", count: { $sum: 1 } } },
    ]);
    const nomadsLikeCountMap = new Map(nomadsLikeCounts.map((row) => [row._id.toString(), row.count]));
    companyData = companyData.map((c) => ({
      ...c,
      likeCount: nomadsLikeCountMap.get(c._id.toString()) || 0,
    }));

    // Add likes
    if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      const user = await NomadUser.findById(userId).lean().select("likes saves");

      const likedSet = new Set((user?.likes || []).map((id) => id.toString()));
      const savedSet = new Set((user?.saves || []).map((id) => id.toString()));

      companyData = companyData.map((c) => ({
        ...c,
        isLiked: likedSet.has(c._id.toString()),
        isSaved: savedSet.has(c._id.toString()),
      }));
    }

    return res.status(200).json(companyData);
  } catch (error) {
    console.error("Error:", error);
    next(error);
  }
};

const getListingGoogleMetrics = async ({
  companyData,
  keyword,
  regionCenters,
}) => {
  const cacheKey = getListingGoogleMetricsCacheKey(companyData);
  const now = Date.now();
  const cached = listingGoogleMetricsCache.get(cacheKey);

  if (cached?.pendingRequest) {
    return cached.pendingRequest;
  }

  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const pendingRequest = (async () => {
    const regionKey =
      companyData.state?.toLowerCase() || companyData.city?.toLowerCase();
    const centers = regionCenters[regionKey] || [
      { lat: companyData.latitude, lng: companyData.longitude },
    ];

    let coworkingSpaces = [];
    for (const center of centers) {
      const res = await axios.get(
        "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
        {
          params: {
            location: `${center.lat},${center.lng}`,
            radius: 50000,
            keyword,
            key: process.env.GOOGLE_PLACES_API_KEY,
          },
        },
      );
      coworkingSpaces.push(...(res.data.results || []));
    }

    const detailedSpaces = await Promise.all(
      coworkingSpaces.map(async (place) => {
        try {
          const detailsRes = await axios.get(
            "https://maps.googleapis.com/maps/api/place/details/json",
            {
              params: {
                place_id: place.place_id,
                key: process.env.GOOGLE_PLACES_API_KEY,
                fields:
                  "name,rating,user_ratings_total,reviews,formatted_address,geometry",
              },
            },
          );

          const details = detailsRes.data.result || {};
          const nearbyLoc = place.geometry?.location;
          const detailsLoc = details.geometry?.location;
          const location = nearbyLoc || detailsLoc || null;

          const reviews = (details.reviews || [])
            .filter((r) => r.rating === 5)
            .slice(0, 5);

          return {
            place_id: place.place_id,
            name: details.name ?? place.name,
            address: details.formatted_address ?? place.vicinity ?? "",
            rating: details.rating ?? place.rating ?? null,
            user_ratings_total:
              details.user_ratings_total ?? place.user_ratings_total ?? 0,
            location,
            reviews,
          };
        } catch (err) {
          return {
            place_id: place.place_id,
            name: place.name,
            address: place.vicinity ?? "",
            rating: place.rating ?? null,
            user_ratings_total: place.user_ratings_total ?? 0,
            location: place.geometry?.location ?? null,
            reviews: [],
          };
        }
      }),
    );

    let closestGoogle = null;

    const toTruncate = (num, decimals) => {
      const factor = Math.pow(10, decimals);
      return Math.trunc(num * factor) / factor;
    };

    closestGoogle = detailedSpaces.find(
      (place) =>
        place.location &&
        place.location.lat === companyData.latitude &&
        place.location.lng === companyData.longitude,
    );

    if (!closestGoogle) {
      for (let decimals = 5; decimals >= 3; decimals--) {
        const match = detailedSpaces.find((place) => {
          if (!place.location) return false;

          const googleLat = toTruncate(place.location.lat, decimals);
          const googleLng = toTruncate(place.location.lng, decimals);
          const companyLat = toTruncate(companyData.latitude, decimals);
          const companyLng = toTruncate(companyData.longitude, decimals);

          return googleLat === companyLat && googleLng === companyLng;
        });

        if (match) {
          closestGoogle = match;
          break;
        }
      }
    }

    return closestGoogle;
  })();

  listingGoogleMetricsCache.set(cacheKey, {
    data: cached?.data || null,
    expiresAt: cached?.expiresAt || 0,
    pendingRequest,
  });

  try {
    const data = await pendingRequest;
    listingGoogleMetricsCache.set(cacheKey, {
      data,
      expiresAt: Date.now() + LISTING_GOOGLE_METRICS_CACHE_TTL_MS,
      pendingRequest: null,
    });
    return data;
  } catch (error) {
    listingGoogleMetricsCache.delete(cacheKey);
    throw error;
  }
};

export const getCompanyData = async (req, res, next) => {
  // Array of llats & long for centres ot cover all regions
  // Add at the top of getCompanyData
  const regionCenters = {
    goa: [
      { lat: 15.4909, lng: 73.8278 }, // Panaji (North-Central)
      { lat: 15.2993, lng: 74.124 }, // Ponda (East-Central)
      { lat: 15.184, lng: 73.969 }, // Margao (South-Central)
      { lat: 15.402, lng: 73.785 }, // Mapusa (Northwest)
      { lat: 15.517, lng: 73.9116 }, // Old Goa
      { lat: 15.272, lng: 73.958 }, // Vasco da Gama (Southwest)
      { lat: 15.01, lng: 74.02 }, // Canacona (South Goa)
      { lat: 15.6, lng: 73.75 }, // Pernem (Far North Goa)
      { lat: 15.35, lng: 73.9 }, // Bambolim
      { lat: 15.45, lng: 74.02 }, // Valpoi (Northeast Goa)
    ],
    bali: [
      { lat: -8.4095, lng: 115.1889 }, // Denpasar (South)
      { lat: -8.3405, lng: 115.092 }, // Ubud (Center)
      { lat: -8.139, lng: 115.089 }, // Amed (East)
      { lat: -8.72, lng: 115.175 }, // Uluwatu (Southwest tip)
      { lat: -8.36, lng: 114.62 }, // Gilimanuk (West end)
      { lat: -8.22, lng: 114.97 }, // Negara (West Bali)
      { lat: -8.54, lng: 115.51 }, // Candidasa (Southeast)
      { lat: -8.67, lng: 115.21 }, // Nusa Dua (Far South)
      { lat: -8.3, lng: 115.6 }, // Tulamben (Northeast coast)
      { lat: -8.45, lng: 115.25 }, // Gianyar (East-Central)
    ],
    bangkok: [
      { lat: 13.7563, lng: 100.5018 }, // Bangkok center
      { lat: 13.69, lng: 100.75 }, // Lat Krabang (East Bangkok)
      { lat: 13.81, lng: 100.55 }, // Chatuchak (North Bangkok)
      { lat: 13.72, lng: 100.53 }, // Silom/Sathorn
      { lat: 13.77, lng: 100.41 }, // Thonburi (West bank)
      { lat: 13.65, lng: 100.5 }, // Bang Na (Southeast)
      { lat: 13.85, lng: 100.6 }, // Don Mueang (North Airport area)
      { lat: 13.73, lng: 100.78 }, // Min Buri (Far East)
      { lat: 13.82, lng: 100.48 }, // Nonthaburi (Northwest metro)
      { lat: 13.55, lng: 100.6 }, // Samut Prakan (Far South)
    ],
    hochiminh: [
      { lat: 10.7769, lng: 106.7009 }, // District 1 (Center)
      { lat: 10.8231, lng: 106.6297 }, // Binh Thanh
      { lat: 10.85, lng: 106.77 }, // Thu Duc (Northeast)
      { lat: 10.8, lng: 106.64 }, // Go Vap (Northwest)
      { lat: 10.75, lng: 106.65 }, // District 5 (Cholon)
      { lat: 10.74, lng: 106.71 }, // District 7 (Phu My Hung, South)
      { lat: 10.72, lng: 106.62 }, // District 8 (Southwest)
      { lat: 10.77, lng: 106.58 }, // District 6 (West)
      { lat: 10.88, lng: 106.6 }, // Cu Chi (Far Northwest)
      { lat: 10.61, lng: 106.74 }, // Nha Be (Far South)
    ],
    cebu: [
      { lat: 10.3157, lng: 123.8854 }, // Cebu City center
      { lat: 10.7, lng: 123.8854 }, // North of Cebu — near Danao area
      { lat: 9.95, lng: 123.8854 }, // South direction — Talisay / Carcar side
      { lat: 10.3157, lng: 124.3 }, // East — over toward Camotes Sea / islands
      { lat: 10.3157, lng: 123.4 }, // West — inland mountains / western Cebu
      { lat: 10.8, lng: 124.3 }, // Northeast corner
      { lat: 10.8, lng: 123.4 }, // Northwest corner
      { lat: 9.95, lng: 124.3 }, // Southeast corner
      { lat: 9.95, lng: 123.4 }, // Southwest corner
      { lat: 10.5, lng: 123.8854 }, // mid-north-central
    ],
  };

  try {
    const { companyId, companyType, userId, companyName, businessId } = req.query;

    let companyQuery = {};

    // A companyId can now have several listings of the same companyType
    // (multiple locations) — businessId is the only field unique to a single
    // listing, so it takes priority whenever the caller has it.
    if (businessId) {
      companyQuery.businessId = businessId;
    } else if (companyId) {
      companyQuery.companyId = companyId;
    }
    const normalizedCompanyName =
      typeof companyName === "string" ? companyName.trim() : "";
    if (!businessId && !companyId && normalizedCompanyName) {
      const escapedCompanyName = normalizedCompanyName.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&",
      );
      companyQuery.companyName = {
        $regex: new RegExp(`^${escapedCompanyName}$`, "i"),
      };
    }
    if (!businessId && companyType) {
      companyQuery.companyType = companyType;
    }

    if (Object.keys(companyQuery).length === 0) {
      return res.status(400).json({ error: "Company identifier is required" });
    }

    // Public listing detail page. isPublic:true is visible to anyone,
    // regardless of isActive. isActive:true alone (isPublic:false) is only
    // visible to Wono staff with special access, for internal review before
    // a listing goes live. Added after the identifier check above so "no
    // identifier" still 400s.
    companyQuery.isDeleted = { $ne: true };
    if (await isSpecialAccessUser(userId)) {
      companyQuery.$or = [{ isActive: true }, { isPublic: true }];
    } else {
      companyQuery.isPublic = true;
    }

    // if (mongoose.Types.ObjectId.isValid(companyId)) {
    //   // Search by ObjectId
    //   companyQuery = Company.findById(companyId).lean().exec();
    // } else {
    //   // Search by companyName (case-insensitive regex)
    //   companyQuery = Company.findOne({
    //     companyName: { $regex: new RegExp(`^${companyId}$`, "i") },
    //   })
    //     .lean()
    //     .exec();
    // }

    // const companyData = await companyQuery;

    const company = await Company.findOne(companyQuery).lean().exec();

    if (!company) {
      return res.status(404).json({ error: "Company not found" });
    }

    let companyData = { ...company, ...computeEffectiveVerification(company) };
    companyData.likeCount = await NomadUser.countDocuments({ likes: company._id });
    companyData.saveCount = await NomadUser.countDocuments({ saves: company._id });

    if (userId) {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ message: "Invalid user id provided" });
      }

      const user = await NomadUser.findOne({ _id: userId });

      const isLiked = user.likes.some(
        (like) => like.toString() === companyData._id.toString(),
      );
      const isSaved = user.saves.some(
        (saved) => saved.toString() === companyData._id.toString(),
      );

      companyData = { ...companyData, isLiked, isSaved };
    }

    // Use the actual ObjectId of the found company
    const companyObjectId = companyData._id;

    // Keywords
    const keywordMap = {
      coworking: "coworking space",
      hostel: "hostel",
      privatestay: "private accommodation",
      meetingroom: "meeting room",
      cafe: "cafe",
      coliving: "coliving space",
      workation: "resort OR workation",
    };

    const keyword =
      keywordMap[companyData.companyType?.toLowerCase()] || "coworking space";

    const closestGoogle = await getListingGoogleMetrics({
      companyData,
      keyword,
      regionCenters,
    });

    /*
    let coworkingSpaces = [];
    for (const center of centers) {
      const res = await axios.get(
        "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
        {
          params: {
            location: `${center.lat},${center.lng}`,
            radius: 50000, // ✅ max allowed by Google
            keyword,
            key: process.env.GOOGLE_PLACES_API_KEY,
          },
        },
      );
      coworkingSpaces.push(...(res.data.results || []));
    }

    // ###

    // Step 2: For each space, fetch reviews from Place Details API
    const detailedSpaces = await Promise.all(
      coworkingSpaces.map(async (place) => {
        try {
          const detailsRes = await axios.get(
            "https://maps.googleapis.com/maps/api/place/details/json",
            {
              params: {
                place_id: place.place_id,
                key: process.env.GOOGLE_PLACES_API_KEY,
                // ✅ include geometry so details.geometry is available if needed
                fields:
                  "name,rating,user_ratings_total,reviews,formatted_address,geometry",
              },
            },
          );

          const details = detailsRes.data.result || {};

          // Use lat/lng from Nearby first; fall back to Details if missing
          const nearbyLoc = place.geometry?.location;
          const detailsLoc = details.geometry?.location;
          const location = nearbyLoc || detailsLoc || null;

          // Top 5 five-star reviews (from the 0–5 reviews Google returns)
          const reviews = (details.reviews || [])
            .filter((r) => r.rating === 5)
            .slice(0, 5);

          return {
            place_id: place.place_id,
            name: details.name ?? place.name,
            address: details.formatted_address ?? place.vicinity ?? "",
            rating: details.rating ?? place.rating ?? null,
            user_ratings_total:
              details.user_ratings_total ?? place.user_ratings_total ?? 0,
            location, // { lat, lng } or null
            reviews,
          };
        } catch (err) {
          // On details failure, still return basic info + location from Nearby
          return {
            place_id: place.place_id,
            name: place.name,
            address: place.vicinity ?? "",
            rating: place.rating ?? null,
            user_ratings_total: place.user_ratings_total ?? 0,
            location: place.geometry?.location ?? null,
            reviews: [],
          };
        }
      }),
    );

    // Try to match Google place by decreasing decimal precision
    let closestGoogle = null;

    const toTruncate = (num, decimals) => {
      const factor = Math.pow(10, decimals);
      return Math.trunc(num * factor) / factor;
    };

    // First attempt: exact match (no truncation)
    closestGoogle = detailedSpaces.find(
      (place) =>
        place.location &&
        place.location.lat === companyData.latitude &&
        place.location.lng === companyData.longitude,
    );

    if (!closestGoogle) {
      // Try 5 → 4 → 3 decimals
      for (let decimals = 5; decimals >= 3; decimals--) {
        const match = detailedSpaces.find((place) => {
          if (!place.location) return false;

          const googleLat = toTruncate(place.location.lat, decimals);
          const googleLng = toTruncate(place.location.lng, decimals);
          const companyLat = toTruncate(companyData.latitude, decimals);
          const companyLng = toTruncate(companyData.longitude, decimals);

          return googleLat === companyLat && googleLng === companyLng;
        });

        if (match) {
          closestGoogle = match;
          break; // stop once we find a match
        }
      }
    }

    */

    // Fetch DB reviews & POC
    const [reviews, poc] = await Promise.all([
      Review.find(
        buildVisibleNomadReviewQuery({ companyId: companyData.companyId }),
      )
        .lean()
        .exec(),
      PointOfContact.findOne({ company: companyObjectId, isActive: true })
        .lean()
        .exec(),
    ]);

    const updatedCompanyData = {
      ...companyData,
      ratings: closestGoogle?.rating || companyData.ratings,
      totalReviews:
        closestGoogle?.user_ratings_total || companyData.totalReviews,
    };

    return res.status(200).json({
      ...updatedCompanyData,
      // Reviews shown on Nomads must be controlled by approval/isEnabled in
      // our database. Live Google reviews bypass those moderation controls.
      reviews: [
        ...reviews,
        // Keep the Google review integration available for later use. It is
        // disabled for now because live Google reviews do not have a database
        // isEnabled value and therefore cannot follow HostPanel visibility.
        // ...(closestGoogle?.reviews || []).map((r) => ({
        //   company: companyObjectId,
        //   name: r.author_name,
        //   starCount: r.rating,
        //   description: r.text,
        //   reviewLink: r.author_url,
        //   avatar: r.profile_photo_url,
        // })),
      ],
      poc,
    });
  } catch (error) {
    console.error("getCompanyData error:", error);
    next(error);
  }
};

export const getCompany = async (req, res, next) => {
  try {
    const { companyName } = req.params;
    const company = await Company.findOne({ companyName });

    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }

    return res.status(200).json(company);
  } catch (error) {
    next(error);
  }
};

export const getCompanyOgData = async (req, res, next) => {
  try {
    const { companyName, companyType } = req.query;

    const normalizedCompanyName =
      typeof companyName === "string" ? companyName.trim() : "";

    if (!normalizedCompanyName) {
      return res.status(400).json({ error: "companyName is required" });
    }

    const escapedCompanyName = normalizedCompanyName.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

    // Social preview metadata for a public share link — must not reveal a
    // listing that was never made public.
    const companyQuery = {
      companyName: { $regex: new RegExp(`^${escapedCompanyName}$`, "i") },
      isPublic: true,
    };
    if (companyType) {
      companyQuery.companyType = companyType;
    }

    const company = await Company.findOne(companyQuery)
      .select("companyTitle companyName about logo images companyType city")
      .lean()
      .exec();

    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }

    return res.status(200).json({
      companyTitle: company.companyTitle || company.companyName,
      about: company.about || "",
      image:
        (Array.isArray(company.images) && company.images[0]?.url) ||
        company.logo?.url ||
        "",
      city: company.city || "",
    });
  } catch (error) {
    next(error);
  }
};

export const getProductSeoData = (req, res) => {
  const { companyName, companyType } = req.query;

  if (!companyName) {
    return res.status(400).json({ error: "companyName is required" });
  }

  const entry = getProductSeoEntry(companyName, companyType);

  if (!entry) {
    return res.status(404).json({ message: "SEO data not found" });
  }

  return res.status(200).json({
    title: entry.title,
    description: entry.description,
    keywords: entry.keywords,
    link: entry.link,
  });
};

export const getCompanySharePage = async (req, res, next) => {
  try {
    const { companyName, companyType } = req.query;
    const normalizedCompanyName =
      typeof companyName === "string" ? companyName.trim() : "";

    if (!normalizedCompanyName) {
      return res.status(400).type("text").send("companyName is required");
    }

    const escapedCompanyName = normalizedCompanyName.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );
    // Public share page HTML — must not reveal a listing that was never
    // made public.
    const companyQuery = {
      companyName: { $regex: new RegExp(`^${escapedCompanyName}$`, "i") },
      isPublic: true,
    };
    if (companyType) {
      companyQuery.companyType = companyType;
    }

    const company = await Company.findOne(companyQuery)
      .select(
        "companyTitle companyName about logo images companyType city country",
      )
      .lean()
      .exec();

    if (!company) {
      return res.status(404).type("text").send("Listing not found");
    }

    const shareData = buildListingShareData(company);
    const html = renderListingSharePage(shareData);

    return res
      .status(200)
      .set({
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=300, s-maxage=3600",
      })
      .send(html);
  } catch (error) {
    next(error);
  }
};

export const getListings = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const { companyType } = req.query;
    let query = { companyId: companyId };

    console.log("get listings");
    if (companyType) {
      query = { ...query, companyType };
    }

    const listings = await Company.find(query).lean().exec();
    const reviews = await Review.find(
      buildVisibleNomadReviewQuery({ companyId }),
    )
      .populate({ path: "company", select: "companyType" })
      .lean()
      .exec();

    if (!listings || !listings.length) {
      return res.status(404).json({ error: "Company not found" });
    }

    const data = listings.map((list) => {
      const listReviews = reviews.filter(
        (r) => String(r?.company?._id) === String(list?._id),
      );

      return {
        ...list,
        ...computeEffectiveVerification(list),
        reviews: listReviews,
      };
    });

    return res.status(200).json(data);
  } catch (error) {
    console.log("error", error);
    next(error);
  }
};

export const getUniqueDataLocations = async (req, res, next) => {
  try {
    res.set({
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      "Vercel-CDN-Cache-Control":
        "public, s-maxage=600, stale-while-revalidate=86400",
    });

    const now = Date.now();
    if (companyLocationsCache.data && companyLocationsCache.expiresAt > now) {
      return res.status(200).json(companyLocationsCache.data);
    }

    if (!companyLocationsCache.pendingRequest) {
      companyLocationsCache.pendingRequest = loadCompanyLocations()
        .then((locations) => {
          companyLocationsCache.data = locations;
          companyLocationsCache.expiresAt =
            Date.now() + COMPANY_LOCATIONS_CACHE_TTL_MS;
          return locations;
        })
        .finally(() => {
          companyLocationsCache.pendingRequest = null;
        });
    }

    const finalizedLocations = await companyLocationsCache.pendingRequest;
    return res.status(200).json(finalizedLocations);
  } catch (error) {
    next(error);
  }
};

export const getCompanyCountries = async (req, res, next) => {
  try {
    const countries = await Company.aggregate([
      {
        $project: {
          country: { $trim: { input: { $ifNull: ["$country", ""] } } },
        },
      },
      { $match: { country: { $ne: "" } } },
      {
        $group: {
          _id: { $toLower: "$country" },
          country: { $first: "$country" },
        },
      },
      { $sort: { country: 1 } },
      { $project: { _id: 0, country: 1 } },
    ]).collation({ locale: "en", strength: 2 });

    return res.status(200).json({
      message: "Company countries fetched successfully",
      data: countries.map((item) => item.country),
    });
  } catch (error) {
    next(error);
  }
};

// Fixed, non-additive amenities list shown for `inclusions`, keyed by
// companyType — HostPanel/WoNoMasterPanel fetch this once and filter
// client-side as the host picks a company type. Kept in sync manually with
// frontend/src/components/AmenitiesList.jsx (the public site's own copy).
export const getAmenitiesMap = async (req, res, next) => {
  try {
    return res.status(200).json(fixedAmenitiesMap);
  } catch (error) {
    next(error);
  }
};

// Distinct values already used for an additive field (services/units) across
// every listing, so a value one host types becomes a pickable option for the
// next host. Stored as comma-joined strings on the Company doc, so we split
// in memory rather than relying on a Mongo-side distinct().
export const getListingFieldOptions = async (req, res, next) => {
  try {
    const field = String(req.query.field || "").trim();
    if (!ADDITIVE_FIELD_OPTIONS.has(field)) {
      return res.status(400).json({
        message: `Unsupported field. Use one of: ${[...ADDITIVE_FIELD_OPTIONS].join(", ")}`,
      });
    }

    const docs = await Company.find({ [field]: { $exists: true, $ne: "" } })
      .select(field)
      .lean()
      .exec();

    const seen = new Map(); // lowercased token -> first-seen casing
    for (const doc of docs) {
      const raw = doc[field];
      if (typeof raw !== "string") continue;
      for (const token of raw.split(",")) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) seen.set(key, trimmed);
      }
    }

    const options = Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
    return res.status(200).json(options);
  } catch (error) {
    next(error);
  }
};

export const addCompanyImage = async (req, res, next) => {
  try {
    const file = req.file;
    const { type = "", companyId, businessId, companyType = "" } = req.body;

    if (!file) {
      return res.status(400).json({ message: "No file provided" });
    }

    const normalizedType = String(type).toLowerCase();
    if (!["logo", "image", "images"].includes(normalizedType)) {
      return res
        .status(400)
        .json({ message: "Invalid type. Use 'logo' or 'image'." });
    }

    // 1️⃣ Find company
    let company;
    if (companyId) {
      company = await Company.findById(companyId).exec();
    } else if (businessId) {
      company = await Company.findOne({ businessId }).exec();
    } else {
      return res
        .status(400)
        .json({ message: "Provide companyId or businessId" });
    }

    if (!company) {
      return res.status(404).json({ message: "No such company found" });
    }

    if (
      companyType &&
      company.companyType?.toLowerCase() !== companyType.toLowerCase()
    ) {
      return res
        .status(400)
        .json({ message: "companyType does not match the stored company" });
    }

    // 2️⃣ Format folder paths
    const formatCompanyType = (type) => {
      const map = {
        hostel: "hostels",
        privatestay: "private-stay",
        meetingroom: "meetingroom",
        coworking: "coworking",
        cafe: "cafe",
        coliving: "coliving",
        workation: "workation",
      };
      const key = String(type || "").toLowerCase();
      return map[key] || "unknown";
    };

    const folderType = normalizedType === "logo" ? "logo" : "images";
    const pathCompanyType = formatCompanyType(
      companyType || company.companyType,
    );

    const safeCompanyName =
      (company.companyName || "unnamed").replace(/[^\w\- ]+/g, "").trim() ||
      "unnamed";

    const folderPath = `nomads/${pathCompanyType}/${company.country}/${safeCompanyName}`;
    const s3Key = `${folderPath}/${folderType}/${file.originalname}`;

    // 3️⃣ Upload to S3
    let data;
    try {
      data = await uploadImageWithWebpCopy(s3Key, file);
    } catch (err) {
      console.error("❌ S3 upload failed:", err.message);
      return res.status(500).json({ message: "Failed to upload image to S3" });
    }

    // 4️⃣ Update Nomads DB
    if (folderType === "logo") {
      company.logo = {
        url: data.url,
        id: data.id,
      };
    } else {
      if (!Array.isArray(company.images)) company.images = [];
      company.images.push({
        url: data.url,
        id: data.id,
        index: company.images.length + 1,
      });
    }

    await company.save({ validateBeforeSave: false });

    // 5️⃣ If logo, sync to Master Panel
    if (folderType === "logo") {
      try {
        const payload = {
          companyId: company.companyId,
          logo: {
            url: data.url,
            id: data.id,
          },
        };

        console.log("📤 Syncing logo to Master Panel:", payload);

        const response = await axios.patch(
          `${WONOMASTER_BE}/hosts/upload-logo`,
          payload,
          { headers: { "Content-Type": "application/json" } },
        );

        console.log(
          "✅ Master Panel sync success:",
          response.status,
          response.data.message,
        );
      } catch (masterErr) {
        console.warn(
          "Master Panel logo sync failed; keeping Nomads logo upload:",
          masterErr.response?.data || masterErr.message,
        );
      }
    }

    // ✅ Success Response
    return res.status(200).json({
      message: `Successfully uploaded ${pathCompanyType} company ${folderType}`,
      data: {
        companyId: company._id,
        businessId: company.businessId,
        type: folderType,
        url: data.url,
        id: data.id,
      },
    });
  } catch (error) {
    console.error("❌ addCompanyImage error:", error);
    next(error);
  }
};

export const addCompanyImagesBulk = async (req, res, next) => {
  try {
    const files = req.files;
    const { companyId, businessId, companyType = "" } = req.body;

    console.log("BULK UPLOAD IMAGES HIT");

    if (!files || !files.length) {
      return res.status(400).json({ message: "No files provided" });
    }

    let company;
    if (companyId) {
      company = await Company.findById(companyId).exec();
    } else if (businessId) {
      company = await Company.findOne({ businessId }).exec();
    } else {
      return res
        .status(400)
        .json({ message: "Provide companyId or businessId" });
    }

    if (!company) {
      return res.status(404).json({ message: "No such company found" });
    }

    if (
      companyType &&
      company.companyType?.toLowerCase() !== String(companyType).toLowerCase()
    ) {
      return res
        .status(400)
        .json({ message: "companyType does not match the stored company" });
    }

    if (company.images.length) {
      return res.status(404).json({
        message:
          "Images already exist.Please update them via the reupload tab.",
      });
    }

    const formatCompanyType = (type) => {
      const map = {
        hostel: "hostels",
        privatestay: "private-stay",
        meetingroom: "meetingroom",
        coworking: "coworking",
        cafe: "cafe",
        coliving: "coliving",
        workation: "workation",
      };
      const key = String(type || "").toLowerCase();
      return map[key] || "unknown";
    };

    const pathCompanyType = formatCompanyType(
      companyType || company.companyType,
    );

    const safeCompanyName =
      (company.companyName || "unnamed").replace(/[^\w\- ]+/g, "").trim() ||
      "unnamed";

    const folderPath = `nomads/${pathCompanyType}/${company.country}/${safeCompanyName}`;
    const folderType = "images";

    if (!Array.isArray(company.images)) company.images = [];
    const startIndex = company.images.length;

    const sanitizeFileName = (name) =>
      String(name || "file")
        .replace(/[/\\?%*:|"<>]/g, "_")
        .replace(/\s+/g, "_");

    const results = await Promise.allSettled(
      files.map(async (file, i) => {
        const uniqueKey = `${folderPath}/${folderType}/${sanitizeFileName(
          file.originalname,
        )}`;
        const data = await uploadImageWithWebpCopy(uniqueKey, file);
        return {
          url: data.url,
          id: data.id,
          index: startIndex + i + 1,
          originalName: file.originalname,
          key: uniqueKey,
        };
      }),
    );

    // Split successes and failures
    const successes = [];
    const failures = [];

    for (const r of results) {
      if (r.status === "fulfilled") successes.push(r.value);
      else failures.push({ reason: r.reason?.message || "Unknown error" });
    }

    // Append successful uploads to the company doc
    if (successes.length) {
      company.images.push(
        ...successes.map((s) => ({ url: s.url, index: s.index })),
      );
      // Skip validators to avoid tripping on unrelated fields
      await company.save({ validateBeforeSave: false });
    }

    return res.status(failures.length ? 207 : 200).json({
      message:
        failures.length && successes.length
          ? `Uploaded ${successes.length} images; ${failures.length} failed`
          : failures.length
            ? "All uploads failed"
            : `Successfully uploaded ${successes.length} images`,
      data: {
        companyId: company._id,
        businessId: company.businessId,
        type: folderType,
        uploaded: successes,
        failed: failures,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const editCompanyImagesBulk = async (req, res, next) => {
  try {
    const files = req.files;
    const { companyId, businessId, companyType = "" } = req.body;

    if (!companyId || !businessId || !companyType) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    if (!files || !files.length) {
      return res.status(400).json({ message: "No files provided" });
    }

    let company = await Company.findOne({ businessId }).exec();

    if (!company) {
      return res.status(404).json({ message: "No such company found" });
    }

    if (
      companyType &&
      company.companyType?.toLowerCase() !== String(companyType).toLowerCase()
    ) {
      return res
        .status(400)
        .json({ message: "companyType does not match the stored company" });
    }

    // --- STEP 1: Delete old images from S3 ---
    if (Array.isArray(company.images) && company.images.length > 0) {
      const deleteResults = await Promise.allSettled(
        company.images.map(async (img) => {
          if (img.url) {
            try {
              await deleteFileFromS3ByUrl(img.url);
              return { success: true, url: img.url };
            } catch (err) {
              return { success: false, url: img.url, reason: err.message };
            }
          }
        }),
      );

      const failedDeletes = deleteResults.filter(
        (r) => r.status === "rejected",
      );
      if (failedDeletes.length > 0) {
        console.warn("Some old images failed to delete:", failedDeletes);
      }
    }

    // Clear the old images array in DB
    company.images = [];

    // --- STEP 2: Upload new images to S3 ---
    const formatCompanyType = (type) => {
      const map = {
        hostel: "hostels",
        privatestay: "private-stay",
        meetingroom: "meetingroom",
        coworking: "coworking",
        cafe: "cafe",
        coliving: "coliving",
        workation: "workation",
      };
      const key = String(type || "").toLowerCase();
      return map[key] || "unknown";
    };

    const pathCompanyType = formatCompanyType(
      companyType || company.companyType,
    );
    const safeCompanyName =
      (company.companyName || "unnamed").replace(/[^\w\- ]+/g, "").trim() ||
      "unnamed";
    const folderPath = `nomads/${pathCompanyType}/${company.country}/${safeCompanyName}`;
    const folderType = "images";

    const sanitizeFileName = (name) =>
      String(name || "file")
        .replace(/[/\\?%*:|"<>]/g, "_")
        .replace(/\s+/g, "_");

    const uploadResults = await Promise.allSettled(
      files.map(async (file, i) => {
        const uniqueKey = `${folderPath}/${folderType}/${sanitizeFileName(
          file.originalname,
        )}`;
        const data = await uploadImageWithWebpCopy(uniqueKey, file);
        return {
          url: data.url,
          id: data.id,
          index: i + 1,
          originalName: file.originalname,
          key: uniqueKey,
        };
      }),
    );

    const successes = [];
    const failures = [];

    for (const r of uploadResults) {
      if (r.status === "fulfilled") successes.push(r.value);
      else failures.push({ reason: r.reason?.message || "Unknown error" });
    }

    // --- STEP 3: Save new image list to DB ---
    if (successes.length) {
      company.images = successes.map((s) => ({
        url: s.url,
        id: s.id,
        index: s.index,
      }));
      await company.save({ validateBeforeSave: false });
    }

    // --- STEP 4: Return response ---
    return res.status(failures.length ? 207 : 200).json({
      message:
        failures.length && successes.length
          ? `Replaced ${successes.length} images; ${failures.length} failed`
          : failures.length
            ? "All uploads failed"
            : `Successfully replaced all images`,
      data: {
        companyId: company._id,
        businessId: company.businessId,
        type: folderType,
        uploaded: successes,
        failed: failures,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const editCompany = async (req, res, next) => {
  try {
    const {
      businessId,
      address,
      city,
      state,
      country,
      continent,
      about,
      website,
      totalSeats,
      latitude,
      longitude,
      googleMap,
      ratings,
      totalReviews,
      inclusions,
      services,
      units,
      cost,
      companyType,
      companyTitle,
      companyName,
      logo,
      reviews,
      existingImages = [],
      images = [], // This comes from the remote API with all images (existing + new)
    } = req.body;

    const company = await Company.findOne({ businessId });
    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }

    // Only overwrite the stored logo when a new one was actually sent —
    // per-listing logo is optional and falls back to whatever the company
    // already had (its profile logo, synced in from HostPanel/Master Panel).
    company.logo = normalizeLogo(logo) || normalizeLogo(company.logo);

    const newCompanyType = companyType
      ?.trim()
      ?.split(" ")
      .join("")
      .toLowerCase();
    const isCompanyTypeChanged = newCompanyType !== company.companyType;

    // Store old images for potential deletion
    const oldImages = [...company.images];

    // Update scalar fields
    company.address = address?.trim() || company.address;
    company.city = city?.trim() || company.city;
    company.state = state?.trim() || company.state;
    company.country = country?.trim() || company.country;
    company.continent = continent?.trim() || company.continent;
    company.companyName = companyName?.trim() || company.companyName;
    company.companyTitle = companyTitle?.trim() || company.companyTitle;
    company.about = about?.trim() || company.about;
    company.website = website?.trim() || company.website;
    company.totalSeats = totalSeats ? parseInt(totalSeats) : company.totalSeats;
    company.latitude = latitude ? parseFloat(latitude) : company.latitude;
    company.longitude = longitude ? parseFloat(longitude) : company.longitude;
    company.googleMap =
      typeof googleMap !== "undefined" ? googleMap.trim() : company.googleMap;
    company.ratings = ratings ? parseFloat(ratings) : company.ratings;
    company.totalReviews = totalReviews
      ? parseInt(totalReviews)
      : company.totalReviews;
    company.inclusions = inclusions?.trim() || company.inclusions;
    company.services = services?.trim() || company.services;
    company.units = units?.trim() || company.units;
    company.companyType = newCompanyType || company.companyType;

    // ---------- IMAGE HANDLING ----------
    let imagesToDelete = [];

    // Use 'images' from remote API (which has existing + new images)
    // or fallback to 'existingImages' if not provided
    // const updatedImages = images.length > 0 ? images : existingImages;

    let updatedImages;

    if (Array.isArray(images) && images.length > 0) {
      updatedImages = images;
    } else if (Array.isArray(existingImages) && existingImages.length > 0) {
      updatedImages = existingImages;
    } else {
      updatedImages = company.images; // fallback to existing DB images
    }

    if (updatedImages.length > 10) {
      console.log("updatedImages images", updatedImages.length);
      return res.status(400).json({
        message: `A maximum of 10 images is allowed. You sent ${updatedImages.length}.`,
      });
    }

    if (isCompanyTypeChanged) {
      console.log(
        "🔄 Company type changed - will delete all old images after save",
      );
      // When company type changes, delete ALL old images
      imagesToDelete = oldImages;
      company.images = updatedImages;
    } else {
      // Company type stayed the same - delete only removed images
      const updatedImageUrls = updatedImages.map((img) => img.url);
      imagesToDelete = oldImages.filter(
        (img) => !updatedImageUrls.includes(img.url),
      );

      if (imagesToDelete.length > 0) {
        console.log(
          `🗑️ Will delete ${imagesToDelete.length} removed images after save`,
        );
      }

      // Update with all images (existing + new)
      company.images = updatedImages;
      console.log(`📷 Updated company images: ${company.images.length} total`);
    }

    // Save company first
    const savedCompany = await company.save();
    console.log("✅ Company saved successfully");

    // NOW delete images from S3 after successful DB save
    if (imagesToDelete.length > 0) {
      console.log(`🗑️ Deleting ${imagesToDelete.length} images from S3...`);
      const deleteResults = await Promise.allSettled(
        imagesToDelete.map((img) => deleteFileFromS3ByUrl(img.url)),
      );

      const failed = deleteResults.filter((r) => r.status === "rejected");
      if (failed.length > 0) {
        console.warn(`⚠️ Failed to delete ${failed.length} images from S3`);
      } else {
        console.log("✅ All old images deleted from S3");
      }
    }

    /** ---------------- REVIEWS UPDATE LOGIC ---------------- **/
    // if (Array.isArray(reviews) && reviews.length > 0) {
    //   await Review.deleteMany({ company: company._id });
    //   const reviewDocs = reviews.map((review) => ({
    //     company: company._id,
    //     companyId: company.companyId,
    //     name: review.name?.trim(),
    //     starCount: parseInt(review.starCount),
    //     description: review.review?.trim(),
    //     reviewSource: review.reviewSource?.trim(),
    //     reviewLink: review.reviewLink?.trim(),
    //   }));
    //   await Review.insertMany(reviewDocs);
    // }

    if (Array.isArray(reviews)) {
      const incomingIds = reviews.map((r) => r._id).filter(Boolean);

      // Delete only removed ones
      await Review.deleteMany({
        company: company._id,
        _id: { $nin: incomingIds },
      });

      // Upsert each review
      for (const review of reviews) {
        const reviewData = {
          name: review.name?.trim(),
          starCount: Math.min(
            5,
            Math.max(
              1,
              parseInt(review.starCount ?? review.rating ?? review.rate ?? 1, 10) ||
                1,
            ),
          ),
          description: review.review?.trim() || review.description?.trim(),
          reviewSource: review.reviewSource?.trim(),
          reviewLink: review.reviewLink?.trim(),
          isEnabled: review.isEnabled,
          status: review.status,
          source: review.source,
        };

        if (review._id) {
          await Review.findByIdAndUpdate(review._id, reviewData);
        } else {
          const reviewExists = await Review.findOne({
            company: company._id,
            name: review.name?.trim(),
          });

          if (reviewExists) {
            return res.status(400).json({
              message: "You can add review to the same product only once.",
            });
          } else {
            await Review.create({
              ...reviewData,
              company: company._id,
              companyId: company.companyId,
            });
          }
        }
      }
    }

    res.status(200).json({
      message: "Company updated successfully",
      company: savedCompany,
    });
  } catch (error) {
    console.error("❌ Error in editCompany:", error);
    next(error);
  }
};

export const addTemplateLink = async (req, res, next) => {
  try {
    const { companyName, link } = req.body;

    const updatedCompany = await Company.updateMany(
      { companyName },
      { $set: { websiteTemplateLink: link } },
      { new: true },
    );

    if (!updatedCompany) {
      return res.status(404).json({ message: "No company found" });
    }

    return res
      .status(200)
      .json({ message: "Template link added successfully" });
  } catch (error) {
    next(error);
  }
};

export const getAllLeads = async (req, res, next) => {
  try {
    const leads = await Lead.find().sort({ createdAt: -1 });

    if (!leads || !leads.length) {
      return res.status(200).json({
        message: "No leads found",
      });
    }

    return res.status(200).json(leads);
  } catch (error) {
    next(error);
  }
};

export const activateProduct = async (req, res, next) => {
  try {
    const { businessId, status } = req.body;

    if (!businessId) {
      return res.status(400).json({
        message: "Company Id missing",
      });
    }
    if (typeof status !== "boolean") {
      return res.status(400).json({
        message: "Status must be true/false",
      });
    }

    // isActive and isPublic are independent — activating/deactivating a
    // listing doesn't touch its public/private status.
    const product = await Company.findOneAndUpdate({ businessId }, { isActive: status });

    if (!product) {
      return res.status(400).json({
        message: "Failed to update product",
      });
    }

    // A toggle here can add/remove the last active listing at a location —
    // don't leave the cached dropdown data stale for up to 5 minutes.
    companyLocationsCache = { data: null, expiresAt: 0, pendingRequest: null };

    const activeStatus = status ? "activated" : "deactivated";
    return res
      .status(200)
      .json({ message: `Product ${activeStatus} successfully` });
  } catch (error) {
    next(error);
  }
};

export const deactivateProduct = async (req, res, next) => {
  try {
    const { businessId } = req.body;

    if (!businessId) {
      return res.status(400).json({
        message: "Company Id missing",
      });
    }

    const product = await Company.findOneAndUpdate(
      { businessId },
      { isActive: false, isPublic: false },
    );

    if (!product) {
      return res.status(400).json({
        message: "Product not found or failed to deactivate",
      });
    }

    companyLocationsCache = { data: null, expiresAt: 0, pendingRequest: null };

    return res
      .status(200)
      .json({ message: "Product has been deactivated successfully" });
  } catch (error) {
    next(error);
  }
};

// Staff-only visibility toggle — independent of isActive.
export const setListingPublicStatus = async (req, res, next) => {
  try {
    const { businessId, isPublic } = req.body;

    if (!businessId) {
      return res.status(400).json({ message: "Business Id missing" });
    }
    if (typeof isPublic !== "boolean") {
      return res.status(400).json({ message: "isPublic must be true/false" });
    }

    const existing = await Company.findOneAndUpdate({ businessId }, { isPublic });
    if (!existing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    companyLocationsCache = { data: null, expiresAt: 0, pendingRequest: null };

    return res.status(200).json({
      message: `Listing made ${isPublic ? "public" : "private"} successfully`,
    });
  } catch (error) {
    next(error);
  }
};

// Soft delete — gated on isPublic, not isActive: isPublic (Visibility) is
// the host's own flag, isActive (Master Status) is staff's. Deleting is a
// host action, so it's gated on something the host controls themselves —
// otherwise they'd be stuck waiting on staff to deactivate before they
// could delete their own listing. Always forces isActive/isPublic off too,
// so it drops out of every visibility query the instant it's deleted.
export const softDeleteProduct = async (req, res, next) => {
  try {
    const { businessId, deletedBy } = req.body;

    if (!businessId) {
      return res.status(400).json({ message: "Business Id missing" });
    }

    const product = await Company.findOne({ businessId });
    if (!product) {
      return res.status(404).json({ message: "Listing not found" });
    }
    if (product.isDeleted) {
      return res.status(409).json({ message: "Listing is already deleted" });
    }
    if (product.isPublic) {
      return res.status(409).json({
        code: "NOMAD_LISTING_PUBLIC",
        message: "Turn off this listing's visibility before deleting it.",
      });
    }

    product.isDeleted = true;
    product.deletedAt = new Date();
    product.deletedBy = String(deletedBy || "host").trim() || "host";
    product.isActive = false;
    product.isPublic = false;
    product.recoveryRequested = false;
    product.recoveryRequestedAt = undefined;
    await product.save();

    companyLocationsCache = { data: null, expiresAt: 0, pendingRequest: null };

    return res.status(200).json({ message: "Listing deleted" });
  } catch (error) {
    next(error);
  }
};

// Host-side ask for staff to restore a deleted listing — doesn't restore
// anything itself, just flags the listing so Master Panel's Recover action
// (recoverProduct below) becomes available for it.
export const requestListingRecovery = async (req, res, next) => {
  try {
    const { businessId } = req.body;

    if (!businessId) {
      return res.status(400).json({ message: "Business Id missing" });
    }

    const product = await Company.findOne({ businessId });
    if (!product) {
      return res.status(404).json({ message: "Listing not found" });
    }
    if (!product.isDeleted) {
      return res.status(409).json({ message: "Listing isn't deleted" });
    }

    product.recoveryRequested = true;
    product.recoveryRequestedAt = new Date();
    await product.save();

    return res.status(200).json({ message: "Recovery requested" });
  } catch (error) {
    next(error);
  }
};

// Staff-only: undoes a soft delete. isActive/isPublic are left off on
// purpose — a recovered listing goes back through the normal activation
// flow rather than reappearing live with no review.
export const recoverProduct = async (req, res, next) => {
  try {
    const { businessId } = req.body;

    if (!businessId) {
      return res.status(400).json({ message: "Business Id missing" });
    }

    const product = await Company.findOne({ businessId });
    if (!product) {
      return res.status(404).json({ message: "Listing not found" });
    }
    if (!product.isDeleted) {
      return res.status(409).json({ message: "Listing isn't deleted" });
    }

    product.isDeleted = false;
    product.deletedAt = undefined;
    product.deletedBy = undefined;
    product.recoveryRequested = false;
    product.recoveryRequestedAt = undefined;
    await product.save();

    companyLocationsCache = { data: null, expiresAt: 0, pendingRequest: null };

    return res.status(200).json({ message: "Listing recovered" });
  } catch (error) {
    next(error);
  }
};

const escapeRegExp = (value = "") =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Case-insensitive exact match, so "usa"/"USA"/"Usa" all hit the same
// location bucket regardless of how a given listing's data was entered.
const exactCaseInsensitive = (value) =>
  new RegExp(`^${escapeRegExp(value.trim())}$`, "i");

// Country > state > city tree with listing counts, used by the Master
// Panel's bulk-publish UI to build cascading location selects and preview
// how many listings a bulk isPublic change would affect.
export const getLocationTree = async (req, res, next) => {
  try {
    const companies = await Company.find({})
      .select("country state city isActive isPublic -_id")
      .lean()
      .exec();

    const countryMap = new Map();

    for (const company of companies) {
      const country = company.country?.trim();
      const state = company.state?.trim();
      const city = company.city?.trim();
      if (!country || !state || !city) continue;

      if (!countryMap.has(country)) countryMap.set(country, new Map());
      const stateMap = countryMap.get(country);

      if (!stateMap.has(state)) stateMap.set(state, new Map());
      const cityMap = stateMap.get(state);

      if (!cityMap.has(city)) {
        cityMap.set(city, { total: 0, active: 0, public: 0 });
      }
      const counts = cityMap.get(city);
      counts.total += 1;
      if (company.isActive) counts.active += 1;
      if (company.isPublic) counts.public += 1;
    }

    const tree = Array.from(countryMap.entries()).map(([country, stateMap]) => ({
      country,
      states: Array.from(stateMap.entries()).map(([state, cityMap]) => ({
        state,
        cities: Array.from(cityMap.entries()).map(([city, counts]) => ({
          city,
          ...counts,
        })),
      })),
    }));

    return res.status(200).json(tree);
  } catch (error) {
    next(error);
  }
};

// Bulk sibling of setListingPublicStatus: flips isPublic for every listing
// matching a country (+ optional state/city), instead of one businessId at
// a time. Independent of isActive, same as the single-listing version.
export const setBulkListingPublicStatus = async (req, res, next) => {
  try {
    const { country, state, city, isPublic } = req.body;

    if (!country || !state) {
      return res.status(400).json({ message: "Country and state are required" });
    }
    if (typeof isPublic !== "boolean") {
      return res.status(400).json({ message: "isPublic must be true/false" });
    }

    const filter = {
      country: exactCaseInsensitive(country),
      state: exactCaseInsensitive(state),
    };
    if (city) filter.city = exactCaseInsensitive(city);

    const result = await Company.updateMany(filter, { isPublic });

    companyLocationsCache = { data: null, expiresAt: 0, pendingRequest: null };

    return res.status(200).json({
      message: `${result.modifiedCount} listing(s) made ${isPublic ? "public" : "private"}.`,
      matched: result.matchedCount,
      modified: result.modifiedCount,
    });
  } catch (error) {
    next(error);
  }
};

export const getCompanyLeads = async (req, res, next) => {
  try {
    const { companyId, workspaceId, isEscalated } = req.query;
    let query = {};

    if (companyId) {
      query.companyId = companyId;
    }

    if (String(isEscalated || "").toLowerCase() === "true") {
      query.isEscalated = true;
      if (companyId) {
        delete query.companyId;
        query.$or = [{ companyId }, { escalatedHostCompanyId: companyId }];
      }
      if (workspaceId) {
        query.escalatedWorkspaceId = String(workspaceId).trim();
      }
    }

    const leads = await Lead.find(query).sort({ createdAt: -1 });

    if (!leads || !leads.length) {
      return res.status(200).json({
        message: "No leads found",
      });
    }

    return res.status(200).json(leads);
  } catch (error) {
    console.error("[getCompanyLeads] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const escalateLeadToHostPanel = async (req, res, next) => {
  try {
    const { leadId, workspaceId, hostCompanyId, escalatedBy } = req.body || {};
    const normalizedLeadId = String(leadId || "").trim();
    const normalizedWorkspaceId = String(workspaceId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(normalizedLeadId)) {
      return res.status(400).json({ message: "A valid leadId is required" });
    }

    if (!normalizedWorkspaceId) {
      return res.status(400).json({ message: "workspaceId is required" });
    }

    const existingLead = await Lead.findById(normalizedLeadId).lean();
    if (!existingLead) {
      return res.status(404).json({ message: "Lead not found" });
    }
    if (existingLead.status !== "Closed") {
      return res.status(409).json({
        message:
          "Close the Master Panel lead before escalating it to HostPanel",
      });
    }

    const lead = await Lead.findByIdAndUpdate(
      normalizedLeadId,
      {
        $set: {
          isEscalated: true,
          escalatedWorkspaceId: normalizedWorkspaceId,
          escalatedHostCompanyId: String(hostCompanyId || "").trim(),
          escalatedAt: new Date(),
          escalatedBy: String(escalatedBy || "").trim(),
          hostPanelStatus: existingLead.hostPanelStatus || "Pending",
        },
      },
      { new: true },
    );

    if (!lead) {
      return res.status(404).json({ message: "Lead not found" });
    }

    return res.status(200).json({
      message: "Lead escalated to HostPanel successfully",
      lead,
    });
  } catch (error) {
    next(error);
  }
};

export const updateLeads = async (req, res, next) => {
  try {
    const { status, hostPanelStatus, comment, leadId, workspaceId } =
      req.body || {};
    const normalizedStatus = String(status || "").trim();
    const normalizedHostStatus = String(hostPanelStatus || "").trim();

    if (!mongoose.Types.ObjectId.isValid(String(leadId || "").trim())) {
      return res.status(400).json({
        message: "A valid leadId is required",
      });
    }

    if (
      !normalizedStatus &&
      !normalizedHostStatus &&
      typeof comment !== "string"
    ) {
      return res.status(400).json({ message: "No lead changes were provided" });
    }

    if (
      normalizedStatus &&
      !["Pending", "Contacted", "Closed"].includes(normalizedStatus)
    ) {
      return res
        .status(400)
        .json({ message: "Invalid Master Panel lead status" });
    }

    if (
      normalizedHostStatus &&
      !["Pending", "Accepted", "Rejected", "Closed"].includes(normalizedHostStatus)
    ) {
      return res.status(400).json({ message: "Invalid HostPanel lead status" });
    }

    const normalizedWorkspaceId = String(workspaceId || "").trim();
    if (normalizedHostStatus && !normalizedWorkspaceId) {
      return res
        .status(400)
        .json({
          message: "workspaceId is required for HostPanel status updates",
        });
    }

    const query = {};

    if (typeof comment === "string") {
      query.comment = comment;
    }

    if (normalizedStatus) {
      query.status = normalizedStatus;
      query.masterStatusUpdatedAt = new Date();
    }

    if (normalizedHostStatus) {
      query.hostPanelStatus = normalizedHostStatus;
      query.hostPanelStatusUpdatedAt = new Date();
    }

    const leads = await Lead.findOneAndUpdate(
      {
        _id: leadId,
        ...(normalizedHostStatus
          ? { isEscalated: true, escalatedWorkspaceId: normalizedWorkspaceId }
          : {}),
      },
      { $set: query },
      { new: true },
    );

    if (!leads) {
      return res.status(400).json({
        message: "Failed to update lead",
      });
    }

    return res.status(200).json({
      message: `Lead ${typeof comment === "string" && !normalizedStatus && !normalizedHostStatus ? "comment" : "status"} updated`,
      lead: leads,
    });
  } catch (error) {
    console.error("[getCompanyLeads] error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const WONOMASTER_BE = `${process.env.WONOMASTER_BE || "http://localhost:5007"}/api`;

export const applyToCompanyJob = async (req, res, next) => {
  try {
    const FormData = (await import("form-data")).default;
    const fd = new FormData();
    for (const [key, val] of Object.entries(req.body || {})) {
      fd.append(key, val);
    }
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        fd.append(file.fieldname, file.buffer, {
          filename: file.originalname,
          contentType: file.mimetype,
        });
      }
    }
    const upstream = await axios.post(
      `${WONOMASTER_BE}/recruitment/jobs/apply`,
      fd,
      { headers: fd.getHeaders() },
    );
    return res.status(upstream.status).json(upstream.data);
  } catch (error) {
    const status = error?.response?.status || 500;
    const message =
      error?.response?.data?.message ||
      error?.message ||
      "Failed to submit application";
    return res.status(status).json({ message });
  }
};

// Internal (admin-key gated): when the master panel links a host account to
// an existing company, the listings the host had already added under their
// own companyId are folded into that company so host + transferred listings
// live under one companyId — listings, ownership checks and leads all key off
// it. Leads follow their listing via the `company` ref, and the host's
// verification request (the badge) moves with them.
export const reassignListings = async (req, res, next) => {
  try {
    const fromCompanyId = String(req.body?.fromCompanyId || "").trim();
    const toCompanyId = String(req.body?.toCompanyId || "").trim();

    if (!fromCompanyId || !toCompanyId) {
      return res
        .status(400)
        .json({ message: "fromCompanyId and toCompanyId are required" });
    }
    if (fromCompanyId === toCompanyId) {
      return res
        .status(400)
        .json({ message: "Source and target company are the same" });
    }

    const listings = await Company.find({ companyId: fromCompanyId })
      .select("_id businessId")
      .lean();

    if (listings.length) {
      const ids = listings.map((l) => l._id);
      await Company.updateMany({ _id: { $in: ids } }, { $set: { companyId: toCompanyId } });
      await Lead.updateMany({ company: { $in: ids } }, { $set: { companyId: toCompanyId } });
    }
    const badge = await moveVerificationRequest(fromCompanyId, toCompanyId);

    return res.status(200).json({
      moved: listings.length,
      businessIds: listings.map((l) => l.businessId),
      ...badge,
    });
  } catch (error) {
    next(error);
  }
};

