import ArticleComments from "../components/ArticleComments";
import CharacterLimitedField from "../components/CharacterLimitedField";
import PlaceLocation, { PlaceAddress } from "../components/PlaceLocation";
import CategorySelect from "../components/CategorySelect";
import eventCategories from "../constants/eventCategories";
import placeCategories from "../constants/placeCategories";
import contributionFieldLimits from "../constants/contributionFieldLimits";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi";
import Swal from "sweetalert2";
import TextField from "@mui/material/TextField";
import { CalendarDays } from "lucide-react";
import useAuth from "../hooks/useAuth";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import humanDate from "../utils/humanDate";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";
import { contributionRefreshOptions } from "../constants/contributionRefresh";

const inputClassName =
  "min-h-[42px] w-full rounded-md border border-black/10 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100";
const labelClassName = "mb-2 block text-xs font-semibold text-slate-600";

const contributionPreviewConfig = {
  blog: {
    label: "Blog",
    labelPlural: "Blog Contributions",
    dashboardPath: "/contributions/blog",
    myEndpoint: "/blogs/my",
    queryKey: "myBlogContributions",
    updateSuccessTitle: "Blog Updated",
    updateSuccessMessage: "Blog updated successfully.",
    errorMessage: "Could not update this blog. Please check the details and try again.",
    submitButtonLabel: "Publish Blog",
    previewType: "article",
    commentKind: "blog",
  },
  news: {
    label: "News",
    labelPlural: "News Contributions",
    dashboardPath: "/contributions/news",
    myEndpoint: "/news/my",
    queryKey: "myNewsContributions",
    updateSuccessTitle: "News Updated",
    updateSuccessMessage: "News updated successfully.",
    errorMessage: "Could not update this news item. Please check the details and try again.",
    submitButtonLabel: "Publish News",
    previewType: "article",
    commentKind: "news",
  },
  event: {
    label: "Event",
    labelPlural: "Event Contributions",
    dashboardPath: "/contributions/event",
    myEndpoint: "/events/my",
    queryKey: "myEventContributions",
    updateSuccessTitle: "Event Updated",
    updateSuccessMessage: "Event updated successfully.",
    errorMessage: "Could not update this event. Please check the details and try again.",
    submitButtonLabel: "Publish Event",
    previewType: "destination",
    formType: "event",
  },
  places: {
    label: "Place",
    labelPlural: "Place Contributions",
    dashboardPath: "/contributions/places",
    myEndpoint: "/places/my",
    queryKey: "myPlaceContributions",
    updateSuccessTitle: "Place Updated",
    updateSuccessMessage: "Place updated successfully.",
    errorMessage: "Could not update this place. Please check the details and try again.",
    submitButtonLabel: "Publish Place",
    previewType: "destination",
    formType: "place",
  },
};

const emptySection = () => ({
  title: "",
  image: "",
  imageFile: null,
  content: "",
});

const toDateInputValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
};

const getSourceName = (source) =>
  typeof source === "object" ? source?.name || "" : source || "";

const buildFormState = (item = {}) => ({
  destination: item.destination || "",
  link: item.link || item.blogType || "",
  mainTitle: item.mainTitle || "",
  mainImage: item.mainImage || item.image || "",
  mainImageFile: null,
  author: item.author || "",
  source: getSourceName(item.source),
  date: toDateInputValue(item.date),
  mainContent: item.mainContent || "",
  eventName: item.eventName || item.title || "",
  shortDescription: item.shortDescription || item.description || "",
  placeName: item.placeName || item.title || "",
  address: item.address || item.location || "",
  googleMapsLink: item.googleMapsLink || "",
  rating: String(item.rating ?? ""),
  latitude: item.latitude ?? "",
  longitude: item.longitude ?? "",
  placeType: item.placeType || item.type || "",
  category: item.category || "",
  month: item.month || "",
  venue: item.venue || "",
  eventType: item.eventType || item.type || "",
  sections:
    Array.isArray(item.sections) && item.sections.length > 0
      ? item.sections.map((section) => ({
          title: section.title || "",
          image: section.image || "",
          imageFile: null,
          content: section.content || "",
        }))
      : [emptySection()],
});

const hasFormChanges = (current, initial) => {
  const hasChangedField = (values, initialValues) =>
    Object.keys(initialValues).some((key) => values[key] !== initialValues[key]);

  if (hasChangedField(current, initial)) return true;
  if (current.sections.length !== initial.sections.length) return true;

  return current.sections.some((section, index) =>
    hasChangedField(section, initial.sections[index]),
  );
};

const Field = ({ label, children }) => (
  <div>
    <label className={labelClassName}>{label}</label>
    {children}
  </div>
);

const BlogImageFileInput = ({
  id,
  label,
  file,
  existingUrl,
  onChange,
  onClear,
  required = false,
}) => (
  <div className="mt-3 rounded-xl border border-black/10 bg-white/70 p-3">
    <label className={labelClassName} htmlFor={id}>
      {label}{required ? <span className="text-red-500"> *</span> : null}
    </label>
    <div className="contribution-upload flex min-h-[42px] items-center gap-3 rounded-md border border-black/10 bg-white px-3 py-2 text-sm transition focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100">
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(event) => onChange(event.target.files?.[0] || null)}
      />
      <label
        htmlFor={id}
        className="shrink-0 cursor-pointer rounded-md bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
      >
        Choose image
      </label>
      <span className="min-w-0 flex-1 truncate text-slate-600">
        {file?.name || (existingUrl ? "Keeping current image" : "No file selected")}
      </span>
      {file ? (
        <button
          type="button"
          onClick={onClear}
          className="shrink-0 text-xs font-semibold text-red-500 hover:text-red-600"
        >
          Remove
        </button>
      ) : null}
    </div>
  </div>
);

