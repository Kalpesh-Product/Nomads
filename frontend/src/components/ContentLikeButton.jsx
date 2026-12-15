import { useState } from "react";
import { AiFillHeart, AiOutlineHeart, AiTwotoneHeart } from "react-icons/ai";
import { IoClose } from "react-icons/io5";
import { useNavigate } from "react-router-dom";
import { useIsMutating } from "@tanstack/react-query";
import Swal from "sweetalert2";
import DetailIconButton from "./DetailIconButton";
import useContentLikes from "../hooks/useContentLikes";

export default function ContentLikeButton({
  item,
  kind,
  variant = "card",
  onLiked,
  showRemoveFavoriteIcon = false,
  position = "right",
  placement = "image",
  onLikeBurst,
}) {
  const navigate = useNavigate();
  const { likes, userId, mutation, isPending, isError } = useContentLikes();
  const updating = useIsMutating({ mutationKey: ["contentLikes", userId] }) > 0;
  const isLiked = likes.some((like) => like.kind === kind && like.item._id === item._id);
  const isDetail = variant === "detail";
  const Button = isDetail ? DetailIconButton : "button";
  const [isPopping, setIsPopping] = useState(false);
  return (
    <Button
      type="button"
      className={isDetail
        ? ""
        : placement === "below"
          ? "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center p-0 disabled:cursor-wait"
          : `absolute ${position === "left" ? "left-2" : "right-2"} top-2 z-10 inline-flex h-6 w-6 cursor-pointer items-center justify-center p-0 disabled:cursor-wait`}
      aria-label={
        showRemoveFavoriteIcon ? "Remove from liked" : isLiked ? "Unlike" : "Like"
      }
      aria-pressed={isLiked}
      disabled={updating || (!!userId && (isPending || isError))}
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!userId) return navigate("/login");
        if (showRemoveFavoriteIcon && isLiked) {
          const result = await Swal.fire({
            title: "Remove from liked?",
            text: "Are you sure you want to remove this liked item?",
            icon: "warning", showCancelButton: true,
            confirmButtonText: "Yes, remove it", cancelButtonText: "Cancel",
            confirmButtonColor: "#111827",
          });
          if (!result.isConfirmed) return;
        }
        const nextLiked = !isLiked;
        if (nextLiked) {
          setIsPopping(true);
          onLikeBurst?.();
        }
        mutation.mutate(
          { kind, item, isLiked: nextLiked },
          { onSuccess: (data) => onLiked?.(data.likeCount) },
        );
      }}
    >
      <span
        className={isPopping ? "like-pop inline-flex" : "inline-flex"}
        onAnimationEnd={() => setIsPopping(false)}
      >
        {showRemoveFavoriteIcon ? (
          <IoClose className="rounded-full bg-white p-1 text-black" size={28} />
        ) : isLiked ? (
          <AiFillHeart className={placement === "below" ? "text-[#ff5757] md:w-4 md:h-4" : "text-[#ff5757]"} size={placement === "below" ? 14 : 22} />
        ) : isDetail || placement === "below" ? (
          <AiOutlineHeart className={placement === "below" ? "text-gray-500 md:w-4 md:h-4" : undefined} size={placement === "below" ? 14 : 22} />
        ) : (
          <AiTwotoneHeart className="text-white" size={22} />
        )}
      </span>
    </Button>
  );
}
