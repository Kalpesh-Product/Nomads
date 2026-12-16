import {
  applyContributionStatusFilter,
  serializeContribution,
  stripLifecycleFields,
  resubmissionFields,
  createDeleteContribution,
  createModerateContribution,
} from "../utils/contributionLifecycle.js";
import { Readable } from "stream";
import csvParser from "csv-parser";
import mongoose from "mongoose";
import Place from "../models/Place.js";
import {
  buildContributionPayloadWithUploads,
  parseContributionSections,
} from "../utils/contributionImageUploads.js";

const REQUIRED_COLUMNS = ["Place Name", "Destination"];

// Ranks by likes+shares first, falling back to the contributor-entered rating (parsed from strings like "4.5/5" or "4.5 stars").
const rankByEngagementAndRating = (tiebreakerField) => [
  {
    $addFields: {
      engagementScore: { $add: [{ $ifNull: ["$likeCount", 0] }, { $ifNull: ["$shareCount", 0] }] },
      ratingValue: {
        $let: {
          vars: { m: { $regexFind: { input: { $ifNull: ["$rating", ""] }, regex: /[0-9]+(\.[0-9]+)?/ } } },
          in: {
            $convert: {
              input: { $ifNull: ["$$m.match", "0"] },
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
        },
      },
    },
  },
  { $sort: { engagementScore: -1, ratingValue: -1, [tiebreakerField]: 1 } },
];

const PLACE_FIELDS = [
  "serialNumber",
  "link",
  "mainImage",
  "placeName",
  "shortDescription",
  "address",
  "googleMapsLink",
  "rating",
  "category",
  "month",
  "venue",
  "latitude",
  "longitude",
  "destination",
  "placeType",
  "sections",
];

const NUMBER_FIELDS = new Set(["latitude", "longitude"]);

const COORDINATE_FIELDS = {
  latitude: {
    label: "Latitude",
    columns: ["Latitude", "latitude"],
    min: -90,
    max: 90,
  },
  longitude: {
    label: "Longitude",
    columns: ["Longitude", "longitude"],
    min: -180,
    max: 180,
  },
};

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : value;

const parseNumber = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    return undefined;
  }

  const parsed = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

const getCoordinateValidationError = (value, field) => {
  const config = COORDINATE_FIELDS[field];
  const parsed = parseNumber(value);

  if (parsed === undefined) return null;

  if (Number.isNaN(parsed)) {
    return `${config.label} must be a valid number`;
  }

  if (parsed < config.min || parsed > config.max) {
    return `${config.label} must be between ${config.min} and ${config.max}`;
  }

  return null;
};

const validateCoordinateFields = (payload) =>
  Object.keys(COORDINATE_FIELDS)
    .filter((field) => Object.prototype.hasOwnProperty.call(payload, field))
    .map((field) => ({
      field,
      reason: getCoordinateValidationError(payload[field], field),
    }))
    .filter((error) => error.reason);

const buildSectionsFromPayload = (sections) => {
  const parsedSections = parseContributionSections(sections);
  if (!Array.isArray(parsedSections)) return [];

  return parsedSections.map((section = {}) => ({
    title: normalizeString(section.title) || "",
    image: normalizeString(section.image) || "",
    content: normalizeString(section.content) || "",
  }));
};

const buildPlacePayload = (body, { partial = false } = {}) => {
  const payload = {};

  for (const field of PLACE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;

    if (field === "sections") {
      payload[field] = buildSectionsFromPayload(body[field]);
    } else if (NUMBER_FIELDS.has(field)) {
      payload[field] = parseNumber(body[field]);
    } else {
      payload[field] = normalizeString(body[field]);
    }
  }

  if (!partial) {
    payload.sections = Object.prototype.hasOwnProperty.call(body, "sections")
      ? buildSectionsFromPayload(body.sections)
      : [];
  }

  return payload;
};

const validateRequiredPlaceFields = (payload) => {
  const missingFields = ["placeName", "destination"].filter(
    (field) => !payload[field],
  );

  return missingFields;
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const DASH_VARIANTS = /[-\u2010-\u2015\u2212\uFE63\uFF0D]/u;
const DASH_VARIANT_PATTERN = [
  "[-",
  String.fromCodePoint(0x2010),
  "-",
  String.fromCodePoint(0x2015, 0x2212, 0xfe63, 0xff0d),
  "]",
].join("");

const buildExactDestinationPattern = (destination) =>
  destination
    .split(DASH_VARIANTS)
    .map(escapeRegex)
    .join(DASH_VARIANT_PATTERN);

const normalizeRow = (row) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.replace(/\uFEFF/g, "").trim(),
      typeof value === "string" ? value.trim() : value,
    ]),
  );

