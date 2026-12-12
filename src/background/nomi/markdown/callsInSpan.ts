import type { VoiceCallWithMessages } from "../../../nomi/types/api.nomis.id.voiceCalls";
import type { NomiJsonInput } from "../json/builder";

type Item = NomiJsonInput["messages"][number];

const time = (item: Item) =>
    Date.parse("sent" in item ? item.sent : item.completed);

/**
 * The voice calls that belong in a chat export trimmed to `exported` out of
 * `all` (a message range, the last N, or only-new). A call is kept when it
 * started inside the exported span; the span is open at either end the
 * export reaches, so an untrimmed export keeps every call. `after` (the
 * only-new cutoff) also drops calls that were already exported.
 */
export function callsInSpan(
    calls: VoiceCallWithMessages[],
    all: Item[],
    exported: Item[],
    { after }: { after?: string } = {},
): VoiceCallWithMessages[] {
    if (exported.length === 0) return [];
    const first = exported[0];
    const last = exported[exported.length - 1];
    let from = first === all[0] ? Number.NEGATIVE_INFINITY : time(first);
    const to =
        last === all[all.length - 1] ? Number.POSITIVE_INFINITY : time(last);
    if (after) from = Math.max(from, Date.parse(after) + 1);
    return calls.filter((call) => {
        const at = Date.parse(call.started);
        return at >= from && at <= to;
    });
}