const FloatingImage = ({ src, alt, side = "right" }) => {
  if (!src) return null;

  const floatClasses =
    side === "left" ? "md:float-left md:mr-8" : "md:float-right md:ml-8";

  return (
    <div
      className={`mb-5 h-auto w-full overflow-hidden rounded-xl md:mb-3 md:w-[38%] lg:w-[36%] ${floatClasses}`}
    >
      <img src={src} alt={alt} className="block h-auto w-full" />
    </div>
  );
};

const EditableFloatingImage = ({ src, file, alt, side = "right" }) => {
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return <FloatingImage src={previewUrl || src} alt={alt} side={side} />;
};

const EditableImage = ({ src, file, alt }) => {
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const imageSrc = previewUrl || src;
  if (!imageSrc) return null;

  return <img src={imageSrc} alt={alt} className="h-full w-full object-cover" />;
};

const canEditContribution = (item = {}, config = {}) => {
  if (item.deletedAt || item.status === "deleted") return false;
  if (item.isDraft && ["Blog", "News", "Event", "Place"].includes(config.label)) {
    return true;
  }

  const status = (item.status || "pending").toLowerCase();
  return !item.isDraft && ["approved", "rejected"].includes(status);
};

const PreviewHeader = ({ config, item, onEdit, onDelete, isDeleting }) => {
  const canEdit = canEditContribution(item, config);
  const status = String(item.status || "pending").toLowerCase();
  const isPending = status === "pending" && !item.isDraft;
  const rejectionReason = String(item.rejectionReason || "").trim();
  const previewDetails = (
    <div>
      <h1 className="text-sm font-semibold text-black/50">
        {config.label} Preview
      </h1>
      <p className="text-xs font-medium capitalize text-slate-500">
        Status: {item.status || "pending"}
      </p>
    </div>
  );

  return (
    <div className="mb-5">
      {!isPending && <div className="flex items-center justify-between gap-4">
        {previewDetails}
        {canEdit ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <HiOutlineTrash size={16} />
                {isDeleting ? "Deleting..." : "Delete"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onEdit}
              disabled={isDeleting}
              className="inline-flex items-center gap-2 rounded-full bg-primary-blue px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <HiOutlinePencil size={16} />
              Edit
            </button>
          </div>
        ) : null}
      </div>}

      {isPending ? (
        <div className="contribution-status-banner flex items-center justify-between gap-4 rounded-xl border border-yellow-200 bg-yellow-100 px-4 py-5 text-sm text-yellow-700">
          <p>
            This {config.label.toLowerCase()} is currently under review.
          </p>
          <p className="shrink-0 text-right text-sm font-semibold capitalize text-black/50">
            Status: {item.status || "pending"}
          </p>
        </div>
      ) : null}

      {status === "rejected" && rejectionReason ? (
        <div className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <p className="font-semibold">Rejection reason</p>
          <p className="mt-1 whitespace-pre-line">{rejectionReason}</p>
        </div>
      ) : null}
    </div>
  );
};

const ArticlePreview = ({ item, config, onEdit, onDelete, isDeleting }) => {
  let sectionImageIndex = 0;
  const title = item.mainTitle || `Untitled ${config.label}`;
  const articleId = item._id || item.id;
  const showComments = config.commentKind && articleId && !item.isDraft &&
    !item.deletedAt && String(item.status).toLowerCase() === "approved";
  const sections = (item.sections || []).map((section) => {
    if (!section.image) return { ...section, imageSide: null };
    const imageSide = sectionImageIndex % 2 === 0 ? "left" : "right";
    sectionImageIndex += 1;
    return { ...section, imageSide };
  });

  return (
    <div
      data-contribution-draft={item.isDraft ? "" : undefined}
      className="contribution-content mx-auto w-full max-w-[80rem] lg:max-w-none px-4 pb-10 pt-4 md:px-8 lg:px-8"
    >
      <PreviewHeader config={config} item={item} onEdit={onEdit} onDelete={onDelete} isDeleting={isDeleting} />

      <div className="flex flex-col gap-8">
        <section className="clear-both flow-root">
          <h2 className="mb-8 text-title font-bold leading-normal max-sm:text-[28px]">{title}</h2>
          <FloatingImage src={item.mainImage} alt={title} />
          <p className="whitespace-pre-line leading-relaxed max-sm:text-[14px]">
            {String(item.mainContent || "").trimStart()}
          </p>
        </section>

        {sections.length > 0 ? (
          <>
            <hr />
            <section className="flex flex-col gap-8">
              {sections.map((section, index) => (
                <article
                  key={`${section.title || "section"}-${index}`}
                  className="clear-both flow-root"
                >
                  {section.title ? (
                    <h3 className="mb-4 text-card-title font-bold leading-[1.2] max-sm:text-[20px] md:leading-[1.35]">
                      {section.title}
                    </h3>
                  ) : null}
                  <FloatingImage
                    src={section.image}
                    alt={section.title || `Section ${index + 1}`}
                    side={section.imageSide}
                  />
                  {section.content ? (
                    <p className="whitespace-pre-line leading-relaxed max-sm:text-[14px]">
                      {String(section.content || "").trimStart()}
                    </p>
                  ) : null}
                </article>
              ))}
            </section>
          </>
        ) : null}

        <hr />
        <footer className="flex w-full flex-col items-center gap-2 text-center text-sm md:flex-row md:items-center md:justify-between md:gap-4 md:text-left md:text-base">
          <p className="w-full break-words md:w-auto">{item.author || ""}</p>
          <p className="w-full break-words md:w-auto">
            {humanDate(item.date || item.updatedAt)}
          </p>
          <p className="w-full break-words md:w-auto md:text-right">
            {getSourceName(item.source) || "Source"}
          </p>
        </footer>
        {showComments ? (
          <ArticleComments
            key={`${config.commentKind}-${articleId}`}
            articleId={articleId}
            kind={config.commentKind}
            repliesOnly
            hideWhenEmpty
          />
        ) : null}
      </div>
    </div>
  );
};