const buildSections = (row) => {
  const sections = [];

  for (let i = 1; i <= 20; i++) {
    const title = row[`Section ${i} Title`];
    const image = row[`Section ${i} Image`];
    const content = row[`Section ${i} Content`];

    if (title || image || content) {
      sections.push({
        title: title || "",
        image: image || "",
        content: content || "",
      });
    }
  }

  return sections;
};

const getCoordinateRowValue = (row, field) => {
  const config = COORDINATE_FIELDS[field];

  return config.columns
    .map((column) => row[column])
    .find((value) => value !== undefined && value !== null && value !== "");
};

const buildPlace = (row) => ({
  serialNumber: row["S. No"] || "",
  link: row["Link"] || "",
  mainImage: row["Main Image URL"] || "",
  placeName: row["Place Name"],
  shortDescription: row["Short Description"] || "",
  address: row["Address"] || "",
  googleMapsLink: row["Google Maps Link"] || "",
  rating: row["Rating"] || "",
  category: row["Category"] || "",
  month: row["Month"] || "",
  venue: row["Venue"] || "",
  latitude: parseNumber(getCoordinateRowValue(row, "latitude")),
  longitude: parseNumber(getCoordinateRowValue(row, "longitude")),
  destination: row["Destination"],
  placeType: row["Type"] || "",
  sections: buildSections(row),
});

export const getPlaces = async (req, res, next) => {
  try {
    const { destination, category, month } = req.query;
    const query = {
      isDraft: { $ne: true },
      deletedAt: null,
      isActive: { $ne: false },
      $or: [{ status: "approved" }, { status: { $exists: false } }],
    };

    if (destination) {
      query.destination = {
        $regex: `^${buildExactDestinationPattern(destination)}$`,
        $options: "i",
      };
    }
    if (category) {
      query.category = { $regex: escapeRegex(category), $options: "i" };
    }
    if (month) {
      query.month = { $regex: escapeRegex(month), $options: "i" };
    }

    const places = await Place.aggregate([
      { $match: query },
      ...rankByEngagementAndRating("placeName"),
    ]);
    return res.status(200).json(places);
  } catch (error) {
    next(error);
  }
};

export const getPlacesByDestination = async (req, res, next) => {
  try {
    const destination = String(req.params.destination || "").trim();

    if (!destination) {
      return res.status(400).json({ message: "Destination is required." });
    }

    const placesQuery = {
      destination: {
        $regex: `^${buildExactDestinationPattern(destination)}$`,
        $options: "i",
      },
      isDraft: { $ne: true },
      deletedAt: null,
      isActive: { $ne: false },
      $or: [{ status: "approved" }, { status: { $exists: false } }],
    };

    const places = await Place.aggregate([
      { $match: placesQuery },
      ...rankByEngagementAndRating("placeName"),
    ]);

    return res.status(200).json(places);
  } catch (error) {
    next(error);
  }
};

