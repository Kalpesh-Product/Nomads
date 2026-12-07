import { Router } from "express";
import upload from "../config/multerConfig.js";
import {
  createVisaSupport,
  createVisaSupportCase,
  getEligibleVisaPartners,
  getVisaSupportCase,
  listMyPartnerServiceCases,
  getVisaSupportPartnerById,
  getVisaSupportPartners,
  getVisaSupportRequests,
  importVisaSupportPartnersCsv,
  updateVisaSupportPartner,
  selectVisaPartner,
  decideVisaSupportQuote,
  uploadVisaSupportDocument,
  removeVisaSupportDocumentDraft,
  submitVisaSupportDocument,
  createVisaSupportPaymentLink,
  startVisaApplicationIntake,
  saveVisaApplicationIntake,
  submitVisaApplicationIntake,
  submitVisaSupportReview,
} from "../controllers/visaSupportController.js";
import { verifyJwt } from "../middlewares/verifyJwt.js";

const router = Router();

router.post("/cases", verifyJwt, createVisaSupportCase);
router.get("/cases", verifyJwt, listMyPartnerServiceCases);
router.get("/cases/:caseRef", verifyJwt, getVisaSupportCase);
router.get("/cases/:caseRef/eligible-partners", verifyJwt, getEligibleVisaPartners);
router.post("/cases/:caseRef/select-partner", verifyJwt, selectVisaPartner);
router.post("/cases/:caseRef/quote-decision", verifyJwt, decideVisaSupportQuote);
router.post("/cases/:caseRef/payment-link", verifyJwt, createVisaSupportPaymentLink);
router.post("/cases/:caseRef/applications/start", verifyJwt, startVisaApplicationIntake);
router.patch("/cases/:caseRef/applications/:applicationRef", verifyJwt, saveVisaApplicationIntake);
router.post("/cases/:caseRef/applications/:applicationRef/submit", verifyJwt, submitVisaApplicationIntake);
router.post("/cases/:caseRef/review", verifyJwt, submitVisaSupportReview);
router.post(
  "/cases/:caseRef/document-requests/:requestId/upload",
  verifyJwt,
  upload.single("document"),
  uploadVisaSupportDocument,
);
router.delete("/cases/:caseRef/document-requests/:requestId/upload", verifyJwt, removeVisaSupportDocumentDraft);
router.post("/cases/:caseRef/document-requests/:requestId/submit", verifyJwt, submitVisaSupportDocument);

router.get("/partners", getVisaSupportPartners);
router.get("/partners/:partnerId", getVisaSupportPartnerById);
router.patch("/partners/:partnerId", updateVisaSupportPartner);
router.post(
  "/partners/import-csv",
  upload.single("visa-support-partners-file"),
  importVisaSupportPartnersCsv,
);
router.get("/", getVisaSupportRequests);
router.post("/", createVisaSupport);

export default router;
