import { useState } from "react";
import { BsBookmarkFill, BsBookmark } from "react-icons/bs";
import { IoClose } from "react-icons/io5";
import { useNavigate } from "react-router-dom";
import { useIsMutating } from "@tanstack/react-query";
import DetailIconButton from "./DetailIconButton";
import Swal from "sweetalert2";
import useContentSaves from "../hooks/useContentSaves";

export default function ContentSaveButton({ item, kind, showRemoveFavoriteIcon = false, variant = "card", position = "left" }) {
  const navigate = useNavigate();
  const { saves, userId, mutation, isPending, isError } = useContentSaves();
  const updating = useIsMutating({ mutationKey: ["contentSaves", userId] }) > 0;
  const isSaved = saves.some((saved) =>
    saved.kind === kind && saved.item._id === item._id,
  );
  const isDetail = variant === "detail";
  const Button = isDetail ? DetailIconButton : "button";
  const [isPopping, setIsPopping] = useState(false);
  return (
    <Button
      type="button"
      className={isDetail
        ? ""
        : `absolute ${position === "right" ? "right-2" : "left-2"} top-2 z-10 inline-flex h-6 w-6 cursor-pointer items-center justify-center p-0 disabled:cursor-wait`}
      aria-label={isSaved ? "Remove from saved" : "Save"}
      aria-pressed={isSaved}
      disabled={updating || (!!userId && (isPending || isError))}
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!userId) return navigate("/login");
        if (showRemoveFavoriteIcon && isSaved) {
          const result = await Swal.fire({
            title: "Remove from saved?",
            text: "Are you sure you want to remove this saved item?",
            icon: "warning", showCancelButton: true,
            confirmButtonText: "Yes, remove it", cancelButtonText: "Cancel",
            confirmButtonColor: "#111827",
          });
          if (!result.isConfirmed) return;
        }
        const nextSaved = !isSaved;
        if (nextSaved) setIsPopping(true);
        mutation.mutate({ kind, item, isSaved: nextSaved });
      }}
    >
      <span
        className={isPopping ? "like-pop inline-flex" : "inline-flex"}
        onAnimationEnd={() => setIsPopping(false)}
      >
        {showRemoveFavoriteIcon ? (
          <IoClose className="rounded-full bg-white p-1 text-black" size={28} />
        ) : isDetail ? (
          isSaved ? <BsBookmarkFill className="text-primary-blue" size={22} /> : <BsBookmark size={22} />
        ) : (
          <span className="relative block h-[20px] w-[21px]">
            {isSaved ? (
              <BsBookmarkFill className="absolute inset-0 text-primary-blue" size={18} />
            ) : (
              <>
                <BsBookmarkFill className="absolute inset-0 text-[#E6E6E6]" size={18} />
                <BsBookmark className="absolute inset-0 text-[#000]" size={18} />
              </>
            )}
          </span>
        )}
      </span>
    </Button>
  );
}