export const bulkInsertPlaces = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Please upload a CSV file." });
    }

    const rows = [];
    const errors = [];
    let rowNumber = 1;

    const parser = Readable.from(req.file.buffer.toString("utf-8")).pipe(
      csvParser(),
    );

    parser.on("data", (rawRow) => {
      rowNumber++;
      const row = normalizeRow(rawRow);
      const hasAnyValue = Object.values(row).some(
        (value) => value !== undefined && value !== null && value !== "",
      );

      if (!hasAnyValue) return;

      for (const column of REQUIRED_COLUMNS) {
        if (!row[column]) {
          errors.push({
            row: rowNumber,
            field: column,
            reason: "Required field missing",
          });
        }
      }

      for (const field of Object.keys(COORDINATE_FIELDS)) {
        const value = getCoordinateRowValue(row, field);
        const reason = getCoordinateValidationError(value, field);

        if (reason) {
          errors.push({
            row: rowNumber,
            field: COORDINATE_FIELDS[field].label,
            reason,
          });
        }
      }

      rows.push(row);
    });

    parser.on("error", next);

    parser.on("end", async () => {
      if (errors.length > 0) {
        return res.status(400).json({
          message: "CSV validation failed. No places were inserted.",
          errorCount: errors.length,
          errors,
        });
      }

      if (rows.length === 0) {
        return res.status(400).json({
          message: "The CSV file does not contain any place rows.",
        });
      }

      try {
        const places = rows.map(buildPlace);
        await Place.insertMany(places, { ordered: true });

        return res.status(201).json({
          message: "Places uploaded successfully",
          count: places.length,
        });
      } catch (error) {
        return next(error);
      }
    });
  } catch (error) {
    next(error);
  }
};


