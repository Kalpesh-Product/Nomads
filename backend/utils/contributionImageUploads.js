import { uploadImageWithWebpCopy } from "../config/s3Config.js";

const sanitizeS3PathSegment = (value, fallback = "untitled") => {
  const cleaned = String(value || "")
    .replace(/[/\\?%*:|"<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || fallback;
};

const sanitizeFileName = (value, fallback = "image") => {
  const cleaned = String(value || "")
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/\s+/g, "_")
    .trim();

  return cleaned || fallback;
};

export const parseContributionSections = (sections) => {
  if (Array.isArray(sections)) return sections;

  if (typeof sections !== "string") return [];

  try {
    const parsed = JSON.parse(sections);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const buildContributionPayloadWithUploads = async ({
  body = {},
  files = [],
  folderType,
  title,
}) => {
  const payload = {
    ...body,
    sections: parseContributionSections(body.sections),
  };
  const uploadFiles = Array.isArray(files) ? files : [];

  if (!uploadFiles.length) return payload;

  const destinationFolder = sanitizeS3PathSegment(payload.destination, "Destination");
  const contentFolder = sanitizeS3PathSegment(title || payload.mainTitle, "Content");
  const baseFolder = `nomads/${folderType}/${destinationFolder}/${contentFolder}`;
  const mainImageFile = uploadFiles.find((file) => file.fieldname === "mainImageFile");

  if (mainImageFile) {
    // Always the item's own folder: the old picture may be on another website, or be a
    // WebP copy, so its address is never reused.
    const key = `${baseFolder}/Main Image/${sanitizeFileName(mainImageFile.originalname)}`;
    const uploaded = await uploadImageWithWebpCopy(key, mainImageFile);
    payload.mainImage = uploaded.url;
  }

  const sectionImageUploads = uploadFiles
    .map((file) => {
      const match = file.fieldname.match(/^sectionImageFiles\[(\d+)\]$/);
      return match ? { index: Number(match[1]), file } : null;
    })
    .filter(Boolean);

  await Promise.all(
    sectionImageUploads.map(async ({ index, file }) => {
      if (!payload.sections[index]) {
        payload.sections[index] = { title: "", content: "", image: "" };
      }

      const key = `${baseFolder}/Section ${index + 1} Image/${sanitizeFileName(file.originalname)}`;
      const uploaded = await uploadImageWithWebpCopy(key, file);

      payload.sections[index] = {
        ...payload.sections[index],
        image: uploaded.url,
      };
    }),
  );

  return payload;
};
