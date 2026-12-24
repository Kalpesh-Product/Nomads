import { Router } from "express";

import {
  listNomadUsersForAdmin,
  updateNomadUserAccessForAdmin,
  getDestinationListingAnalyticsForAdmin,
  getDestinationUsersForAdmin,
  getDestinationViewsForAdmin,
  getListingViewsForAdmin,
  getPopularDestinationsForAdmin,
  getSessionLogsForAdmin,
  getUserActivityForExport,
  getVisitorLocationBreakdownForAdmin,
} from "../controllers/adminNomadUserControllers.js";

const router = Router();

router.get("/", listNomadUsersForAdmin);
router.patch("/:userId/access", updateNomadUserAccessForAdmin);
router.get("/popular-destinations", getPopularDestinationsForAdmin);
router.get("/popular-destinations/locations", getVisitorLocationBreakdownForAdmin);
router.get("/popular-destinations/listings", getDestinationListingAnalyticsForAdmin);
router.get("/popular-destinations/users", getDestinationUsersForAdmin);
router.get("/:userId/destination-views", getDestinationViewsForAdmin);
router.get("/:userId/listing-views", getListingViewsForAdmin);
router.get("/:userId/sessions", getSessionLogsForAdmin);
router.get("/:userId/export-data", getUserActivityForExport);

export default router;
