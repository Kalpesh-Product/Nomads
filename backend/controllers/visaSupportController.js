import { Readable } from "stream";
import crypto from "crypto";
import csvParser from "csv-parser";
import * as yup from "yup";
import VisaSupport from "../models/VisaSupport.js";
import VisaSupportPartner from "../models/VisaSupportPartner.js";
import { requestPartnersPanelCase } from "../utils/partnerPanelCases.js";
import { deleteFileFromS3ByUrl, uploadFileToS3 } from "../config/s3Config.js";

const visaSupportSchema = yup.object({
  visaType: yup.string().trim().required("Visa type is required"),
  fullName: yup.string().trim().required("Full name is required"),
  nationality: yup.string().trim().required("Nationality is required"),
  travellingCountry: yup
    .string()
    .trim()
    .required("Travelling country is required"),
  email: yup
    .string()
    .trim()
    .email("Please provide a valid email")
    .required("Email is required"),
  contactCode: yup.string().trim().required("Contact code is required"),
  contactNumber: yup.string().trim().required("Contact number is required"),
  travelDate: yup
    .date()
    .typeError("Please provide a valid travel date")
    .min(new Date(new Date().setHours(0, 0, 0, 0)), "Travel date cannot be in the past")
    .required("Travel date is required"),
  travellers: yup
    .number()
    .typeError("Number of people travelling is required")
    .integer("Number of people travelling must be a whole number")
    .min(1, "At least one traveller is required")
    .max(50, "Please enter 50 travellers or fewer")
    .required("Number of people travelling is required"),
  comments: yup.string().trim().default(""),
});

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : value;

const normalizeKey = (value = "") =>
  String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

const normalizeRow = (row = {}) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      String(key || "")
        .replace(/\uFEFF/g, "")
        .trim(),
      normalizeString(value),
    ]),
  );

const getRowValue = (row, keys = []) =>
  keys
    .map((key) => row[key])
    .find((value) => String(value || "").trim()) || "";

const parseNumber = (value) => {
  const cleaned = String(value ?? "").replace(/,/g, "").trim();
  if (!cleaned) return null;

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};

const readVisaSupportPartnerRows = (file) =>
  new Promise((resolve, reject) => {
    const rows = [];

    Readable.from(file.buffer.toString("utf-8").trim())
      .pipe(csvParser())
      .on("data", (rawRow) => {
        const row = normalizeRow(rawRow);
        const hasAnyValue = Object.values(row).some(
          (value) => value !== undefined && value !== null && value !== "",
        );

        if (hasAnyValue) rows.push(row);
      })
      .on("end", () => resolve(rows))
      .on("error", reject);
  });

const buildVisaSupportPartnerFromRow = (row) => {
  const country = String(getRowValue(row, ["Country"]) || "").trim();
  const destination = String(
    getRowValue(row, ["Destination", "City"]) || "",
  ).trim();
  const company = String(
    getRowValue(row, ["Company", "Company "]) || "",
  ).trim();

  return {
    srNo: parseNumber(getRowValue(row, ["Sr No", "Sr No."])),
    continent: String(getRowValue(row, ["Continent"]) || "").trim(),
    country,
    destination,
    visaType: String(getRowValue(row, ["Visa Type"]) || "").trim(),
    company,
    agentName: String(getRowValue(row, ["Agent Name"]) || "").trim(),
    website: String(getRowValue(row, ["Website"]) || "").trim(),
    contact: String(getRowValue(row, ["Contact", "Phone"]) || "").trim(),
    email: String(getRowValue(row, ["Email"]) || "").trim().toLowerCase(),
    address: String(getRowValue(row, ["Address"]) || "").trim(),
    rating: parseNumber(getRowValue(row, ["Rating"])),
    googleReviews: parseNumber(
      getRowValue(row, ["Google Reviews", "Google Reviews "]),
    ),
    status: "Active",
    normalizedCountry: normalizeKey(country),
    normalizedDestination: normalizeKey(destination),
    normalizedCompany: normalizeKey(company),
  };
};

