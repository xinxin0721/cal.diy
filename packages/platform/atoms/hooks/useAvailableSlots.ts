import { useQuery } from "@tanstack/react-query";

import { SUCCESS_STATUS } from "@calcom/platform-constants";
import type {
  GetAvailableSlotsInput_2024_04_15,
  ApiResponse,
  ApiSuccessResponse,
} from "@calcom/platform-types";

import http from "../lib/http";
import type { GetAvailableSlotsResponse } from "../booker/types";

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
    params.rrHostSubsetIds,
    params.timeZone,
    params.duration,
    params.slotFormat,
    params.embedConnectVersion ?? false,
    params.rescheduleUid,
    params.orgSlug,
    params.email,
  ];
}

export const useAvailableSlots = ({
  enabled,
  ...rest
}: GetAvailableSlotsInput_2024_04_15 & { enabled: boolean }) => {
  const availableSlots = useQuery({
    queryKey: buildAvailableSlotsQueryKey(rest),
    queryFn: () => {
      return http
        .get<ApiResponse<GetAvailableSlotsResponse>>("/slots/available", {
          params: rest,
        })
        .then((res) => {
          if (res.data.status === SUCCESS_STATUS) {
            return (res.data as ApiSuccessResponse<GetAvailableSlotsResponse>).data;
          }
          throw new Error(res.data.error.message);
        });
    },
    enabled: enabled,
  });
  return availableSlots;
};