const DestinationPreview = ({ item, config, onEdit, onDelete, isDeleting }) => {
  const isEvent = config.formType === "event";
  const title = isEvent
    ? item.eventName || item.title || "Untitled Event"
    : item.placeName || item.title || "Untitled Place";
  const description = item.shortDescription || item.description || "";
  const image = item.mainImage || item.image;
  const primaryMeta = isEvent ? item.category : item.category || item.placeType;
  const centerMeta = isEvent ? item.month : item.rating || item.month;
  const rightMeta = item.venue;

  return (
    <div
      data-contribution-draft={item.isDraft ? "" : undefined}
      className="contribution-content mx-auto w-full max-w-[80rem] lg:max-w-none px-4 pb-10 pt-4 md:px-8 lg:px-8"
    >
      <PreviewHeader config={config} item={item} onEdit={onEdit} onDelete={onDelete} isDeleting={isDeleting} />

      <section className="mt-4">
        <h2 className="text-title font-bold leading-normal">{title}</h2>
        {!isEvent && <PlaceAddress address={item.address || item.location} />}
        {isEvent && item.month ? (
          <p className="mt-2 flex items-center gap-2 text-base font-medium text-black">
            <CalendarDays size={17} />
            {item.month}
          </p>
        ) : null}

        {image ? (
          <div className="contribution-banner-image mt-6 aspect-[3.3/1] w-full overflow-hidden rounded-xl bg-slate-100">
            <img src={image} alt={title} className="h-full w-full object-cover" />
          </div>
        ) : null}

        <div className="mt-6 grid gap-4 text-base font-bold text-black md:grid-cols-3">
          <p>{primaryMeta || ""}</p>
          <p className="md:text-center">{centerMeta || ""}</p>
          <p className="md:text-right">{rightMeta || ""}</p>
        </div>

        <hr className="my-6" />

        {description ? (
          <p className="whitespace-pre-line leading-relaxed">
            {String(description).trimStart()}
          </p>
        ) : null}

        {!isEvent && <PlaceLocation item={item} />}

        {isEvent && item.link ? (
          <a
            href={item.link}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex text-sm font-semibold text-primary-blue"
          >
            Open event link
          </a>
        ) : null}
      </section>
    </div>
  );
};

const EditActions = ({
  config,
  isSaving,
  hasChanges,
  canSubmit,
  onCancel,
  onSubmit,
  deleteAction,
}) => (
  <div className="contribution-edit-actions sticky top-0 z-30 -mx-4 mb-6 flex flex-col gap-3 border-b border-black/10 bg-[#fffef2]/95 px-4 pb-5 pt-2 backdrop-blur sm:flex-row sm:items-center sm:justify-between md:-mx-8 md:px-8 lg:-mx-8">
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-blue">
        Editing {config.label}
      </p>
      <h1 className="mt-1 text-lg font-semibold text-slate-900">
        Update public-facing content
      </h1>
      {!hasChanges ? (
        <p className="mt-1 text-xs text-slate-500">
          {canSubmit
            ? "You can publish this draft without making changes."
            : `Make a change to enable Save Draft and ${config.submitButtonLabel}.`}
        </p>
      ) : null}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      {deleteAction}
      <button
        type="button"
        onClick={onCancel}
        disabled={isSaving}
        className="rounded-full border border-black/10 bg-white px-5 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={() => onSubmit(true)}
        disabled={isSaving || !hasChanges}
        title={!hasChanges ? "Make a change before saving a draft" : undefined}
        className="rounded-full border border-sky-100 bg-sky-50 px-5 py-2 text-sm font-semibold text-primary-blue transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        Save Draft
      </button>
      <button
        type="button"
        onClick={() => onSubmit(false)}
        disabled={isSaving || !canSubmit}
        title={!canSubmit ? "Make a change before submitting" : undefined}
        className="rounded-full bg-primary-blue px-5 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {config.submitButtonLabel}
      </button>
    </div>
  </div>
);

const editTitleClassName =
  "w-full rounded-lg border border-transparent bg-white/70 px-3 py-2 text-title font-bold leading-normal outline-none transition focus:border-sky-300 focus:bg-white focus:ring-2 focus:ring-sky-100";
const editTextAreaClassName =
  "w-full resize-y rounded-lg border border-transparent bg-white/70 px-3 py-2 leading-relaxed outline-none transition focus:border-sky-300 focus:bg-white focus:ring-2 focus:ring-sky-100";
const ArticleEditField = ({ maxLength, slotProps, ...props }) => (
  <CharacterLimitedField
    as={TextField}
    fullWidth
    variant="standard"
    size="small"
    {...props}
    maxLength={maxLength}
    slotProps={{ ...slotProps, htmlInput: { ...slotProps?.htmlInput, maxLength } }}
  />
);

const ArticleFields = ({ formValues, updateFormField }) => (
  <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
    <Field label="Author">
      <input
        className={inputClassName}
        value={formValues.author}
        onChange={(event) => updateFormField("author", event.target.value)}
        placeholder="Author"
      />
    </Field>
    <Field label="Source (optional)">
      <CharacterLimitedField
        maxLength={contributionFieldLimits.source}
        className={inputClassName}
        value={formValues.source}
        onChange={(event) => updateFormField("source", event.target.value)}
        placeholder="Source (optional)"
      />
    </Field>
    <Field label="Date">
      <input
        className={inputClassName}
        type="date"
        value={formValues.date}
        onChange={(event) => updateFormField("date", event.target.value)}
      />
    </Field>
    <Field label="Status">
      <input className={inputClassName} value="Pending review after save" readOnly />
    </Field>
  </div>
);

const metadataFieldLimits = {
  ...contributionFieldLimits,
  eventType: contributionFieldLimits.type,
  placeType: contributionFieldLimits.type,
  latitude: contributionFieldLimits.coordinate,
  longitude: contributionFieldLimits.coordinate,
};

