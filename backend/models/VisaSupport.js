import mongoose from "mongoose";

const visaSupportSchema = new mongoose.Schema(
    {
        visaType: { type: String, trim: true, default: "" },
        fullName: { type: String, trim: true, required: true },
        nationality: { type: String, trim: true, default: "" },
        travellingCountry: { type: String, trim: true, default: "" },
        email: { type: String, trim: true, lowercase: true, required: true },
        contactCode: { type: String, trim: true, default: "" },
        contactNumber: { type: String, trim: true, required: true },
        travelDate: { type: Date, required: true },
        travellers: { type: Number, min: 1, max: 50, required: true },
        comments: { type: String, trim: true, default: "" },
        nomadUser: { type: mongoose.Schema.Types.ObjectId, ref: "NomadUser", index: true },
        clientRequestId: { type: String, trim: true, unique: true, sparse: true },
        caseRef: { type: String, trim: true, uppercase: true, index: true, sparse: true },
        caseStatus: { type: String, trim: true, default: "" },
        integrationStatus: {
            type: String,
            enum: ["", "pending", "synced", "failed"],
            default: "",
        },
        integrationError: { type: String, trim: true, default: "" },
    },
    { timestamps: true },
);

export default mongoose.model("VisaSupport", visaSupportSchema);
