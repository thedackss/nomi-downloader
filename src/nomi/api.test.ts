import { describe, expect, it, vi } from "vitest";
import { NomiApiClient, reachesCutoff } from "./api";
import { api } from "./http";
import type { Message } from "./types/api.nomis.id.chat";

const msg = (sent: string) => ({ sent }) as Message;

describe("reachesCutoff", () => {
    const cutoff = new Date("2026-06-01T12:00:00Z").getTime();

    it("is false while a page is entirely newer than the cutoff", () => {
        const page = [msg("2026-06-03T00:00:00Z"), msg("2026-06-02T00:00:00Z")];
        expect(reachesCutoff(page, cutoff)).toBe(false);
    });

    it("is true once a page reaches older messages", () => {
        // Pages run newest -> oldest, so the cutoff lands mid-page.
        const page = [msg("2026-06-02T00:00:00Z"), msg("2026-05-30T00:00:00Z")];
        expect(reachesCutoff(page, cutoff)).toBe(true);
    });

    it("is true on an exact timestamp match (already downloaded)", () => {
        expect(reachesCutoff([msg("2026-06-01T12:00:00Z")], cutoff)).toBe(true);
    });

    it("ignores unparsable dates instead of stopping early", () => {
        expect(reachesCutoff([msg("not-a-date")], cutoff)).toBe(false);
    });

    it("is false for an empty page", () => {
        expect(reachesCutoff([], cutoff)).toBe(false);
    });
});

describe("NomiApiClient.getMedias", () => {
    const page = (n: number) => ({
        maxPages: 2,
        page: n,
        mediaItems: [
            {
                uuid: `u${n}`,
                created: `2026-06-0${n}T00:00:00Z`,
                type: "SelfieImage",
                selfieImageId: `m${n}`,
                selfieRequest: {
                    id: n,
                    type: "Photo",
                    completed: `2026-06-0${n}T00:00:00Z`,
                },
            },
        ],
    });

    it("retries a slow page instead of aborting the album", async () => {
        vi.useFakeTimers();
        let page2Calls = 0;
        const get = vi.spyOn(api, "get").mockImplementation(async (url) => {
            if (url.endsWith("?page=2") && page2Calls++ === 0) {
                throw new Error("timeout of 30000ms exceeded");
            }
            if (url.endsWith("?page=2")) return { data: page(2) };
            return { data: page(1) };
        });
        // The existence check.
        const head = vi.spyOn(api, "head").mockResolvedValue({});

        const result = new NomiApiClient().getMedias({ nomiId: 1 });
        await vi.runAllTimersAsync();
        const medias = await result;

        expect(medias.map((m) => m.id)).toEqual(["m1", "m2"]);
        // The unpaged response is page 1, so page 1 is not fetched again.
        const urls = get.mock.calls.map(([url]) => url);
        expect(urls).not.toContain("/nomis/1/media-items?page=1");
        expect(urls.filter((url) => url.endsWith("?page=2"))).toHaveLength(2);

        get.mockRestore();
        head.mockRestore();
        vi.useRealTimers();
    });
});
