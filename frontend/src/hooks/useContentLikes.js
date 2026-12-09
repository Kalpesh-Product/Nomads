import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import useAuth from "./useAuth";
import useAxiosPrivate from "./useAxiosPrivate";
import { showErrorAlert } from "../utils/alerts";

export default function useContentLikes(enabled = true) {
  const { auth } = useAuth();
  const userId = auth?.user?._id || auth?.user?.id;
  const axiosPrivate = useAxiosPrivate();
  const queryClient = useQueryClient();
  const queryKey = ["contentLikes", userId];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data } = await axiosPrivate.get("/user/content-likes");
      return Array.isArray(data) ? data : [];
    },
    enabled: !!userId && enabled,
    staleTime: 1000 * 60 * 2,
    refetchOnMount: "always",
  });
  const mutation = useMutation({
    mutationKey: queryKey,
    mutationFn: async ({ kind, item, isLiked }) => {
      const { data } = await axiosPrivate.patch("/user/content-likes", {
        kind, contentId: item._id, isLiked,
      });
      return data;
    },
    onSuccess: (_, { kind, item, isLiked }) => {
      queryClient.setQueryData(queryKey, (previous = []) => {
        const others = previous.filter((like) =>
          like.kind !== kind || like.item._id !== item._id,
        );
        return isLiked ? [...others, { kind, item }] : others;
      });
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["contributorRank"] });
    },
    onError: (error) => showErrorAlert(
      error?.response?.data?.message || "Failed to update likes.",
    ),
  });
  return { ...query, likes: query.data || [], userId, mutation };
}
