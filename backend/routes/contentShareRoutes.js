import { Router } from "express";
import { incrementContentShareCount } from "../controllers/contentFavoriteControllers.js";

const router = Router();
router.post("/:kind/:contentId", incrementContentShareCount);
export default router;
