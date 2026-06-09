import { useQuery } from "@tanstack/react-query";
import axios from "axios";

import type {
  GetAvailableSlotsInput_2024_04_15,
  ApiResponse,
  ApiSuccessResponse,
} from "@calcom/platform-types";
import type { GetAvailableSlotsResponse } from "@calcom/trpc/server/routers/viewer/slots/util";

export const QUERY_KEY = "get-available-slots";

export function buildAvailableSlotsQueryKey(params: GetAvailableSlotsInput_2024_04_15) {
  return [
    QUERY_KEY,
    params.startTime,
    params.endTime,
    params.eventTypeId,
    params.eventTypeSlug,
    params.isTeamEvent ?? false,
    params.teamId ?? false,
    params.usernameList,
    params.routedTeamMemberIds,
    params.skipContactOwner,
    params.teamMemberEmail,
    params.embedConnectVersion ?? false,
    params.timeZone,
    params.duration,
    params.slotFormat,
    params.rrHostSubsetIds,
    params.rescheduleUid,
    params.orgSlug,
    params.email,
  ];
}

export const useApiV2AvailableSlots = ({
  enabled,
  ...rest
}: GetAvailableSlotsInput_2024_04_15 & { enabled: boolean }) => {
  const availableSlots = useQuery({
    queryKey: buildAvailableSlotsQueryKey(rest),
    queryFn: () => {
      return axios
        .get<ApiResponse<GetAvailableSlotsResponse>>("/api/v2/slots/available", {
          params: rest,
        })
        .then((res) => {
          if (res.data.status === "success") {
            return (res.data as ApiSuccessResponse<GetAvailableSlotsResponse>).data;
          }
          throw new Error(res.data.error.message);
        });
    },
    enabled: enabled,
  });
  return availableSlots;
};