const editableVisaSupportPartnerSchema = yup.object({
  srNo: yup.number().nullable().transform((value, originalValue) => {
    if (originalValue === "" || originalValue === null || originalValue === undefined) return null;
    return Number.isFinite(value) ? value : null;
  }),
  continent: yup.string().trim().default(""),
  country: yup.string().trim().required("Country is required"),
  destination: yup.string().trim().required("Destination is required"),
  visaType: yup.string().trim().default(""),
  company: yup.string().trim().required("Company is required"),
  agentName: yup.string().trim().default(""),
  website: yup.string().trim().default(""),
  contact: yup.string().trim().default(""),
  email: yup.string().trim().email("Please provide a valid email").default(""),
  address: yup.string().trim().default(""),
  rating: yup.number().nullable().transform((value, originalValue) => {
    if (originalValue === "" || originalValue === null || originalValue === undefined) return null;
    return Number.isFinite(value) ? value : null;
  }),
  googleReviews: yup.number().nullable().transform((value, originalValue) => {
    if (originalValue === "" || originalValue === null || originalValue === undefined) return null;
    return Number.isFinite(value) ? value : null;
  }),
  status: yup.string().trim().default("Active"),
});

const buildEditableVisaSupportPartnerPayload = async (body = {}) => {
  const payload = await editableVisaSupportPartnerSchema.validate(body, {
    abortEarly: false,
    stripUnknown: true,
  });

  return {
    ...payload,
    email: String(payload.email || "").trim().toLowerCase(),
    normalizedCountry: normalizeKey(payload.country),
    normalizedDestination: normalizeKey(payload.destination),
    normalizedCompany: normalizeKey(payload.company),
  };
};

export const createVisaSupport = async (req, res, next) => {
  try {
    const payload = await visaSupportSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    const visaSupport = await VisaSupport.create(payload);

    return res.status(201).json({
      message: "Visa support request submitted successfully",
      data: visaSupport,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.errors[0] });
    }

    return next(error);
  }
};

const authenticatedNomadId = (req) => String(req.userData?._id || "").trim();

export const createVisaSupportCase = async (req, res, next) => {
  let localRequest;
  try {
    const payload = await visaSupportSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });

    const clientRequestId = String(req.body?.clientRequestId || crypto.randomUUID()).trim();
    localRequest = await VisaSupport.findOneAndUpdate(
      { clientRequestId, nomadUser: nomadUserId },
      {
        $setOnInsert: {
          ...payload,
          nomadUser: nomadUserId,
          clientRequestId,
          integrationStatus: "pending",
        },
      },
      { new: true, upsert: true, runValidators: true },
    );

    if (localRequest.caseRef && localRequest.integrationStatus === "synced") {
      const existing = await requestPartnersPanelCase(`/cases/integrations/nomads/${localRequest.caseRef}`, {
        query: { nomadUserId },
      });
      return res.status(200).json({
        message: "Visa support case already exists",
        data: existing.data,
        localRequest,
        idempotent: true,
      });
    }

    const canonical = await requestPartnersPanelCase("/cases/integrations/nomads", {
      method: "POST",
      body: {
        service: "visaPartner",
        nomadUserId,
        clientRequestId,
        legacyNomadsRequestId: String(localRequest._id),
        clientSnapshot: {
          fullName: payload.fullName,
          email: payload.email,
          contactCode: payload.contactCode,
          contactNumber: payload.contactNumber,
          nationality: payload.nationality,
        },
        requestDetails: {
          visaType: payload.visaType,
          originCountry: payload.nationality,
          travellingCountry: payload.travellingCountry,
          travelDate: payload.travelDate,
          travellers: payload.travellers,
          comments: payload.comments,
        },
      },
    });

    localRequest.caseRef = canonical.data.caseRef;
    localRequest.caseStatus = canonical.data.status;
    localRequest.integrationStatus = "synced";
    localRequest.integrationError = "";
    await localRequest.save();

    return res.status(canonical.idempotent ? 200 : 201).json({
      message: "Visa support case submitted successfully",
      data: canonical.data,
      localRequest,
      idempotent: Boolean(canonical.idempotent),
    });
  } catch (error) {
    if (localRequest) {
      localRequest.integrationStatus = "failed";
      localRequest.integrationError = String(error?.message || "Partner case sync failed").slice(0, 500);
      await localRequest.save().catch(() => undefined);
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.errors[0] });
    }
    return next(error);
  }
};

