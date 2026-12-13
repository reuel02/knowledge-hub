import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getLocalToday, parseISODateParts } from "@/utils/dates";
import { getCalendarMonthData } from "@/features/calendar/services/calendar.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const todayParts = parseISODateParts(getLocalToday(timezone));
    const url = new URL(request.url);

    const yearRaw = Number(url.searchParams.get("year"));
    const monthRaw = Number(url.searchParams.get("month"));

    const year =
      Number.isInteger(yearRaw) && yearRaw >= 2000 && yearRaw <= 2100
        ? yearRaw
        : todayParts.year;
    const month =
      Number.isInteger(monthRaw) && monthRaw >= 1 && monthRaw <= 12
        ? monthRaw
        : todayParts.month;

    const data = await getCalendarMonthData(
      supabase,
      user.id,
      year,
      month,
      timezone,
    );
    return jsonOk(data);
  } catch (error) {
    return jsonError(error);
  }
}