export const addPlace = async (req, res, next) => {
  try {
    const payload = buildPlacePayload(req.body || {});
    const missingFields = validateRequiredPlaceFields(payload);
    const coordinateErrors = validateCoordinateFields(payload);

    if (missingFields.length > 0) {
      return res.status(400).json({
        message: "Required place fields are missing.",
        missingFields,
      });
    }

    if (coordinateErrors.length > 0) {
      return res.status(400).json({
        message: "Place coordinates are invalid.",
        errors: coordinateErrors,
      });
    }

    const place = await Place.create(payload);

    return res.status(201).json({
      message: "Place created successfully",
      place,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyPlaces = async (req, res, next) => {
  try {
    const user = req.userData._id;
    const places = await Place.find({ contributor: user, deletedAt: null }).sort({
      updatedAt: -1,
      createdAt: -1,
    });

    return res.status(200).json({
      count: places.length,
      data: places,
    });
  } catch (error) {
    next(error);
  }
};

export const createMyPlace = async (req, res, next) => {
  try {
    const user = req.userData._id;
    const uploadPayload = await buildContributionPayloadWithUploads({
      body: req.body,
      files: req.files,
      folderType: "places",
      title: req.body?.placeName,
    });
    const isDraft =
      String(uploadPayload?.isDraft) === "true" || uploadPayload?.isDraft === true;
    const payload = buildPlacePayload(uploadPayload || {});
    stripLifecycleFields(payload);
    const missingFields = validateRequiredPlaceFields(payload);
    const coordinateErrors = validateCoordinateFields(payload);

    if (missingFields.length > 0) {
      return res.status(400).json({
        message: "Required place fields are missing.",
        missingFields,
      });
    }

    if (coordinateErrors.length > 0) {
      return res.status(400).json({
        message: "Place coordinates are invalid.",
        errors: coordinateErrors,
      });
    }

    const place = await Place.create({
      ...payload,
      contributor: user,
      status: "pending",
      isDraft,
      isActive: !isDraft,
    });

    return res.status(201).json({
      message: isDraft
        ? "Place saved as draft successfully"
        : "Place submitted successfully",
      place,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMyPlace = async (req, res, next) => {
  try {
    const user = req.userData._id;
    const { id } = req.params;
    const uploadPayload = await buildContributionPayloadWithUploads({
      body: req.body,
      files: req.files,
      folderType: "places",
      title: req.body?.placeName,
    });
    const isDraft =
      String(uploadPayload?.isDraft) === "true" || uploadPayload?.isDraft === true;
    const payload = buildPlacePayload(uploadPayload || {});
    stripLifecycleFields(payload);
    const missingFields = validateRequiredPlaceFields(payload);
    const coordinateErrors = validateCoordinateFields(payload);

    if (missingFields.length > 0) {
      return res.status(400).json({
        message: "Required place fields are missing.",
        missingFields,
      });
    }

    if (coordinateErrors.length > 0) {
      return res.status(400).json({
        message: "Place coordinates are invalid.",
        errors: coordinateErrors,
      });
    }

    const place = await Place.findOneAndUpdate(
      {
        _id: id,
        contributor: user,
        deletedAt: null,
      },
      {
        ...payload,
        ...resubmissionFields(isDraft),
        contributor: user,
        status: "pending",
        isDraft,
        isActive: !isDraft,
      },
      { new: true, runValidators: true },
    );

    if (!place) {
      return res.status(404).json({ message: "Place contribution not found" });
    }

    return res.status(200).json({
      message: isDraft
        ? "Place draft updated successfully"
        : "Place submitted successfully",
      place,
    });
  } catch (error) {
    next(error);
  }
};

export const getPlaceContributions = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const query = {
      contributor: { $exists: true, $ne: null },
      isDraft: { $ne: true },
    };

    applyContributionStatusFilter(query, status);

    if (search) {
      const pattern = { $regex: escapeRegex(search), $options: "i" };
      query.$or = [
        { placeName: pattern },
        { shortDescription: pattern },
        { address: pattern },
        { category: pattern },
        { month: pattern },
        { venue: pattern },
        { destination: pattern },
        { placeType: pattern },
      ];
    }

    const places = await Place.find(query)
      .populate("contributor", "firstName lastName fullName name email")
      .sort({ updatedAt: -1, createdAt: -1 });

    return res.status(200).json({
      count: places.length,
      data: places.map(serializeContribution),
    });
  } catch (error) {
    next(error);
  }
};

export const updatePlaceContributionStatus = createModerateContribution(Place, "Place", "place");

export const deleteMyPlace = createDeleteContribution(Place, "Place");

export const getPlaceById = async (req, res, next) => {
  try {
    const { placeId } = req.params;

    if (!mongoose.isValidObjectId(placeId)) {
      return res.status(400).json({ message: "Valid place identifier is required" });
    }

    const place = await Place.findOne({ _id: placeId, deletedAt: null });

    if (!place) {
      return res.status(404).json({ message: "Place not found" });
    }

    return res.status(200).json(place);
  } catch (error) {
    next(error);
  }
};

export const updatePlace = async (req, res, next) => {
  try {
    const { placeId } = req.params;

    if (!mongoose.isValidObjectId(placeId)) {
      return res.status(400).json({ message: "Valid place identifier is required" });
    }

    const payload = buildPlacePayload(req.body || {}, { partial: true });
    const coordinateErrors = validateCoordinateFields(payload);

    if (Object.keys(payload).length === 0) {
      return res.status(400).json({
        message: "At least one place field is required to update.",
      });
    }

    if (coordinateErrors.length > 0) {
      return res.status(400).json({
        message: "Place coordinates are invalid.",
        errors: coordinateErrors,
      });
    }

    const emptyRequiredFields = ["placeName", "destination"].filter(
      (field) =>
        Object.prototype.hasOwnProperty.call(payload, field) && !payload[field],
    );

    if (emptyRequiredFields.length > 0) {
      return res.status(400).json({
        message: "Required place fields cannot be empty.",
        missingFields: emptyRequiredFields,
      });
    }

    const place = await Place.findOneAndUpdate({ _id: placeId, deletedAt: null }, payload, {
      new: true,
      runValidators: true,
    });

    if (!place) {
      return res.status(404).json({ message: "Place not found" });
    }

    return res.status(200).json({
      message: "Place updated successfully",
      place,
    });
  } catch (error) {
    next(error);
  }
};

export const updatePlaceStatus = async (req, res, next) => {
  try {
    const { placeId } = req.params;
    const { isActive } = req.body || {};

    if (!mongoose.isValidObjectId(placeId)) {
      return res.status(400).json({ message: "Valid place identifier is required" });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        message: "isActive must be a boolean value.",
      });
    }

    const place = await Place.findOneAndUpdate(
      { _id: placeId, deletedAt: null },
      { isActive },
      { new: true, runValidators: true },
    );

    if (!place) {
      return res.status(404).json({ message: "Place not found" });
    }

    return res.status(200).json({
      message: `Place status updated to ${isActive ? "active" : "inactive"}`,
      place,
    });
  } catch (error) {
    next(error);
  }
};