const EventFields = ({ formValues, updateFormField }) => (
  <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
    {[
      ["Category", "category"],
      ["Month", "month"],
      ["Venue", "venue"],
      ["Type", "eventType"],
    ].map(([label, field]) => (
      <Field key={field} label={label}>
        <CharacterLimitedField
          maxLength={metadataFieldLimits[field]}
          className={inputClassName}
          value={formValues[field]}
          onChange={(event) => updateFormField(field, event.target.value)}
          placeholder={label}
        />
      </Field>
    ))}
  </div>
);

const PlaceFields = ({ formValues, updateFormField }) => (
  <>
    <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
      {[
        ["Address", "address"],
        ["Google Maps Link", "googleMapsLink"],
        ["Rating", "rating"],
        ["Type", "placeType"],
      ].map(([label, field]) => (
        <Field key={field} label={label}>
          <CharacterLimitedField
            maxLength={metadataFieldLimits[field]}
            className={inputClassName}
            value={formValues[field]}
            onChange={(event) => updateFormField(field, event.target.value)}
            placeholder={label}
          />
        </Field>
      ))}
    </div>

    <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
      {[
        ["Category", "category"],
        ["Month", "month"],
        ["Venue", "venue"],
        ["Latitude", "latitude"],
        ["Longitude", "longitude"],
      ].map(([label, field]) => (
        <Field key={field} label={label}>
          <CharacterLimitedField
            maxLength={metadataFieldLimits[field]}
            className={inputClassName}
            value={formValues[field]}
            onChange={(event) => updateFormField(field, event.target.value)}
            placeholder={label}
          />
        </Field>
      ))}
    </div>
  </>
);

