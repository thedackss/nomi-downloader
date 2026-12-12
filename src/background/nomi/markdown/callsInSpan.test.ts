import { describe, expect, it } from "vitest";
import type { VoiceCallWithMessages } from "../../../nomi/types/api.nomis.id.voiceCalls";
import { callsInSpan } from "./callsInSpan";

const msg = (day: number) =>
    ({ sent: `2026-06-${String(day).padStart(2, "0")}T12:00:00Z` }) as never;
const call = (day: number) =>
    ({
        id: `c${day}`,
        started: `2026-06-${String(day).padStart(2, "0")}T18:00:00Z`,
        messages: [],
    }) as unknown as VoiceCallWithMessages;

// Messages on days 2, 4, 6, 8; calls on days 1, 3, 5, 7, 9.
const all = [msg(2), msg(4), msg(6), msg(8)];
const calls = [call(1), call(3), call(5), call(7), call(9)];
const ids = (list: VoiceCallWithMessages[]) => list.map((c) => c.id);

describe("callsInSpan", () => {
    it("keeps every call when nothing was trimmed", () => {
        expect(ids(callsInSpan(calls, all, all))).toEqual([
            "c1",
            "c3",
            "c5",
            "c7",
            "c9",
        ]);
    });

    it("keeps only calls inside a middle range", () => {
        expect(ids(callsInSpan(calls, all, all.slice(1, 3)))).toEqual(["c5"]);
    });

    it("keeps later calls when the export reaches the newest message", () => {
        expect(ids(callsInSpan(calls, all, all.slice(2)))).toEqual([
            "c7",
            "c9",
        ]);
    });

    it("drops calls at or before the only-new cutoff", () => {
        expect(
            ids(
                callsInSpan(calls, all, all, {
                    after: "2026-06-05T18:00:00Z",
                }),
            ),
        ).toEqual(["c7", "c9"]);
    });

    it("keeps nothing when no messages are exported", () => {
        expect(callsInSpan(calls, all, [])).toEqual([]);
    });
});
