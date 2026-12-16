import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import useAuth from "./useAuth";
import useAxiosPrivate from "./useAxiosPrivate";
import { showErrorAlert } from "../utils/alerts";

export default function useContentSaves(enabled = true) {
  const { auth } = useAuth();
  const userId = auth?.user?._id || auth?.user?.id;
  const axiosPrivate = useAxiosPrivate();
  const queryClient = useQueryClient();
  const queryKey = ["contentSaves", userId];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data } = await axiosPrivate.get("/user/content-favorites");
      return Array.isArray(data) ? data : [];
    },
    enabled: !!userId && enabled,
    staleTime: 1000 * 60 * 2,
    refetchOnMount: "always",
  });
  const mutation = useMutation({
    mutationKey: queryKey,
    mutationFn: async ({ kind, item, isSaved }) => {
      await axiosPrivate.patch("/user/content-favorites", {
        kind, contentId: item._id, isFavorited: isSaved,
      });
    },
    onSuccess: (_, { kind, item, isSaved }) => {
      queryClient.setQueryData(queryKey, (previous = []) => {
        const others = previous.filter((saved) =>
          saved.kind !== kind || saved.item._id !== item._id,
        );
        return isSaved ? [...others, { kind, item }] : others;
      });
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["contributionFavoriteCounts"] });
    },
    onError: (error) => showErrorAlert(
      error?.response?.data?.message || "Failed to update saved items.",
    ),
  });
  return { ...query, saves: query.data || [], userId, mutation };
}