const ContributionEditForm = ({ item, config, onCancel, onDelete, isDeleting = false }) => {
  const isRepublish =
    !item.isDraft &&
    ["approved", "rejected"].includes(String(item.status || "").toLowerCase());
  const isDraft = Boolean(item.isDraft);
  const editConfig = {
    ...config,
    submitButtonLabel: isRepublish
      ? `Re-publish ${config.label}`
      : `Publish ${config.label}`,
  };
  const contentName = config.label === "News" ? "news item" : config.label.toLowerCase();
  const axiosPrivate = useAxiosPrivate();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [initialFormValues] = useState(() => buildFormState(item));
  const [formValues, setFormValues] = useState(initialFormValues);
  const hasChanges = useMemo(
    () => hasFormChanges(formValues, initialFormValues),
    [formValues, initialFormValues],
  );
  const canSubmit = hasChanges || isDraft;
  const itemId = item._id || item.id;
  const isEventForm = config.formType === "event";
  const isPlaceForm = config.formType === "place";
  const isImageUploadContribution = ["blog", "news", "event", "place"].includes(
    config.label.toLowerCase(),
  );
  const isArticleUploadContribution = ["blog", "news"].includes(
    config.label.toLowerCase(),
  );
  const showSections = !isEventForm && !isPlaceForm;

  const updateContributionMutation = useMutation({
    mutationFn: async ({ payload }) =>
      axiosPrivate.patch(`${config.myEndpoint}/${itemId}`, payload),
    onSuccess: async (_response, variables) => {
      await queryClient.invalidateQueries({ queryKey: [config.queryKey] });
      navigate(config.dashboardPath, { replace: true });
      const savedAsDraft = Boolean(variables?.isDraft);
      showSuccessAlert(
        savedAsDraft
          ? `${config.label} draft saved successfully.`
          : `${config.label} published successfully. Our team will review it and update the status.`,
        {
          title: savedAsDraft
            ? `${config.label} Draft Saved`
            : `${config.label} Published`,
          timer: savedAsDraft ? 2500 : 4000,
        },
      );
    },
    onError: (error) => {
      showErrorAlert(error?.response?.data?.message || config.errorMessage);
    },
  });

  const updateFormField = (field, value) => {
    setFormValues((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const updateSection = (index, field, value) => {
    setFormValues((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, [field]: value } : section,
      ),
    }));
  };

  const updateBlogImageFile = (field, file) => {
    setFormValues((current) => ({
      ...current,
      [`${field}File`]: file,
    }));
  };

  const updateSectionImageFile = (index, file) => {
    setFormValues((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, imageFile: file } : section,
      ),
    }));
  };

  const removeSection = (index) => {
    setFormValues((current) => ({
      ...current,
      sections:
        current.sections.length > 1
          ? current.sections.filter((_, sectionIndex) => sectionIndex !== index)
          : current.sections,
    }));
  };

  const confirmSubmission = async (isDraft) => {
    const republishOptions = !isDraft && isRepublish;
    const result = await Swal.fire({
      icon: isDraft ? "info" : republishOptions ? "warning" : "question",
      title: isDraft
        ? `Save this ${contentName} as a draft?`
        : republishOptions
          ? `Re-publish this ${contentName}?`
          : `Submit this ${contentName} for review?`,
      html: isDraft
        ? `<p>Your ${contentName} will be saved as a draft${item.isDraft ? "" : " and removed from public view"}.</p>
          <p>It will not be published until you submit it for review again.</p>`
        : republishOptions
          ? `<p>Your current changes will replace the saved version of this ${contentName}.</p>
            <p>The previous version cannot be restored. Your ${contentName} will be reviewed and, once approved, published live.</p>`
          : `<p>Your ${contentName} will be submitted for review.</p>
            <p>Once approved, it will be published live.</p>`,
      ...(republishOptions
        ? {
            input: "checkbox",
            inputValue: 0,
            inputPlaceholder: "I understand and accept these changes",
            inputValidator: (value) => !value && "Please accept before re-publishing.",
            didOpen: () => {
              const checkbox = Swal.getInput();
              const confirmButton = Swal.getConfirmButton();
              confirmButton.disabled = true;
              checkbox.addEventListener("change", () => {
                confirmButton.disabled = !checkbox.checked;
              });
            },
          }
        : {}),
      showCancelButton: true,
      confirmButtonText: isDraft
        ? "Save as Draft"
        : republishOptions
          ? `Re-publish ${config.label}`
          : "Submit for Review",
      cancelButtonText: "Keep Editing",
      confirmButtonColor: "#49a3dd",
      focusCancel: true,
      heightAuto: false,
      customClass: {
        container: "swal2-container--republish",
        popup: "swal2-popup--rounded swal2-popup--republish",
        title: "swal2-title--serif",
        htmlContainer: "swal2-republish-message",
        confirmButton: "swal2-button--pill swal2-button--republish",
        cancelButton: "swal2-button--pill swal2-button--republish",
      },
    });

    return result.isConfirmed;
  };

  const handleSubmit = async (isDraft) => {
    if (!canSubmit) return;

    if (!formValues.mainImageFile && !formValues.mainImage.trim()) {
      showErrorAlert("Main image is required.");
      return;
    }

    const cleanedSections = formValues.sections
      .map((section) => ({
        title: section.title.trim(),
        image: section.image.trim(),
        content: section.content.trim(),
      }))
      .filter((section) => section.title || section.image || section.content);

    if (isEventForm) {
      if (!formValues.eventName.trim()) {
        showErrorAlert("Event name is required.");
        return;
      }

      if (!formValues.shortDescription.trim()) {
        showErrorAlert("Short description is required.");
        return;
      }

      if (!(await confirmSubmission(isDraft))) return;

      const payload = {
        eventName: formValues.eventName.trim(),
        shortDescription: formValues.shortDescription.trim(),
        mainImage: formValues.mainImage.trim(),
        destination: formValues.destination,
        link: formValues.link.trim(),
        category: formValues.category.trim(),
        month: formValues.month.trim(),
        venue: formValues.venue.trim(),
        eventType: formValues.eventType.trim(),
        sections: [],
        isDraft,
      };

      if (isImageUploadContribution) {
        const formData = new FormData();

        Object.entries(payload).forEach(([key, value]) => {
          if (key === "sections") {
            formData.append(key, JSON.stringify(value));
            return;
          }

          formData.append(key, value ?? "");
        });

        if (formValues.mainImageFile) {
          formData.append("mainImageFile", formValues.mainImageFile);
        }

        updateContributionMutation.mutate({ payload: formData, isDraft });
        return;
      }

      updateContributionMutation.mutate({ payload, isDraft });
      return;
    }

    if (isPlaceForm) {
      if (!formValues.placeName.trim()) {
        showErrorAlert("Place name is required.");
        return;
      }

      if (!formValues.shortDescription.trim()) {
        showErrorAlert("Short description is required.");
        return;
      }

      if (!(await confirmSubmission(isDraft))) return;

      const payload = {
        placeName: formValues.placeName.trim(),
        shortDescription: formValues.shortDescription.trim(),
        mainImage: formValues.mainImage.trim(),
        destination: formValues.destination,
        link: formValues.link.trim(),
        address: formValues.address.trim(),
        googleMapsLink: formValues.googleMapsLink.trim(),
        rating: formValues.rating.trim(),
        category: formValues.category.trim(),
        month: formValues.month.trim(),
        venue: formValues.venue.trim(),
        latitude: formValues.latitude,
        longitude: formValues.longitude,
        placeType: formValues.placeType.trim(),
        sections: [],
        isDraft,
      };

      if (isImageUploadContribution) {
        const formData = new FormData();

        Object.entries(payload).forEach(([key, value]) => {
          if (key === "sections") {
            formData.append(key, JSON.stringify(value));
            return;
          }

          formData.append(key, value ?? "");
        });

        if (formValues.mainImageFile) {
          formData.append("mainImageFile", formValues.mainImageFile);
        }

        updateContributionMutation.mutate({ payload: formData, isDraft });
        return;
      }

      updateContributionMutation.mutate({ payload, isDraft });
      return;
    }

    if (!formValues.mainTitle.trim()) {
      showErrorAlert("Main title is required.");
      return;
    }

    if (!formValues.mainContent.trim()) {
      showErrorAlert("Main content is required.");
      return;
    }

    if (!(await confirmSubmission(isDraft))) return;

    const payload = {
      mainTitle: formValues.mainTitle.trim(),
      mainImage: formValues.mainImage.trim(),
      mainContent: formValues.mainContent.trim(),
      author: formValues.author.trim(),
      date: formValues.date ? new Date(formValues.date).toISOString() : null,
      destination: formValues.destination,
      blogType: config.label === "Blog" ? "" : formValues.link.trim(),
      link: config.label === "Blog" ? "" : formValues.link.trim(),
      source: formValues.source.trim(),
      sections: cleanedSections,
      isDraft,
    };

    if (isArticleUploadContribution) {
      const formData = new FormData();

      Object.entries(payload).forEach(([key, value]) => {
        if (key === "sections") {
          formData.append(key, JSON.stringify(value));
          return;
        }

        formData.append(key, value ?? "");
      });

      if (formValues.mainImageFile) {
        formData.append("mainImageFile", formValues.mainImageFile);
      }

      formValues.sections.forEach((section, index) => {
        if (section.imageFile) {
          formData.append(`sectionImageFiles[${index}]`, section.imageFile);
        }
      });

      updateContributionMutation.mutate({ payload: formData, isDraft });
      return;
    }

    updateContributionMutation.mutate({ payload, isDraft });
  };

  const isSaving = updateContributionMutation.isPending || isDeleting;

  if (showSections) {
    return (
      <ArticleInlineEdit
        config={editConfig}
        isDraft={isDraft}
        deleteAction={onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-5 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <HiOutlineTrash size={16} />
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        ) : null}
        formValues={formValues}
        updateFormField={updateFormField}
        updateSection={updateSection}
        updateBlogImageFile={updateBlogImageFile}
        updateSectionImageFile={updateSectionImageFile}
        removeSection={removeSection}
        addSection={() =>
          setFormValues((current) => ({
            ...current,
            sections: [...current.sections, emptySection()],
          }))
        }
        handleSubmit={handleSubmit}
        isSaving={isSaving}
        hasChanges={hasChanges}
        canSubmit={canSubmit}
        onCancel={onCancel}
      />
    );
  }

  return (
    <DestinationInlineEdit
      config={editConfig}
      isDraft={isDraft}
      formValues={formValues}
      updateFormField={updateFormField}
      updateBlogImageFile={updateBlogImageFile}
      handleSubmit={handleSubmit}
      isSaving={isSaving}
      hasChanges={hasChanges}
      canSubmit={canSubmit}
      onCancel={onCancel}
    />
  );
};

