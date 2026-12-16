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
import Event from "../models/Event.js";
import {
  buildContributionPayloadWithUploads,
  parseContributionSections,
} from "../utils/contributionImageUploads.js";

const REQUIRED_COLUMNS = ["Event Name", "Short Description", "Destination"];

const EVENT_FIELDS = [
  "serialNumber",
  "link",
  "mainImage",
  "eventName",
  "shortDescription",
  "category",
  "month",
  "venue",
  "destination",
  "eventType",
  "sections",
];

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : value;

const buildSectionsFromPayload = (sections) => {
  const parsedSections = parseContributionSections(sections);
  if (!Array.isArray(parsedSections)) return [];

  return parsedSections.map((section = {}) => ({
    title: normalizeString(section.title) || "",
    image: normalizeString(section.image) || "",
    content: normalizeString(section.content) || "",
  }));
};

const buildEventPayload = (body, { partial = false } = {}) => {
  const payload = {};

  for (const field of EVENT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;

    payload[field] =
      field === "sections"
        ? buildSectionsFromPayload(body[field])
        : normalizeString(body[field]);
  }

  if (!partial) {
    payload.sections = Object.prototype.hasOwnProperty.call(body, "sections")
      ? buildSectionsFromPayload(body.sections)
      : [];
  }

  return payload;
};

const validateRequiredEventFields = (payload) => {
  const missingFields = ["eventName", "shortDescription", "destination"].filter(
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

const buildEvent = (row) => ({
  serialNumber: row["S. No"] || "",
  link: row["Link"] || "",
  mainImage: row["Main Image URL"] || "",
  eventName: row["Event Name"],
  shortDescription: row["Short Description"],
  category: row["Category"] || "",
  month: row["Month"] || "",
  venue: row["Venue"] || "",
  destination: row["Destination"],
  eventType: row["Type"] || "",
  sections: buildSections(row),
});

export const getEvents = async (req, res, next) => {
  try {
    const { destination, keyword, category, month } = req.query;
    const query = {
      isDraft: { $ne: true },
      deletedAt: null,
      isActive: { $ne: false },
      $or: [{ status: "approved" }, { status: { $exists: false } }],
    };

    const searchDestination = destination || keyword;
    if (searchDestination) {
      query.destination = {
        $regex: `^${buildExactDestinationPattern(searchDestination)}$`,
        $options: "i",
      };
    }
    if (category) {
      query.category = { $regex: escapeRegex(category), $options: "i" };
    }
    if (month) {
      query.month = { $regex: escapeRegex(month), $options: "i" };
    }

    const events = await Event.aggregate([
      { $match: query },
      { $addFields: { engagementScore: { $add: [{ $ifNull: ["$likeCount", 0] }, { $ifNull: ["$shareCount", 0] }] } } },
      { $sort: { engagementScore: -1, eventName: 1 } },
    ]);
    return res.status(200).json(events);
  } catch (error) {
    next(error);
  }
};

export const getEventsByDestination = async (req, res, next) => {
  try {
    const destination = String(req.params.destination || "").trim();

    if (!destination) {
      return res.status(400).json({ message: "Destination is required." });
    }

    const eventsQuery = {
      destination: {
        $regex: `^${buildExactDestinationPattern(destination)}$`,
        $options: "i",
      },
      isDraft: { $ne: true },
      deletedAt: null,
      isActive: { $ne: false },
      $or: [{ status: "approved" }, { status: { $exists: false } }],
    };

    const events = await Event.aggregate([
      { $match: eventsQuery },
      { $addFields: { engagementScore: { $add: [{ $ifNull: ["$likeCount", 0] }, { $ifNull: ["$shareCount", 0] }] } } },
      { $sort: { engagementScore: -1, eventName: 1 } },
    ]);

    return res.status(200).json(events);
  } catch (error) {
    next(error);
  }
};

export const bulkInsertEvents = async (req, res, next) => {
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

      rows.push(row);
    });

    parser.on("error", next);

    parser.on("end", async () => {
      if (errors.length > 0) {
        return res.status(400).json({
          message: "CSV validation failed. No events were inserted.",
          errorCount: errors.length,
          errors,
        });
      }

      if (rows.length === 0) {
        return res.status(400).json({
          message: "The CSV file does not contain any event rows.",
        });
      }

      try {
        const events = rows.map(buildEvent);
        await Event.insertMany(events, { ordered: true });

        return res.status(201).json({
          message: "Events uploaded successfully",
          count: events.length,
        });
      } catch (error) {
        return next(error);
      }
    });
  } catch (error) {
    next(error);
  }
};


