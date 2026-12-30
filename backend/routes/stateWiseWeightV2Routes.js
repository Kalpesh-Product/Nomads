import { Router } from "express";
import upload from "../config/multerConfig.js";
import { verifyAdminApiKey } from "../middlewares/verifyAdminApiKey.js";
import {
  bulkInsertStateWiseWeightV2Csv,
  bulkUpdateStateWiseWeightV2RawMetrics,
  bulkUpdateStateWiseWeightV2Weights,
  createStateWiseWeightV2,
  getAllStateWiseWeightV2,
  getStateWiseWeightV2,
  updateStateWiseWeightV2,
} from "../controllers/stateWiseWeightV2Controller.js";

const router = Router();

router.get("/", getAllStateWiseWeightV2);
router.post("/", getStateWiseWeightV2);
router.post("/add", upload.array("images"), createStateWiseWeightV2);
router.post(
  "/bulk-upload-csv",
  upload.single("state-wise-weight-file"),
  bulkInsertStateWiseWeightV2Csv,
);
router.post(
  "/bulk-update-weights",
  upload.single("state-wise-weight-file"),
  bulkUpdateStateWiseWeightV2Weights,
);
router.post(
  "/bulk-update-raw-metrics",
  verifyAdminApiKey,
  upload.single("state-wise-weight-file"),
  bulkUpdateStateWiseWeightV2RawMetrics,
);
router.patch("/:id", upload.array("images"), updateStateWiseWeightV2);

export default router;