const ArticleInlineEdit = ({
  config,
  isDraft,
  deleteAction,
  formValues,
  updateFormField,
  updateSection,
  updateBlogImageFile,
  updateSectionImageFile,
  removeSection,
  addSection,
  handleSubmit,
  isSaving,
  hasChanges,
  canSubmit,
  onCancel,
}) => {
  const supportsArticleImageUploads = ["blog", "news"].includes(
    config.label.toLowerCase(),
  );
  let sectionImageIndex = 0;
  const sections = formValues.sections.map((section) => {
    if (!section.image) return { ...section, imageSide: null };
    const imageSide = sectionImageIndex % 2 === 0 ? "left" : "right";
    sectionImageIndex += 1;
    return { ...section, imageSide };
  });

  return (
    <main
      data-contribution-draft={isDraft ? "" : undefined}
      className="contribution-content mx-auto w-full max-w-[80rem] lg:max-w-none px-4 pb-10 pt-4 md:px-8 lg:px-8"
    >
      <EditActions
        deleteAction={deleteAction}
        config={config}
        isSaving={isSaving}
        hasChanges={hasChanges}
        canSubmit={canSubmit}
        onCancel={onCancel}
        onSubmit={handleSubmit}
      />

      <div className="flex flex-col gap-8">
        <section className="clear-both flow-root">
          <ArticleEditField
            maxLength={contributionFieldLimits.mainTitle}
            value={formValues.mainTitle}
            onChange={(event) => updateFormField("mainTitle", event.target.value)}
            label="Main title"
          />

          <div className="mt-6">
            <EditableFloatingImage
              src={formValues.mainImage}
              file={formValues.mainImageFile}
              alt={formValues.mainTitle}
            />
            {supportsArticleImageUploads ? (
              <BlogImageFileInput
                id="edit-blog-main-image"
                label="Main Image"
                required
                file={formValues.mainImageFile}
                existingUrl={formValues.mainImage}
                onChange={(file) => updateBlogImageFile("mainImage", file)}
                onClear={() => updateBlogImageFile("mainImage", null)}
              />
            ) : (
              <ArticleEditField
                maxLength={contributionFieldLimits.mainImage}
                className="mt-3"
                value={formValues.mainImage}
                onChange={(event) => updateFormField("mainImage", event.target.value)}
                label="Main image URL"
                required
              />
            )}
          </div>

          <ArticleEditField
            multiline
            minRows={8}
            maxLength={contributionFieldLimits.mainContent}
            className="mt-5"
            value={formValues.mainContent}
            onChange={(event) => updateFormField("mainContent", event.target.value)}
            label="Main content"
          />
        </section>

        <hr />

        <section className="flex flex-col gap-8">
          {sections.map((section, index) => (
            <article key={index} className="clear-both flow-root rounded-xl bg-white/50 p-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  Section {index + 1}
                </p>
                {formValues.sections.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => removeSection(index)}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-red-500 transition hover:bg-red-50"
                  >
                    <HiOutlineTrash size={14} />
                    Remove
                  </button>
                ) : null}
              </div>

              <ArticleEditField
                maxLength={contributionFieldLimits.sectionTitle}
                className="mb-4"
                value={section.title}
                onChange={(event) => updateSection(index, "title", event.target.value)}
                label="Section title"
              />
              <EditableFloatingImage
                src={section.image}
                file={section.imageFile}
                alt={section.title || `Section ${index + 1}`}
                side={section.imageSide}
              />
              {supportsArticleImageUploads ? (
                <BlogImageFileInput
                  id={`edit-blog-section-image-${index}`}
                  label={`Section ${index + 1} Image (optional)`}
                  file={section.imageFile}
                  existingUrl={section.image}
                  onChange={(file) => updateSectionImageFile(index, file)}
                  onClear={() => updateSectionImageFile(index, null)}
                />
              ) : (
                <ArticleEditField
                  maxLength={contributionFieldLimits.sectionImage}
                  className="mt-3"
                  value={section.image}
                  onChange={(event) => updateSection(index, "image", event.target.value)}
                  label="Section image URL (optional)"
                />
              )}
              <ArticleEditField
                multiline
                minRows={6}
                maxLength={contributionFieldLimits.sectionContent}
                className="mt-4"
                value={section.content}
                onChange={(event) => updateSection(index, "content", event.target.value)}
                label="Section content"
              />
            </article>
          ))}

          <button
            type="button"
            onClick={addSection}
            className="inline-flex w-fit items-center gap-1 rounded-full border border-sky-100 bg-sky-50 px-4 py-2 text-sm font-semibold text-primary-blue transition hover:bg-sky-100"
          >
            <HiOutlinePlus size={16} />
            Add Section
          </button>
        </section>

        <hr />
        <footer className="grid w-full items-start gap-4 md:grid-cols-3">
          <TextField
            label="Author"
            fullWidth
            variant="standard"
            size="small"
            value={formValues.author}
            onChange={(event) => updateFormField("author", event.target.value)}
          />
          <TextField
            label="Date"
            fullWidth
            variant="standard"
            size="small"
            type="date"
            slotProps={{ inputLabel: { shrink: true } }}
            value={formValues.date}
            onChange={(event) => updateFormField("date", event.target.value)}
          />
          <CharacterLimitedField
            as={TextField}
            label="Source (optional)"
            fullWidth
            variant="standard"
            size="small"
            maxLength={contributionFieldLimits.source}
            slotProps={{ htmlInput: { maxLength: contributionFieldLimits.source } }}
            value={formValues.source}
            onChange={(event) => updateFormField("source", event.target.value)}
          />
        </footer>
      </div>
    </main>
  );
};

