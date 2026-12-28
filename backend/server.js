import dotenv from 'dotenv';
dotenv.config();

import dns from 'dns';
if (process.env.FORCE_GOOGLE_DNS === 'true') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
  console.log('[dns-fix] Applied Google DNS servers for local dev');
}
import { buildExistingIndexes } from "./utils/lazyCollections.js"; // keep above anything that imports a model
import express from "express";
import { config } from "dotenv";
import { corsConfig } from "./config/corsConfig.js";
import cors from "cors";
import multer from "multer";
import errorHandler from "./middlewares/errorHandler.js";
import companyRoutes from "./routes/companyRoutes.js";
import pocRoutes from "./routes/pocRoutes.js";
import reviewRoutes from "./routes/ReviewRoutes.js";
import formRoutes from "./routes/formRoutes.js";
import jobRoutes from "./routes/jobRoutes.js";
import connectDb from "./config/db.js";
import upload from "./config/multerConfig.js";
import newsRoutes from "./routes/newsRoutes.js";
import blogRoutes from "./routes/blogRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import nomadUserRoutes from "./routes/nomadUserRoutes.js";
import worldRankingRoutes from "./routes/worldRankingRoutes.js";
import cookieParser from "cookie-parser";
import credentials from "./middlewares/credentials.js";
import { verifyJwt } from "./middlewares/verifyJwt.js";
import { updateReviewStatus } from "./controllers/reviewControllers.js";
import visaSupportRoutes from "./routes/visaSupportRoutes.js";
import visaRuleRoutes from "./routes/visaRuleRoutes.js";
import visaRuleV2Routes from "./routes/visaRuleV2Routes.js";
import consultationSupportRoutes from "./routes/consultationSupportRoutes.js";
import compSetupSupportRoutes from "./routes/compSetupSupportRoutes.js";
import activationSupportRoutes from "./routes/activationSupportRoutes.js";
import workationSupportRoutes from "./routes/workationSupportRoutes.js";
import overallActivationSupportRoutes from "./routes/overallActivationSupportRoutes.js";
import newCompanySetupRoutes from "./routes/newCompanySetupRoutes.js";
import consultationRoutes from "./routes/consultationRoutes.js";
import workationRoutes from "./routes/workationRoutes.js";
import becomeContributorRoutes from "./routes/becomeContributorRoutes.js";
import stateWiseWeightRoutes from "./routes/stateWiseWeightRoutes.js";
import stateWiseWeightV2Routes from "./routes/stateWiseWeightV2Routes.js";
import eventRoutes from "./routes/eventRoutes.js";
import placeRoutes from "./routes/placeRoutes.js";
import restaurantRoutes from "./routes/restaurantRoutes.js";
import restaurantReviewRoutes from "./routes/restaurantReviewRoutes.js";
import restaurantPocRoutes from "./routes/restaurantPocRoutes.js";
import eventReviewRoutes from "./routes/eventReviewRoutes.js";
import placeReviewRoutes from "./routes/placeReviewRoutes.js";
import contentCommentRoutes from "./routes/contentCommentRoutes.js";
import contentShareRoutes from "./routes/contentShareRoutes.js";
import editorRoutes from "./routes/editorRoutes.js";
import leadsRoutes from "./routes/leadsRoutes.js";
import specialAccessRoutes from "./routes/specialAccessRoutes.js";
import adminNomadUserRoutes from "./routes/adminNomadUserRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import adminVerificationRoutes from "./routes/adminVerificationRoutes.js";
import adminVerifyClickRoutes from "./routes/adminVerifyClickRoutes.js";
import hostModuleCatalogRoutes from "./routes/hostModuleCatalogRoutes.js";
import adminHostModuleCatalogRoutes from "./routes/adminHostModuleCatalogRoutes.js";
import { verifyAdminApiKey } from "./middlewares/verifyAdminApiKey.js";
import mcpRouter from "./mcp/mcpRouter.js";

const app = express();
config({ override: true });

app.use(credentials);
app.use(cors(corsConfig));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
const PORT = process.env.PORT || 3000;

app.use("/api/auth", authRoutes);
app.use("/api/user", verifyJwt, nomadUserRoutes);
app.use("/api/company", companyRoutes);
app.use("/api/poc", pocRoutes);
app.use("/api/review", reviewRoutes);
app.use("/api/forms", formRoutes);
app.use("/api/job", jobRoutes);
app.use("/api/world-ranking", worldRankingRoutes);
app.use("/api/visa-support", visaSupportRoutes);
app.use("/api/visa-rules", visaRuleRoutes);
app.use("/api/visa-rules-v2", visaRuleV2Routes);
app.use("/api/consultation-support", consultationSupportRoutes);
app.use("/api/company-setup-support", compSetupSupportRoutes);
app.use("/api/activation-support", activationSupportRoutes);
app.use("/api/workation-support", workationSupportRoutes);
app.use("/api/overall-activation-support", overallActivationSupportRoutes);
app.use("/api/new-company-setup", newCompanySetupRoutes);
app.use("/api/consultation", consultationRoutes);
app.use("/api/workation", workationRoutes);
app.use("/api/become-contributor", becomeContributorRoutes);
app.use("/api/state-wise-weight", stateWiseWeightRoutes);
app.use("/api/state-wise-weight-v2", stateWiseWeightV2Routes);
app.use("/api/editor", editorRoutes);
app.use("/api/leads", leadsRoutes);
app.use("/api/special-access", specialAccessRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/admin/nomad-users", verifyAdminApiKey, adminNomadUserRoutes);
app.use(
  "/api/admin/verification-requests",
  verifyAdminApiKey,
  adminVerificationRoutes,
);
app.use(
  "/api/admin/verify-business-clicks",
  verifyAdminApiKey,
  adminVerifyClickRoutes,
);
app.use("/api/host-modules", hostModuleCatalogRoutes);
app.use("/api/admin/host-modules", verifyAdminApiKey, adminHostModuleCatalogRoutes);
app.use("/mcp", mcpRouter);


app.use("/api/news", newsRoutes);
app.use("/api/blogs", blogRoutes); // New Blog Route
app.use("/api/events", eventRoutes);
app.use("/api/places", placeRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/restaurant-reviews", restaurantReviewRoutes);
app.use("/api/restaurantreviews", restaurantReviewRoutes);
app.use("/api/restaurantpocs", restaurantPocRoutes);
app.use("/api/restaurant-pocs", restaurantPocRoutes);
app.use("/api/event-reviews", eventReviewRoutes);
app.use("/api/place-reviews", placeReviewRoutes);
app.use("/api/content-comments", contentCommentRoutes);
app.use("/api/content-shares", contentShareRoutes);

app.all("/*splat", (req, res) => {
  if (req.accepts("html")) {
    res.status(404).send("<h1>404 not found</h1>");
  } else if (req.accepts("json")) {
    return res.status(404).json({ message: "404 not found" });
  } else {
    res.type("text").status(404).send("404 not found");
  }
});

app.use((err, req, res, next) => {
  // Multer: file too large
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      message:
        "Some files are too large. Please keep images under the allowed size and try again.",
    });
  }

  // express.json() or express.urlencoded(): body too large
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      message:
        "The data you’re sending is too large. Please reduce the size and try again.",
    });
  }

  next(err);
});

app.use(errorHandler);

try {
  await connectDb(process.env.MONGO_URL);
  buildExistingIndexes().catch((error) => console.error("Index build error:", error?.message || error));

  app.listen(PORT, () => {
    console.log("connected");
    console.log(`Server is running on port ${PORT}`);
  });
} catch (error) {
  process.exit(1);
}
