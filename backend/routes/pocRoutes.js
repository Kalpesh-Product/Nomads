import { Router } from "express";
import upload from "../config/multerConfig.js";
import {
  bulkInsertPoc,
  createPOC,
  editPOC,
  getPocCounts,
  getPocDetails,
} from "../controllers/pocControllers.js";

const router = Router();

router.post("/bulk-insert-poc", upload.single("poc"), bulkInsertPoc);
router.post("/create-poc", createPOC);
router.get("/poc", getPocDetails);
router.get("/poc-counts", getPocCounts);
router.put("/poc/:companyId", editPOC);
export default router;