const DestinationInlineEdit = ({
  config,
  isDraft,
  formValues,
  updateFormField,
  updateBlogImageFile,
  handleSubmit,
  isSaving,
  hasChanges,
  canSubmit,
  onCancel,
}) => {
  const isEvent = config.formType === "event";
  const titleField = isEvent ? "eventName" : "placeName";
  const titlePlaceholder = isEvent ? "Event name" : "Place name";

  return (
    <main
      data-contribution-draft={isDraft ? "" : undefined}
      className="contribution-content mx-auto w-full max-w-[80rem] lg:max-w-none px-4 pb-10 pt-4 md:px-8 lg:px-8"
    >
      <EditActions
        config={config}
        isSaving={isSaving}
        hasChanges={hasChanges}
        canSubmit={canSubmit}
        onCancel={onCancel}
        onSubmit={handleSubmit}
      />

      <section className="mt-4">
        <CharacterLimitedField
          maxLength={contributionFieldLimits.mainTitle}
          className={editTitleClassName}
          value={formValues[titleField]}
          onChange={(event) => updateFormField(titleField, event.target.value)}
          placeholder={titlePlaceholder}
        />

        {formValues.mainImage || formValues.mainImageFile ? (
          <div className="contribution-banner-image mt-6 aspect-[3.3/1] w-full overflow-hidden rounded-xl bg-slate-100">
            <EditableImage
              src={formValues.mainImage}
              file={formValues.mainImageFile}
              alt={formValues[titleField]}
            />
          </div>
        ) : null}
        <BlogImageFileInput
          id={`edit-${config.label.toLowerCase()}-main-image`}
          label="Main Image"
          required
          file={formValues.mainImageFile}
          existingUrl={formValues.mainImage}
          onChange={(file) => updateBlogImageFile("mainImage", file)}
          onClear={() => updateBlogImageFile("mainImage", null)}
        />

        <div className="mt-6 grid gap-4 text-base font-bold text-black md:grid-cols-3">
          <CategorySelect
            options={isEvent ? eventCategories : placeCategories}
            value={formValues.category}
            onChange={(value) => updateFormField("category", value)}
          />
          {isEvent ? (
            <>
              <ArticleEditField
                label="Month"
                maxLength={contributionFieldLimits.month}
                value={formValues.month}
                onChange={(event) => updateFormField("month", event.target.value)}
              />
              <ArticleEditField
                label="Venue"
                maxLength={contributionFieldLimits.venue}
                value={formValues.venue}
                onChange={(event) => updateFormField("venue", event.target.value)}
              />
            </>
          ) : (
            <>
              <ArticleEditField
                label="Destination"
                maxLength={contributionFieldLimits.mainTitle}
                value={formValues.destination}
                onChange={(event) => updateFormField("destination", event.target.value)}
              />
              <ArticleEditField
                label="Address"
                maxLength={contributionFieldLimits.address}
                value={formValues.address}
                onChange={(event) => updateFormField("address", event.target.value)}
              />
            </>
          )}
        </div>

        {!isEvent && (
          <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[
              ["Google Maps Link", "googleMapsLink"],
              ["Venue (optional)", "venue"],
              ["Latitude", "latitude"],
              ["Longitude", "longitude"],
              ["Rating", "rating"],
              ["Type", "placeType"],
              ["Month", "month"],
            ].map(([label, field]) => (
              <ArticleEditField
                key={field}
                label={label}
                maxLength={metadataFieldLimits[field]}
                value={formValues[field]}
                onChange={(event) => updateFormField(field, event.target.value)}
                slotProps={{ htmlInput: {
                  maxLength: metadataFieldLimits[field],
                  inputMode: ["latitude", "longitude"].includes(field) ? "decimal" : "text",
                } }}
              />
            ))}
          </div>
        )}

        <hr className="my-6" />

        <CharacterLimitedField

          as="textarea"
            maxLength={contributionFieldLimits.shortDescription}
          className={`${editTextAreaClassName} min-h-[220px]`}
          value={formValues.shortDescription}
          onChange={(event) => updateFormField("shortDescription", event.target.value)}
          placeholder="Short description"
        />
      </section>
    </main>
  );
};