export const listMyPartnerServiceCases = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase("/cases/integrations/nomads", {
      query: { nomadUserId, service: req.query?.service },
    });
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const getVisaSupportCase = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    const payload = await requestPartnersPanelCase(`/cases/integrations/nomads/${req.params.caseRef}`, {
      query: { nomadUserId },
    });
    await VisaSupport.updateOne(
      { caseRef: req.params.caseRef, nomadUser: nomadUserId },
      { $set: { caseStatus: payload.data.status, integrationStatus: "synced", integrationError: "" } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const getEligibleVisaPartners = async (req, res, next) => {
  try {
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/eligible-partners`,
      { query: { nomadUserId: authenticatedNomadId(req) } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const selectVisaPartner = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/select-partner`,
      { method: "POST", body: { nomadUserId, partnerId: req.body?.partnerId } },
    );
    await VisaSupport.updateOne(
      { caseRef: req.params.caseRef, nomadUser: nomadUserId },
      { $set: { caseStatus: payload.data.status } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const decideVisaSupportQuote = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/quote-decision`,
      {
        method: "POST",
        body: {
          nomadUserId,
          decision: req.body?.decision,
          reason: req.body?.reason,
          counterAmount: req.body?.counterAmount,
        },
      },
    );
    await VisaSupport.updateOne(
      { caseRef: req.params.caseRef, nomadUser: nomadUserId },
      { $set: { caseStatus: payload.data.status } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const createVisaSupportPaymentLink = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/payment-link`,
      {
        method: "POST",
        body: {
          nomadUserId,
          returnBaseUrl: req.body?.returnBaseUrl,
        },
      },
    );
    await VisaSupport.updateOne(
      { caseRef: req.params.caseRef, nomadUser: nomadUserId },
      { $set: { caseStatus: payload.data.status } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const startVisaApplicationIntake = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/applications/start`,
      { method: "POST", body: { nomadUserId } },
    );
    return res.status(payload?.idempotent ? 200 : 201).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const saveVisaApplicationIntake = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/applications/${req.params.applicationRef}`,
      { method: "PATCH", body: { ...req.body, nomadUserId } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const submitVisaApplicationIntake = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/applications/${req.params.applicationRef}/submit`,
      { method: "POST", body: { nomadUserId } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const uploadVisaSupportDocument = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    if (!req.file) return res.status(400).json({ message: "Select a file to upload." });

    const route = `visa-support/${req.params.caseRef}/${req.params.requestId}/${Date.now()}-${req.file.originalname}`;
    const uploaded = await uploadFileToS3(route, req.file);

    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/document-requests/${req.params.requestId}/upload`,
      {
        method: "POST",
        body: { nomadUserId, fileUrl: uploaded.url, fileName: req.file.originalname },
      },
    );
    if (payload?.replacedFileUrl && payload.replacedFileUrl !== uploaded.url) {
      await deleteFileFromS3ByUrl(payload.replacedFileUrl).catch(() => undefined);
    }
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const removeVisaSupportDocumentDraft = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/document-requests/${req.params.requestId}/upload`,
      { method: "DELETE", body: { nomadUserId } },
    );
    if (payload?.removedFileUrl) await deleteFileFromS3ByUrl(payload.removedFileUrl).catch(() => undefined);
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const submitVisaSupportDocument = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/document-requests/${req.params.requestId}/submit`,
      { method: "POST", body: { nomadUserId } },
    );
    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const submitVisaSupportReview = async (req, res, next) => {
  try {
    const nomadUserId = authenticatedNomadId(req);
    if (!nomadUserId) return res.status(401).json({ message: "Unauthorized" });
    const payload = await requestPartnersPanelCase(
      `/cases/integrations/nomads/${req.params.caseRef}/review`,
      {
        method: "POST",
        body: {
          nomadUserId,
          rating: req.body?.rating,
          review: req.body?.review,
        },
      },
    );
    return res.status(payload?.data?.serviceReview?.submittedAt === payload?.data?.serviceReview?.updatedAt ? 201 : 200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const getVisaSupportRequests = async (req, res, next) => {
  try {
    const requests = await VisaSupport.find().sort({ createdAt: -1 });

    return res.status(200).json({
      message: "Visa support requests fetched successfully",
      data: requests,
    });
  } catch (error) {
    return next(error);
  }
};

export const importVisaSupportPartnersCsv = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message:
          "Please upload a CSV file using form-data field visa-support-partners-file.",
      });
    }

    const rows = await readVisaSupportPartnerRows(req.file);
    const operations = [];
    const skippedRows = [];

    rows.forEach((row, index) => {
      const partner = buildVisaSupportPartnerFromRow(row);

      if (!partner.country || !partner.destination || !partner.company) {
        skippedRows.push({
          row: index + 2,
          country: partner.country,
          destination: partner.destination,
          company: partner.company,
          reason:
            !partner.country || !partner.destination
              ? "Country and Destination are required"
              : "Company is required",
        });
        return;
      }

      operations.push({
        updateOne: {
          filter: {
            normalizedCountry: partner.normalizedCountry,
            normalizedDestination: partner.normalizedDestination,
            normalizedCompany: partner.normalizedCompany,
            email: partner.email,
            contact: partner.contact,
          },
          update: {
            $set: partner,
          },
          upsert: true,
        },
      });
    });

    if (!operations.length) {
      return res.status(400).json({
        message: "No valid visa support partner rows found in CSV.",
        skippedRows,
      });
    }

    await VisaSupportPartner.collection
      .dropIndex("normalizedCountry_1_normalizedCity_1")
      .catch((error) => {
        if (error?.codeName !== "IndexNotFound" && error?.code !== 27) {
          throw error;
        }
      });

    const result = await VisaSupportPartner.bulkWrite(operations, {
      ordered: false,
    });

    return res.status(201).json({
      message: "Visa support partners imported successfully",
      processedRows: rows.length,
      importedRows: operations.length,
      skippedRowsCount: skippedRows.length,
      skippedRows,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      upsertedCount: result.upsertedCount,
    });
  } catch (error) {
    return next(error);
  }
};

export const getVisaSupportPartners = async (req, res, next) => {
  try {
    const { country, destination, city } = req.query;
    const query = {
      normalizedDestination: { $exists: true, $ne: "" },
      normalizedCompany: { $exists: true, $ne: "" },
    };

    if (country) query.normalizedCountry = normalizeKey(country);
    if (destination || city) {
      query.normalizedDestination = normalizeKey(destination || city);
    }

    const partners = await VisaSupportPartner.find(query)
      .sort({ continent: 1, country: 1, destination: 1, company: 1 })
      .lean();

    return res.status(200).json({
      message: "Visa support partners fetched successfully",
      data: partners,
    });
  } catch (error) {
    return next(error);
  }
};

export const getVisaSupportPartnerById = async (req, res, next) => {
  try {
    const partner = await VisaSupportPartner.findById(req.params.partnerId).lean();

    if (!partner) {
      return res.status(404).json({ message: "Visa support partner not found" });
    }

    return res.status(200).json({
      message: "Visa support partner fetched successfully",
      data: partner,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateVisaSupportPartner = async (req, res, next) => {
  try {
    const payload = await buildEditableVisaSupportPartnerPayload(req.body);
    const partner = await VisaSupportPartner.findByIdAndUpdate(
      req.params.partnerId,
      { $set: payload },
      { new: true, runValidators: true },
    ).lean();

    if (!partner) {
      return res.status(404).json({ message: "Visa support partner not found" });
    }

    return res.status(200).json({
      message: "Visa support partner updated successfully",
      data: partner,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.errors[0] });
    }

    if (error?.code === 11000) {
      return res.status(409).json({
        message: "A visa support partner with the same country, destination, company, email, and contact already exists.",
      });
    }

    return next(error);
  }
};
