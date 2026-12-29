import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  paginateListObjectsV2,
} from "@aws-sdk/client-s3";
import { config } from "dotenv";
import sharp from "sharp";

config();

// ✅ Add this here:
// console.log("AWS CONFIG:", {
//   region: process.env.PROJECT_AWS_REGION,
//   key: process.env.PROJECT_AWS_ACCESS_KEY ? "SET" : "MISSING",
//   secret: process.env.PROJECT_AWS_SECRET_KEY ? "SET" : "MISSING",
//   bucket: process.env.PROJECT_S3_BUCKET_NAME,
// });

const s3Client = new S3Client({
  region: process.env.PROJECT_AWS_REGION,
  credentials: {
    accessKeyId: process.env.PROJECT_AWS_ACCESS_KEY,
    secretAccessKey: process.env.PROJECT_AWS_SECRET_KEY,
  },
});

export async function uploadFileToS3(route, file, { createOnly = false } = {}) {
  try {
    const uploadParams = {
      Bucket: process.env.PROJECT_S3_BUCKET_NAME,
      Key: route,
      Body: file.buffer,
      ContentType: file.mimetype,
      ACL: "public-read",
      ...(createOnly && { IfNoneMatch: "*" }),
    };

    const command = new PutObjectCommand(uploadParams);
    await s3Client.send(command);
    const fileUrl = `https://${process.env.PROJECT_S3_BUCKET_NAME}.s3.${process.env.PROJECT_AWS_REGION}.amazonaws.com/${route}`;

    return {
      id: route,
      url: fileUrl,
    };
  } catch (error) {
    throw new Error(error, { cause: error });
  }
}

const WEBP_SOURCE_TYPES = new Set(["image/png", "image/jpeg", "image/jpg"]);

// For pictures shown on the site (listing logos and photos; news, blog, event and place
// pictures). Not for documents. Saves the original exactly as uploadFileToS3 does,
// then (for PNG/JPEG) a smaller WebP copy in a "webp" sub-folder next to it, and returns
// the copy's link with the original's id. The copy gets a unique name per upload: the
// original keeps its uploaded file name, so re-uploading "logo.png" replaces it at the
// same address, and a reused copy name could keep showing the old picture from browser
// caches. If the copy can't be made, or isn't smaller, the original link is returned,
// exactly as before.
export async function uploadImageWithWebpCopy(route, file, options) {
  const original = await uploadFileToS3(route, file, options);
  if (!WEBP_SOURCE_TYPES.has(file?.mimetype)) return original;

  try {
    const slash = route.lastIndexOf("/");
    const base = route.slice(slash + 1).replace(/\.[^.]+$/, "") || "image";
    const webpRoute = `${route.slice(0, slash)}/webp/${base}-${Date.now()}.webp`;
    // rotate() turns phone photos the right way up (from their orientation tag).
    const webp = await sharp(file.buffer)
      .rotate()
      .webp({ quality: 85, effort: 4, smartSubsample: true })
      .toBuffer();
    if (webp.length >= file.buffer.length) return original;

    const copy = await uploadFileToS3(webpRoute, {
      buffer: webp,
      mimetype: "image/webp",
    });
    return { id: original.id, url: copy.url };
  } catch (error) {
    console.error(`WebP copy failed for ${route}: ${error.message}`);
    return original;
  }
}

// Card-sized copy of a city/ranking picture: <folder>/card/<name>.webp next to the original.
// The website works out this address from the original's link (frontend
// src/utils/cardImageUrl.js), so nothing extra is stored in the database.
export const cardKeyOf = (key) => {
  const cut = key.lastIndexOf("/");
  return `${key.slice(0, cut)}/card/${key.slice(cut + 1).replace(/\.[^./]+$/, "")}.webp`;
};

const CARD_WIDTH = 1000;

// Saves the card copy for a picture just uploaded at `key`. Never throws: if it fails,
// the website simply shows the full-size picture instead.
export async function saveCardCopy(key, buffer) {
  try {
    let card = await sharp(buffer)
      .rotate()
      .resize({ width: CARD_WIDTH, withoutEnlargement: true })
      .webp({ quality: 85, effort: 4, smartSubsample: true })
      .toBuffer();
    if (card.length >= buffer.length && /\.webp$/i.test(key)) card = buffer;
    await uploadFileToS3(cardKeyOf(key), { buffer: card, mimetype: "image/webp" });
  } catch (error) {
    console.error(`Card copy failed for ${key}: ${error.message}`);
  }
}

export async function deleteFileFromS3ByUrl(fileUrl) {
  const urlObj = new URL(fileUrl);
  const key = decodeURIComponent(urlObj.pathname.slice(1));

  // Step 2: Prepare and send the delete command
  const deleteParams = {
    Bucket: process.env.PROJECT_S3_BUCKET_NAME,
    Key: key,
  };

  const command = new DeleteObjectCommand(deleteParams);
  await s3Client.send(command);

  return { success: true, message: "File deleted successfully" };
}

export async function listS3FolderObjects(prefix) {
  const objects = [];
  const pages = paginateListObjectsV2(
    { client: s3Client },
    { Bucket: process.env.PROJECT_S3_BUCKET_NAME, Prefix: prefix, Delimiter: "/" },
  );
  for await (const page of pages) objects.push(...(page.Contents || []));
  return objects;
}

export async function deleteFileFromS3ByKey(key, etag) {
  try {
    if (!key) return { success: false, message: "Key is required" };
    const deleteParams = {
      Bucket: process.env.PROJECT_S3_BUCKET_NAME,
      Key: key,
      ...(etag && { IfMatch: etag }),
    };

    const command = new DeleteObjectCommand(deleteParams);
    await s3Client.send(command);

    return { success: true, message: "File deleted successfully" };
  } catch (error) {
    console.error("S3 Deletion Error:", error);
    return { success: false, message: error.message };
  }
}
