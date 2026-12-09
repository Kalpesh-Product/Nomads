import { useState } from "react";
import { AiFillHeart, AiOutlineHeart, AiTwotoneHeart } from "react-icons/ai";
import { useNavigate } from "react-router-dom";
import { useIsMutating } from "@tanstack/react-query";
import DetailIconButton from "./DetailIconButton";
import useContentLikes from "../hooks/useContentLikes";

export default function ContentLikeButton({ item, kind, variant = "card", onLiked }) {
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
        : "absolute right-2 top-2 z-10 inline-flex h-6 w-6 cursor-pointer items-center justify-center p-0 disabled:cursor-wait"}
      aria-label={isLiked ? "Unlike" : "Like"}
      aria-pressed={isLiked}
      disabled={updating || (!!userId && (isPending || isError))}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!userId) return navigate("/login");
        const nextLiked = !isLiked;
        if (nextLiked) setIsPopping(true);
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
        {isLiked ? (
          <AiFillHeart className="text-[#ff5757]" size={22} />
        ) : isDetail ? <AiOutlineHeart size={22} /> : <AiTwotoneHeart className="text-white" size={22} />}
      </span>
    </Button>
  );
}
