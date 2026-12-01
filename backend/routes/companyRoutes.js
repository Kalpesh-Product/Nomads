import { Router } from "express";
import multer from "multer";
import upload from "../config/multerConfig.js";
import {
  bulkInsertCompanies,
  getCompaniesData,
  getCompanyData,
  getUniqueDataLocations,
  addCompanyImage,
  addCompanyImagesBulk,
  editCompany,
  getCompany,
  getAllLeads,
  getCompanyLeads,
  createCompany,
  getListings,
  addTemplateLink,
  activateProduct,
  updateLeads,
  escalateLeadToHostPanel,
  bulkUpdateCompanyInclusions,
  bulkUpdateCompanyStats,
  deactivateProduct,
  setListingPublicStatus,
  softDeleteProduct,
  requestListingRecovery,
  recoverProduct,
  getLocationTree,
  setBulkListingPublicStatus,
  editCompanyImagesBulk,
  getCompaniesDataNomads,
  getCompaniesDataMaster,
  getDestinationListingCounts,
  applyToCompanyJob,
  getCompanyCountries,
  getCompanyOgData,
  getProductSeoData,
  getCompanySharePage,
  getAmenitiesMap,
  getListingFieldOptions,
  reassignListings,
} from "../controllers/compayControllers.js";
import { verifyAdminApiKey } from "../middlewares/verifyAdminApiKey.js";
import { trackVerifyBusinessClick } from "../controllers/verifyBusinessClickController.js";

const proxyUpload = multer({ storage: multer.memoryStorage() });

const router = Router();
router.post(
  "/bulk-insert-companies",
  upload.single("companies"),
  bulkInsertCompanies
);

router.patch(
  "/bulk-update-companies",
  upload.single("inclusions"),
  bulkUpdateCompanyInclusions
);

// JSON body (master panel parses the data team's xlsx and forwards rows).
router.patch("/bulk-update-company-stats", bulkUpdateCompanyStats);

// Public: records a "Verify Business" click on a listing page.
router.post("/verify-business-click", trackVerifyBusinessClick);

router.get("/companies", getCompaniesData);
router.get("/companiesn", getCompaniesDataNomads);
router.get("/companiesma", getCompaniesDataMaster);
router.get("/destination-listing-counts", getDestinationListingCounts);
router.get("/company-countries", getCompanyCountries);
router.get("/amenities", getAmenitiesMap);
router.get("/field-options", getListingFieldOptions);
router.patch("/activate-product", activateProduct);
router.patch("/deactivate-product", deactivateProduct);
router.patch("/set-public-status", setListingPublicStatus);
router.patch("/soft-delete-product", softDeleteProduct);
router.patch("/request-listing-recovery", requestListingRecovery);
router.patch("/recover-product", recoverProduct);
router.get("/location-tree", getLocationTree);
router.patch("/bulk-set-public-status", setBulkListingPublicStatus);
router.get("/get-single-company-data", getCompanyData);
router.get("/get-listings/:companyId", getListings);
router.get("/get-company-data/:companyName", getCompany); //check company from admin panel before adding website link after creating website.
router.get("/og-data", getCompanyOgData);
router.get("/product-seo-data", getProductSeoData);
router.get("/share-listing", getCompanySharePage);
router.get("/company-locations", getUniqueDataLocations);
router.patch("/update-company", upload.any(), editCompany);
router.patch("/reassign-listings", verifyAdminApiKey, reassignListings);
router.patch("/add-template-link", addTemplateLink);
router.post("/add-company-image", upload.single("image"), addCompanyImage);
router.post(
  "/bulk-add-company-images",
  upload.array("images", 10),
  addCompanyImagesBulk
);
router.patch(
  "/bulk-edit-company-images",
  upload.array("images", 10),
  editCompanyImagesBulk
);

router.post("/create-company", upload.any(), createCompany);
router.get("/all-leads", getAllLeads);
router.get("/leads", getCompanyLeads);
router.patch("/escalate-lead", escalateLeadToHostPanel);
router.patch("/update-lead", updateLeads);

router.post("/jobs/apply", proxyUpload.any(), applyToCompanyJob);

export default router;