export const addEvent = async (req, res, next) => {
  try {
    const payload = buildEventPayload(req.body || {});
    const missingFields = validateRequiredEventFields(payload);

    if (missingFields.length > 0) {
      return res.status(400).json({
        message: "Required event fields are missing.",
        missingFields,
      });
    }

    const event = await Event.create(payload);

    return res.status(201).json({
      message: "Event created successfully",
      event,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyEvents = async (req, res, next) => {
  try {
    const user = req.userData._id;
    const events = await Event.find({ contributor: user, deletedAt: null }).sort({
      updatedAt: -1,
      createdAt: -1,
    });

    return res.status(200).json({
      count: events.length,
      data: events,
    });
  } catch (error) {
    next(error);
  }
};

export const createMyEvent = async (req, res, next) => {
  try {
    const user = req.userData._id;
    const uploadPayload = await buildContributionPayloadWithUploads({
      body: req.body,
      files: req.files,
      folderType: "events",
      title: req.body?.eventName,
    });
    const isDraft =
      String(uploadPayload?.isDraft) === "true" || uploadPayload?.isDraft === true;
    const payload = buildEventPayload(uploadPayload || {});
    stripLifecycleFields(payload);
    const missingFields = validateRequiredEventFields(payload);

    if (missingFields.length > 0) {
      return res.status(400).json({
        message: "Required event fields are missing.",
        missingFields,
      });
    }

    const event = await Event.create({
      ...payload,
      contributor: user,
      status: "pending",
      isDraft,
      isActive: !isDraft,
    });

    return res.status(201).json({
      message: isDraft
        ? "Event saved as draft successfully"
        : "Event submitted successfully",
      event,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMyEvent = async (req, res, next) => {
  try {
    const user = req.userData._id;
    const { id } = req.params;
    const uploadPayload = await buildContributionPayloadWithUploads({
      body: req.body,
      files: req.files,
      folderType: "events",
      title: req.body?.eventName,
    });
    const isDraft =
      String(uploadPayload?.isDraft) === "true" || uploadPayload?.isDraft === true;
    const payload = buildEventPayload(uploadPayload || {});
    stripLifecycleFields(payload);
    const missingFields = validateRequiredEventFields(payload);

    if (missingFields.length > 0) {
      return res.status(400).json({
        message: "Required event fields are missing.",
        missingFields,
      });
    }

    const event = await Event.findOneAndUpdate(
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

    if (!event) {
      return res.status(404).json({ message: "Event contribution not found" });
    }

    return res.status(200).json({
      message: isDraft
        ? "Event draft updated successfully"
        : "Event submitted successfully",
      event,
    });
  } catch (error) {
    next(error);
  }
};

export const getEventContributions = async (req, res, next) => {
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
        { eventName: pattern },
        { shortDescription: pattern },
        { category: pattern },
        { month: pattern },
        { venue: pattern },
        { destination: pattern },
        { eventType: pattern },
      ];
    }

    const events = await Event.find(query)
      .populate("contributor", "firstName lastName fullName name email")
      .sort({ updatedAt: -1, createdAt: -1 });

    return res.status(200).json({
      count: events.length,
      data: events.map(serializeContribution),
    });
  } catch (error) {
    next(error);
  }
};

export const updateEventContributionStatus = createModerateContribution(Event, "Event", "event");

export const deleteMyEvent = createDeleteContribution(Event, "Event");

export const getEventById = async (req, res, next) => {
  try {
    const { eventId } = req.params;

    if (!mongoose.isValidObjectId(eventId)) {
      return res.status(400).json({ message: "Valid event identifier is required" });
    }

    const event = await Event.findOne({ _id: eventId, deletedAt: null });

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    return res.status(200).json(event);
  } catch (error) {
    next(error);
  }
};

export const updateEvent = async (req, res, next) => {
  try {
    const { eventId } = req.params;

    if (!mongoose.isValidObjectId(eventId)) {
      return res.status(400).json({ message: "Valid event identifier is required" });
    }

    const payload = buildEventPayload(req.body || {}, { partial: true });

    if (Object.keys(payload).length === 0) {
      return res.status(400).json({
        message: "At least one event field is required to update.",
      });
    }

    const emptyRequiredFields = [
      "eventName",
      "shortDescription",
      "destination",
    ].filter(
      (field) =>
        Object.prototype.hasOwnProperty.call(payload, field) && !payload[field],
    );

    if (emptyRequiredFields.length > 0) {
      return res.status(400).json({
        message: "Required event fields cannot be empty.",
        missingFields: emptyRequiredFields,
      });
    }

    const event = await Event.findOneAndUpdate({ _id: eventId, deletedAt: null }, payload, {
      new: true,
      runValidators: true,
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    return res.status(200).json({
      message: "Event updated successfully",
      event,
    });
  } catch (error) {
    next(error);
  }
};

export const updateEventStatus = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { isActive } = req.body || {};

    if (!mongoose.isValidObjectId(eventId)) {
      return res.status(400).json({ message: "Valid event identifier is required" });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        message: "isActive must be a boolean value.",
      });
    }

    const event = await Event.findOneAndUpdate(
      { _id: eventId, deletedAt: null },
      { isActive },
      { new: true, runValidators: true },
    );

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    return res.status(200).json({
      message: `Event status updated to ${isActive ? "active" : "inactive"}`,
      event,
    });
  } catch (error) {
    next(error);
  }
};