const AiBlogContributionPreview = ({ type = "blog" }) => {
  const params = useParams();
  const itemId = params.blogId || params.newsId || params.eventId || params.placeId;
  const location = useLocation();
  const navigate = useNavigate();
  const axiosPrivate = useAxiosPrivate();
  const { auth } = useAuth();
  const queryClient = useQueryClient();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditing, setIsEditing] = useState(() =>
    Boolean(location.state?.startEditing),
  );
  const config = contributionPreviewConfig[type] || contributionPreviewConfig.blog;
  const stateItem = location.state?.content || location.state?.item;

  useEffect(() => {
    if (!auth?.user) {
      navigate("/login", {
        replace: true,
        state: { redirectTo: `${config.dashboardPath}/${itemId}` },
      });
    }
  }, [auth?.user, config.dashboardPath, itemId, navigate]);

  const {
    data: items = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: [config.queryKey, auth?.user?._id || auth?.user?.id],
    queryFn: async () => {
      const response = await axiosPrivate.get(config.myEndpoint);
      return Array.isArray(response.data?.data) ? response.data.data : [];
    },
    enabled: Boolean(auth?.user),
    staleTime: 1000 * 60,
    ...contributionRefreshOptions,
  });

  const item = useMemo(() => {
    // Prefer the freshly fetched copy so a status changed in the Master Panel
    // is reflected here even when this page was opened with cached state.
    const fetchedItem = items.find(
      (entry) => entry._id === itemId || entry.id === itemId,
    );

    if (fetchedItem) return fetchedItem;

    if (stateItem && (stateItem._id === itemId || stateItem.id === itemId)) {
      return stateItem;
    }

    return undefined;
  }, [itemId, items, stateItem]);

  const canEdit = canEditContribution(item, config);

  useEffect(() => {
    if (isEditing && !canEdit) {
      setIsEditing(false);
    }
  }, [canEdit, isEditing]);

  const handleDelete = async () => {
    if (isDeleting || !item || !canEdit) return;
    const contentName = config.label === "News" ? "news item" : config.label.toLowerCase();
    setIsDeleting(true);
    const dialogOptions = {
      showCancelButton: true,
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      focusCancel: true,
      heightAuto: false,
      customClass: {
        container: "swal2-container--republish",
        popup: "swal2-popup--rounded swal2-popup--republish swal2-popup--delete",
        title: "swal2-title--serif",
        htmlContainer: "swal2-republish-message",
        confirmButton: "swal2-button--pill swal2-button--republish",
        cancelButton: "swal2-button--pill swal2-button--republish",
      },
    };

    try {
      const confirmation = await Swal.fire({
        ...dialogOptions,
        icon: "warning",
        title: `Delete this ${contentName}?`,
        html: `
          <p>This ${contentName} will be removed from your contributions and will no longer be visible to readers. You cannot undo this action.</p>
          <label class="blog-delete-reason-label" for="blog-delete-reason">Reason for deleting</label>
          <textarea id="blog-delete-reason" class="blog-delete-reason" rows="3" maxlength="500" required aria-required="true" placeholder="Please tell us why you want to delete this ${contentName}"></textarea>
          <label class="blog-delete-agreement" for="blog-delete-agreement">
            <input id="blog-delete-agreement" type="checkbox" />
            <span>I understand and agree to delete this ${contentName}</span>
          </label>
        `,
        didOpen: () => {
          const popup = Swal.getPopup();
          const reasonInput = popup.querySelector("#blog-delete-reason");
          const checkbox = popup.querySelector("#blog-delete-agreement");
          const syncButton = () => {
            Swal.getConfirmButton().disabled = !checkbox.checked || !reasonInput.value.trim();
            Swal.resetValidationMessage();
          };
          reasonInput.addEventListener("input", syncButton);
          checkbox.addEventListener("change", syncButton);
          syncButton();
        },
        confirmButtonText: `Delete ${config.label}`,
        showLoaderOnConfirm: true,
        allowOutsideClick: () => !Swal.isLoading(),
        allowEscapeKey: () => !Swal.isLoading(),
        preConfirm: async () => {
          const popup = Swal.getPopup();
          const value = popup.querySelector("#blog-delete-reason").value.trim();
          const agreed = popup.querySelector("#blog-delete-agreement").checked;
          if (!value || value.length > 500 || !agreed) {
            Swal.showValidationMessage("Please enter a reason (up to 500 characters) and agree to delete.");
            return false;
          }
          try {
            await axiosPrivate.delete(`${config.myEndpoint}/${itemId}`, {
              data: { deletionReason: value.trim(), agreedToDelete: true },
            });
            return true;
          } catch (error) {
            Swal.showValidationMessage(
              error?.response?.data?.message || `Could not delete this ${contentName}. Please try again.`,
            );
            return false;
          }
        },
      });
      if (!confirmation.isConfirmed) return;

      queryClient.setQueriesData({ queryKey: [config.queryKey] }, (current) =>
        Array.isArray(current)
          ? current.filter((entry) => (entry._id || entry.id) !== itemId)
          : current,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [config.queryKey] }),
        queryClient.invalidateQueries({ predicate: ({ queryKey }) => {
          const key = String(queryKey[0] || "");
          const contentKey = type === "places" ? "place" : type;
          return key.toLowerCase().includes(contentKey) || key === "sharedContent" || key.startsWith("favorite");
        } }),
      ]);
      navigate(config.dashboardPath, { replace: true });
      showSuccessAlert(`${config.label} deleted successfully.`, { title: `${config.label} Deleted` });
    } finally {
      setIsDeleting(false);
    }
  };

  if (!auth?.user) {
    return null;
  }

  if (isLoading && !item) {
    return (
      <div className="contribution-content mx-auto w-full max-w-[80rem] lg:max-w-none px-4 py-10 text-center text-sm text-slate-500 md:px-8 lg:px-8">
        Loading {config.label.toLowerCase()} preview...
      </div>
    );
  }

  if (isError || !item) {
    return (
      <div className="contribution-content mx-auto w-full max-w-[80rem] lg:max-w-none px-4 py-10 text-center md:px-8 lg:px-8">
        <p className="text-sm text-red-500">
          Could not load this {config.label.toLowerCase()} contribution.
        </p>
        <button
          type="button"
          onClick={() => navigate(config.dashboardPath)}
          className="mt-4 rounded-full bg-primary-blue px-5 py-2 text-sm font-semibold text-white"
        >
          Back to {config.labelPlural}
        </button>
      </div>
    );
  }

  if (isEditing && canEdit) {
    return (
      <ContributionEditForm
        item={item}
        config={config}
        onCancel={() => setIsEditing(false)}
        onDelete={type === "blog" && item.isDraft ? handleDelete : undefined}
        isDeleting={isDeleting}
      />
    );
  }

  return config.previewType === "destination" ? (
    <DestinationPreview item={item} config={config} onEdit={() => setIsEditing(true)} onDelete={handleDelete} isDeleting={isDeleting} />
  ) : (
    <ArticlePreview item={item} config={config} onEdit={() => setIsEditing(true)} onDelete={handleDelete} isDeleting={isDeleting} />
  );
};

export default AiBlogContributionPreview;
